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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var RedisService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisService = exports.LEADERBOARD_CACHE_PREFIX = exports.LEADERBOARD_ZSET_KEY = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const ioredis_1 = __importDefault(require("ioredis"));
exports.LEADERBOARD_ZSET_KEY = 'dz:leaderboard:zset';
exports.LEADERBOARD_CACHE_PREFIX = 'dz:leaderboard:top:';
let RedisService = RedisService_1 = class RedisService {
    config;
    logger = new common_1.Logger(RedisService_1.name);
    client;
    constructor(config) {
        this.config = config;
        const redisUrl = this.config.get('REDIS_URL', { infer: true });
        this.client = new ioredis_1.default(redisUrl, {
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
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.error(`Initial Redis connection failed: ${msg}`);
        }
    }
    async onModuleDestroy() {
        try {
            await this.client.quit();
        }
        catch {
            this.client.disconnect();
        }
    }
    async ping() {
        try {
            const res = await this.client.ping();
            return res === 'PONG';
        }
        catch {
            return false;
        }
    }
    async getJson(key) {
        try {
            const raw = await this.client.get(key);
            return raw ? JSON.parse(raw) : null;
        }
        catch {
            return null;
        }
    }
    async setJson(key, value, ttlSec) {
        try {
            await this.client.set(key, JSON.stringify(value), 'EX', ttlSec);
        }
        catch {
        }
    }
    async addLeaderboardScore(entryId, score, createdAtMs) {
        try {
            const tieBreaker = (9_999_999_999_999 - createdAtMs) / 1e14;
            const composite = score + Math.max(0, Math.min(0.9999, tieBreaker));
            await this.client.zadd(exports.LEADERBOARD_ZSET_KEY, composite, entryId);
            const rank = await this.client.zrevrank(exports.LEADERBOARD_ZSET_KEY, entryId);
            await this.client.del(`${exports.LEADERBOARD_CACHE_PREFIX}5`, `${exports.LEADERBOARD_CACHE_PREFIX}10`, `${exports.LEADERBOARD_CACHE_PREFIX}20`, `${exports.LEADERBOARD_CACHE_PREFIX}50`);
            return rank !== null ? rank + 1 : null;
        }
        catch {
            return null;
        }
    }
    async checkRateLimit(bucketKey, limit, windowSec) {
        try {
            const count = await this.client.incr(bucketKey);
            if (count === 1) {
                await this.client.expire(bucketKey, windowSec);
            }
            return count <= limit;
        }
        catch {
            return true;
        }
    }
};
exports.RedisService = RedisService;
exports.RedisService = RedisService = RedisService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], RedisService);
//# sourceMappingURL=redis.service.js.map