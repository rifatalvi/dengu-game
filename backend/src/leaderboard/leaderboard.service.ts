import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  buildWeekDateWhere,
  getCurrentWeekWindow,
  getWeekWindow,
  resolveWeekParam,
  type WeekWindow,
} from '../common/week.util';
import type { AppEnv } from '../config/env.validation';
import { GameService } from '../game/game.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  getLeaderboardCacheKey,
  getLeaderboardZsetKey,
  RedisService,
} from '../redis/redis.service';
import type { SubmitScoreDto } from './dto/submit-score.dto';

export interface PublicScoreEntry {
  id: string;
  name: string;
  score: number;
  zapped: number;
  date: string;
}

@Injectable()
export class LeaderboardService implements OnModuleInit {
  private readonly logger = new Logger(LeaderboardService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly gameService: GameService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  async onModuleInit() {
    // Rebuild current week's Redis ZSET from PostgreSQL if empty (safe after restart)
    try {
      const week = getCurrentWeekWindow();
      const zsetKey = getLeaderboardZsetKey(week.key);
      const zcount = await this.redis.client.zcard(zsetKey);
      if (zcount === 0) {
        const rows = await this.prisma.score.findMany({
          where: buildWeekDateWhere(week),
          orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
          take: 500,
          select: { id: true, score: true, createdAt: true },
        });
        if (rows.length > 0) {
          const pipeline = this.redis.client.pipeline();
          for (const row of rows) {
            const tieBreaker = (9_999_999_999_999 - row.createdAt.getTime()) / 1e14;
            const composite = row.score + Math.max(0, Math.min(0.9999, tieBreaker));
            pipeline.zadd(zsetKey, composite, row.id);
          }
          await pipeline.exec();
          this.logger.log(`Rebuilt Redis weekly leaderboard (${week.key}) with ${rows.length} entries`);
        }
      }
    } catch {
      this.logger.warn('Skipped Redis leaderboard warm-up (will fall back to PostgreSQL)');
    }
  }

  private normalizeLimit(raw?: number): number {
    const allowed = [5, 10, 20, 50];
    if (!raw || Number.isNaN(raw)) return 10;
    const clamped = Math.max(1, Math.min(50, Math.floor(raw)));
    return allowed.find((a) => a >= clamped) ?? 50;
  }

  private toPublicEntry(row: {
    id: string;
    playerName: string;
    score: number;
    zapped: number;
    createdAt: Date;
  }): PublicScoreEntry {
    return {
      id: row.id,
      name: row.playerName,
      score: row.score,
      zapped: row.zapped,
      date: row.createdAt.toISOString().slice(0, 10),
    };
  }

  private formatWeekInfo(week: WeekWindow) {
    return {
      key: week.key,
      label: week.label,
      start: week.start.toISOString(),
      end: week.end.toISOString(),
      resetsAt: week.end.toISOString(),
      isCurrent: week.isCurrent,
    };
  }

  async getTopScores(limitParam?: number): Promise<PublicScoreEntry[]> {
    const limit = this.normalizeLimit(limitParam);
    const week = getCurrentWeekWindow();
    const cacheKey = getLeaderboardCacheKey(week.key, limit);

    const cached = await this.redis.getJson<PublicScoreEntry[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const rows = await this.prisma.score.findMany({
      where: buildWeekDateWhere(week),
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take: limit,
      select: {
        id: true,
        playerName: true,
        score: true,
        zapped: true,
        createdAt: true,
      },
    });

    const result = rows.map((r) => this.toPublicEntry(r));
    const ttl = this.config.get('LEADERBOARD_CACHE_TTL_SEC', { infer: true });
    await this.redis.setJson(cacheKey, result, ttl);

    return result;
  }

  async getTopScoresWithWeek(limitParam?: number) {
    const week = getCurrentWeekWindow();
    const list = await this.getTopScores(limitParam);
    return {
      list,
      week: this.formatWeekInfo(week),
    };
  }

  async submitScore(dto: SubmitScoreDto) {
    const maxScore = this.config.get('MAX_SCORE_ALLOWED', { infer: true });
    const maxZapped = this.config.get('MAX_ZAPPED_ALLOWED', { infer: true });

    // 1. Server-side anti-cheat sanity checks
    if (dto.score > maxScore || dto.zapped > maxZapped) {
      throw new BadRequestException('Score exceeded realistic game limits');
    }
    if (dto.score > 0 && dto.zapped === 0) {
      throw new BadRequestException('Inconsistent score payload');
    }
    // Max possible points per zap: 50 (boss) + 25 (max combo bonus) = 75, plus +300 Mega Boss KO bonus
    if (dto.score > dto.zapped * 75 + 400) {
      throw new BadRequestException('Score does not match zapped mosquito count');
    }

    // 2. Verify & atomically consume signed HMAC game session token
    const session = await this.gameService.verifyAndConsumeSession(dto.sessionToken);

    const wantsPrize = Boolean(dto.wantsPrize);
    const cleanName = dto.name.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 20) || 'Student Defender';

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.gameSession.update({
        where: { id: session.id },
        data: { usedAt: new Date() },
      });

      return tx.score.create({
        data: {
          sessionId: session.id,
          playerName: cleanName,
          score: dto.score,
          zapped: dto.zapped,
          maxCombo: dto.maxCombo ?? 0,
          wantsPrize,
          phone: wantsPrize ? (dto.phone?.trim() || null) : null,
          email: wantsPrize ? (dto.email?.trim().toLowerCase() || null) : null,
          university: wantsPrize ? (dto.university?.trim() || null) : null,
        },
        select: {
          id: true,
          playerName: true,
          score: true,
          zapped: true,
          createdAt: true,
        },
      });
    });

