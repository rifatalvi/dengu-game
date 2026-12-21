"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var LeaderboardService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaderboardService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const game_service_1 = require("../game/game.service");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_service_1 = require("../redis/redis.service");
let LeaderboardService = LeaderboardService_1 = class LeaderboardService {
    prisma;
    redis;
    gameService;
    config;
    logger = new common_1.Logger(LeaderboardService_1.name);
    constructor(prisma, redis, gameService, config) {
        this.prisma = prisma;
        this.redis = redis;
        this.gameService = gameService;
        this.config = config;
    }
    async onModuleInit() {
        try {
            const zcount = await this.redis.client.zcard(redis_service_1.LEADERBOARD_ZSET_KEY);
            if (zcount === 0) {
                const rows = await this.prisma.score.findMany({
                    orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
                    take: 500,
                    select: { id: true, score: true, createdAt: true },
                });
                if (rows.length > 0) {
                    const pipeline = this.redis.client.pipeline();
                    for (const row of rows) {
                        const tieBreaker = (9_999_999_999_999 - row.createdAt.getTime()) / 1e14;
                        const composite = row.score + Math.max(0, Math.min(0.9999, tieBreaker));
                        pipeline.zadd(redis_service_1.LEADERBOARD_ZSET_KEY, composite, row.id);
                    }
                    await pipeline.exec();
                    this.logger.log(`Rebuilt Redis leaderboard ZSET with ${rows.length} entries`);
                }
            }
        }
        catch {
            this.logger.warn('Skipped Redis leaderboard warm-up (will fall back to PostgreSQL)');
        }
    }
    normalizeLimit(raw) {
        const allowed = [5, 10, 20, 50];
        if (!raw || Number.isNaN(raw))
            return 10;
        const clamped = Math.max(1, Math.min(50, Math.floor(raw)));
        return allowed.find((a) => a >= clamped) ?? 50;
    }
    toPublicEntry(row) {
        return {
            id: row.id,
            name: row.playerName,
            score: row.score,
            zapped: row.zapped,
            date: row.createdAt.toISOString().slice(0, 10),
        };
    }
    async getTopScores(limitParam) {
        const limit = this.normalizeLimit(limitParam);
        const cacheKey = `${redis_service_1.LEADERBOARD_CACHE_PREFIX}${limit}`;
        const cached = await this.redis.getJson(cacheKey);
        if (cached) {
            return cached;
        }
        const rows = await this.prisma.score.findMany({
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
    async submitScore(dto) {
        const maxScore = this.config.get('MAX_SCORE_ALLOWED', { infer: true });
        const maxZapped = this.config.get('MAX_ZAPPED_ALLOWED', { infer: true });
        if (dto.score > maxScore || dto.zapped > maxZapped) {
            throw new common_1.BadRequestException('Score exceeded realistic game limits');
        }
        if (dto.score > 0 && dto.zapped === 0) {
            throw new common_1.BadRequestException('Inconsistent score payload');
        }
        if (dto.score > dto.zapped * 75 + 25) {
            throw new common_1.BadRequestException('Score does not match zapped mosquito count');
        }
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
                    phone: wantsPrize ? (dto.phone?.trim() ?? null) : null,
                    email: wantsPrize ? (dto.email?.trim().toLowerCase() ?? null) : null,
                    university: wantsPrize ? (dto.university?.trim() ?? null) : null,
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
        let rank = await this.redis.addLeaderboardScore(created.id, created.score, created.createdAt.getTime());
        if (rank === null) {
            const higherCount = await this.prisma.score.count({
                where: {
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
            list,
        };
    }
    async getPrizeEntries(limitParam = 100, search) {
        const take = Math.max(1, Math.min(500, Math.floor(limitParam || 100)));
        const q = search?.trim();
        const rows = await this.prisma.score.findMany({
            where: {
                wantsPrize: true,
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
            entries: rows,
        };
    }
    async rebuildRedisLeaderboard() {
        await this.redis.client.del(redis_service_1.LEADERBOARD_ZSET_KEY, `${redis_service_1.LEADERBOARD_CACHE_PREFIX}5`, `${redis_service_1.LEADERBOARD_CACHE_PREFIX}10`, `${redis_service_1.LEADERBOARD_CACHE_PREFIX}20`, `${redis_service_1.LEADERBOARD_CACHE_PREFIX}50`);
        const rows = await this.prisma.score.findMany({
            orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
            take: 1000,
            select: { id: true, score: true, createdAt: true },
        });
        if (rows.length > 0) {
            const pipeline = this.redis.client.pipeline();
            for (const row of rows) {
                const tieBreaker = (9_999_999_999_999 - row.createdAt.getTime()) / 1e14;
                const composite = row.score + Math.max(0, Math.min(0.9999, tieBreaker));
                pipeline.zadd(redis_service_1.LEADERBOARD_ZSET_KEY, composite, row.id);
            }
            await pipeline.exec();
        }
        return rows.length;
    }
    async getAdminOverview() {
        const [agg, totalPrizes, totalSessions, topRow, recentScores, pgUp, redisUp] = await Promise.all([
            this.prisma.score.aggregate({
                _count: { id: true },
                _avg: { score: true },
                _max: { score: true, maxCombo: true },
                _sum: { zapped: true },
            }),
            this.prisma.score.count({ where: { wantsPrize: true } }),
            this.prisma.gameSession.count(),
            this.prisma.score.findFirst({
                orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
                select: {
                    playerName: true,
                    score: true,
                    university: true,
                    createdAt: true,
                },
            }),
            this.prisma.score.findMany({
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
            zsetSize = await this.redis.client.zcard(redis_service_1.LEADERBOARD_ZSET_KEY);
        }
        catch {
            zsetSize = 0;
        }
        return {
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
    async getAllScoresForAdmin(params) {
        const take = Math.max(1, Math.min(200, Math.floor(params.limit || 50)));
        const page = Math.max(1, Math.floor(params.page || 1));
        const skip = (page - 1) * take;
        const q = params.search?.trim();
        const where = {
            ...(params.prizeOnly ? { wantsPrize: true } : {}),
            ...(q
                ? {
                    OR: [
                        { playerName: { contains: q, mode: 'insensitive' } },
                        { email: { contains: q, mode: 'insensitive' } },
                        { phone: { contains: q, mode: 'insensitive' } },
                        { university: { contains: q, mode: 'insensitive' } },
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
            entries: rows.map((row, idx) => ({
                rank: skip + idx + 1,
                ...row,
            })),
        };
    }
    async deleteScoreById(id) {
        const existing = await this.prisma.score.findUnique({
            where: { id },
            select: { id: true },
        });
        if (!existing) {
            throw new common_1.BadRequestException('Score entry not found');
        }
        await this.prisma.score.delete({ where: { id } });
        try {
            await this.redis.client.zrem(redis_service_1.LEADERBOARD_ZSET_KEY, id);
            await this.redis.client.del(`${redis_service_1.LEADERBOARD_CACHE_PREFIX}5`, `${redis_service_1.LEADERBOARD_CACHE_PREFIX}10`, `${redis_service_1.LEADERBOARD_CACHE_PREFIX}20`, `${redis_service_1.LEADERBOARD_CACHE_PREFIX}50`);
        }
        catch {
        }
        return { deleted: true, id };
    }
};
exports.LeaderboardService = LeaderboardService;
exports.LeaderboardService = LeaderboardService = LeaderboardService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        redis_service_1.RedisService,
        game_service_1.GameService,
        config_1.ConfigService])
], LeaderboardService);
//# sourceMappingURL=leaderboard.service.js.map