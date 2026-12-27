import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { AppEnv } from '../config/env.validation';

export const LEADERBOARD_ZSET_PREFIX = 'dz:leaderboard:zset:';
export const LEADERBOARD_CACHE_PREFIX = 'dz:leaderboard:top:';

export function getLeaderboardZsetKey(weekKey: string): string {
  return `${LEADERBOARD_ZSET_PREFIX}${weekKey}`;
}

export function getLeaderboardCacheKey(weekKey: string, limit: number): string {
  return `${LEADERBOARD_CACHE_PREFIX}${weekKey}:${limit}`;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis;

  constructor(private readonly config: ConfigService<AppEnv, true>) {
    const redisUrl = this.config.get('REDIS_URL', { infer: true });
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });

    this.client.on('error', (err) => {
      this.logger.warn(`Redis error: ${err.message}`);
    });
  }

  async onModuleInit() {
    try {
      await this.client.connect();
      this.logger.log('Redis connected via ioredis');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Initial Redis connection failed: ${msg}`);
    }
  }

  async onModuleDestroy() {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSec: number): Promise<void> {
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSec);
    } catch {
      // Non-fatal: DB remains source of truth
    }
  }

  async invalidateWeekCache(weekKey: string): Promise<void> {
    try {
      await this.client.del(
        getLeaderboardCacheKey(weekKey, 5),
        getLeaderboardCacheKey(weekKey, 10),
        getLeaderboardCacheKey(weekKey, 20),
        getLeaderboardCacheKey(weekKey, 50),
      );
    } catch {
      // Non-fatal
    }
  }

  async addLeaderboardScore(
    weekKey: string,
    entryId: string,
    score: number,
    createdAtMs: number,
  ): Promise<number | null> {
    try {
      const zsetKey = getLeaderboardZsetKey(weekKey);
      // Composite score so earlier timestamps rank higher on exact score ties
      const tieBreaker = (9_999_999_999_999 - createdAtMs) / 1e14;
      const composite = score + Math.max(0, Math.min(0.9999, tieBreaker));

      await this.client.zadd(zsetKey, composite, entryId);
      const rank = await this.client.zrevrank(zsetKey, entryId);

      // Invalidate bounded cached top lists for this week (O(1), never uses blocking KEYS)
      await this.invalidateWeekCache(weekKey);

      return rank !== null ? rank + 1 : null;
    } catch {
      return null;
    }
  }

  /**
   * Redis-backed fixed-window rate limiter helper (multi-instance safe).
   * Returns true if allowed, false if rate-limit exceeded.
   */
  async checkRateLimit(
    bucketKey: string,
    limit: number,
    windowSec: number,
  ): Promise<boolean> {
    try {
      const count = await this.client.incr(bucketKey);
      if (count === 1) {
        await this.client.expire(bucketKey, windowSec);
      }
      return count <= limit;
    } catch {
      // Fail open so transient Redis hiccups do not block legitimate players
      return true;
    }
  }
}