    // 3. Update current week's Redis ZSET & invalidate cached top lists
    const currentWeek = getWeekWindow(created.createdAt, created.createdAt);
    let rank = await this.redis.addLeaderboardScore(
      currentWeek.key,
      created.id,
      created.score,
      created.createdAt.getTime(),
    );

    if (rank === null) {
      const higherCount = await this.prisma.score.count({
        where: {
          ...buildWeekDateWhere(currentWeek),
          OR: [
            { score: { gt: created.score } },
            {
              score: created.score,
              createdAt: { lt: created.createdAt },
            },
          ],
        },
      });
      rank = higherCount + 1;
    }

    const list = await this.getTopScores(10);

    return {
      entryId: created.id,
      rank,
      prizeRegistered: wantsPrize,
      week: this.formatWeekInfo(currentWeek),
      list,
    };
  }

  /**
   * Admin-only endpoint listing the current week + all archived past weeks.
   */
  async getAvailableWeeks() {
    const now = new Date();
    const currentWeek = getWeekWindow(now, now);
    const rows = await this.prisma.score.findMany({
      select: {
        playerName: true,
        score: true,
        wantsPrize: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const map = new Map<
      string,
      {
        week: WeekWindow;
        scoreCount: number;
        prizeCount: number;
        topScore: number;
        topPlayer: string | null;
      }
    >();

    map.set(currentWeek.key, {
      week: currentWeek,
      scoreCount: 0,
      prizeCount: 0,
      topScore: 0,
      topPlayer: null,
    });

    for (const row of rows) {
      const w = getWeekWindow(row.createdAt, now);
      let bucket = map.get(w.key);
      if (!bucket) {
        bucket = {
          week: w,
          scoreCount: 0,
          prizeCount: 0,
          topScore: 0,
          topPlayer: null,
        };
        map.set(w.key, bucket);
      }
      bucket.scoreCount += 1;
      if (row.wantsPrize) bucket.prizeCount += 1;
      if (bucket.topPlayer === null || row.score > bucket.topScore) {
        bucket.topScore = row.score;
        bucket.topPlayer = row.playerName;
      }
    }

    const weeks = Array.from(map.values())
      .sort((a, b) => b.week.start.getTime() - a.week.start.getTime())
      .map((item) => ({
        ...this.formatWeekInfo(item.week),
        scoreCount: item.scoreCount,
        prizeCount: item.prizeCount,
        topScore: item.topScore,
        topPlayer: item.topPlayer,
      }));

    return {
      currentWeekKey: currentWeek.key,
      weeks,
    };
  }

  /**
   * Admin-only endpoint payload containing private prize claim contact info.
   */
  async getPrizeEntries(limitParam = 100, search?: string, weekParam?: string) {
    const take = Math.max(1, Math.min(500, Math.floor(limitParam || 100)));
    const q = search?.trim();
    const week = resolveWeekParam(weekParam);
    const rows = await this.prisma.score.findMany({
      where: {
        wantsPrize: true,
        ...buildWeekDateWhere(week),
        ...(q
          ? {
              OR: [
                { playerName: { contains: q, mode: 'insensitive' } },
                { phone: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
                { university: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take,
      select: {
        id: true,
        playerName: true,
        phone: true,
        email: true,
        university: true,
        score: true,
        zapped: true,
        maxCombo: true,
        createdAt: true,
      },
    });

    return {
      total: rows.length,
      week: week ? this.formatWeekInfo(week) : null,
      entries: rows,
    };
  }

  async rebuildRedisLeaderboard(): Promise<number> {
    const week = getCurrentWeekWindow();
    const zsetKey = getLeaderboardZsetKey(week.key);
    await this.redis.client.del(zsetKey);
    await this.redis.invalidateWeekCache(week.key);

    const rows = await this.prisma.score.findMany({
      where: buildWeekDateWhere(week),
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take: 1000,
      select: { id: true, score: true, createdAt: true },
    });
    if (rows.length > 0) {
      const pipeline = this.redis.client.pipeline();
      for (const row of rows) {
        const tieBreaker = (9_999_999_999_999 - row.createdAt.getTime()) / 1e14;
        const composite = row.score + Math.max(0, Math.min(0.9999, tieBreaker));
        pipeline.zadd(zsetKey, composite, row.id);
      }
      await pipeline.exec();
    }
    return rows.length;
  }

  async getAdminOverview(weekParam?: string) {
    const week = resolveWeekParam(weekParam);
    const currentWeek = getCurrentWeekWindow();
    const weekWhere = buildWeekDateWhere(week);
    const sessionWhere = week
      ? { startedAt: { gte: week.start, lt: week.end } }
      : {};

    const [agg, totalPrizes, totalSessions, topRow, recentScores, pgUp, redisUp] =
      await Promise.all([
        this.prisma.score.aggregate({
          where: weekWhere,
          _count: { id: true },
          _avg: { score: true },
          _max: { score: true, maxCombo: true },
          _sum: { zapped: true },
        }),
        this.prisma.score.count({ where: { ...weekWhere, wantsPrize: true } }),
        this.prisma.gameSession.count({ where: sessionWhere }),
        this.prisma.score.findFirst({
          where: weekWhere,
          orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
          select: {
            playerName: true,
            score: true,
            university: true,
            createdAt: true,
          },
        }),
        this.prisma.score.findMany({
          where: weekWhere,
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            playerName: true,
            score: true,
            zapped: true,
            maxCombo: true,
            wantsPrize: true,
            university: true,
            createdAt: true,
          },
        }),
        this.prisma.ping(),
        this.redis.ping(),
      ]);

    let zsetSize = 0;
    try {
      const targetZsetWeek = week ?? currentWeek;
      zsetSize = await this.redis.client.zcard(getLeaderboardZsetKey(targetZsetWeek.key));
    } catch {
      zsetSize = 0;
    }

    return {
      week: week ? this.formatWeekInfo(week) : null,
      currentWeek: this.formatWeekInfo(currentWeek),
      stats: {
        totalPlayers: agg._count.id,
        totalPrizeClaims: totalPrizes,
        totalSessions,
        topScore: agg._max.score ?? 0,
        topPlayer: topRow?.playerName ?? null,
        topUniversity: topRow?.university ?? null,
        avgScore: Math.round(agg._avg.score ?? 0),
        totalZapped: agg._sum.zapped ?? 0,
        bestCombo: agg._max.maxCombo ?? 0,
      },
      recentScores,
      system: {
        postgres: pgUp ? 'up' : 'down',
        redis: redisUp ? 'up' : 'down',
        redisZsetCount: zsetSize,
        cacheTtlSec: this.config.get('LEADERBOARD_CACHE_TTL_SEC', { infer: true }),
        maxScoreAllowed: this.config.get('MAX_SCORE_ALLOWED', { infer: true }),
        maxZappedAllowed: this.config.get('MAX_ZAPPED_ALLOWED', { infer: true }),
        minGameDurationSec: this.config.get('MIN_GAME_DURATION_SEC', { infer: true }),
        timestamp: new Date().toISOString(),
      },
    };
  }

  async getAllScoresForAdmin(params: {
    search?: string;
    prizeOnly?: boolean;
    week?: string;
    limit?: number;
    page?: number;
  }) {
    const take = Math.max(1, Math.min(200, Math.floor(params.limit || 50)));
    const page = Math.max(1, Math.floor(params.page || 1));
    const skip = (page - 1) * take;
    const q = params.search?.trim();
    const week = resolveWeekParam(params.week);

    const where = {
      ...buildWeekDateWhere(week),
      ...(params.prizeOnly ? { wantsPrize: true } : {}),
      ...(q
        ? {
            OR: [
              { playerName: { contains: q, mode: 'insensitive' as const } },
              { email: { contains: q, mode: 'insensitive' as const } },
              { phone: { contains: q, mode: 'insensitive' as const } },
              { university: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.score.count({ where }),
      this.prisma.score.findMany({
        where,
        orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
        skip,
        take,
        select: {
          id: true,
          playerName: true,
          score: true,
          zapped: true,
          maxCombo: true,
          wantsPrize: true,
          phone: true,
          email: true,
          university: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      total,
      page,
      limit: take,
      pages: Math.max(1, Math.ceil(total / take)),
      week: week ? this.formatWeekInfo(week) : null,
      entries: rows.map((row, idx) => ({
        rank: skip + idx + 1,
        ...row,
      })),
    };
  }

  async deleteScoreById(id: string) {
    const existing = await this.prisma.score.findUnique({
      where: { id },
      select: { id: true, createdAt: true },
    });
    if (!existing) {
      throw new BadRequestException('Score entry not found');
    }
    await this.prisma.score.delete({ where: { id } });
    const entryWeek = getWeekWindow(existing.createdAt, existing.createdAt);
    try {
      await this.redis.client.zrem(getLeaderboardZsetKey(entryWeek.key), id);
      await this.redis.invalidateWeekCache(entryWeek.key);
    } catch {
      // Non-fatal
    }
    return { deleted: true, id };
  }
}
