import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { AppEnv } from '../config/env.validation';
export declare const LEADERBOARD_ZSET_KEY = "dz:leaderboard:zset";
export declare const LEADERBOARD_CACHE_PREFIX = "dz:leaderboard:top:";
export declare class RedisService implements OnModuleInit, OnModuleDestroy {
    private readonly config;
    private readonly logger;
    readonly client: Redis;
    constructor(config: ConfigService<AppEnv, true>);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
    ping(): Promise<boolean>;
    getJson<T>(key: string): Promise<T | null>;
    setJson(key: string, value: unknown, ttlSec: number): Promise<void>;
    addLeaderboardScore(entryId: string, score: number, createdAtMs: number): Promise<number | null>;
    checkRateLimit(bucketKey: string, limit: number, windowSec: number): Promise<boolean>;
}
