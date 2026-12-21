"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateEnv = validateEnv;
const zod_1 = require("zod");
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z
        .enum(['development', 'production', 'test'])
        .default('development'),
    PORT: zod_1.z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: zod_1.z.string().min(1, 'DATABASE_URL is required'),
    REDIS_URL: zod_1.z.string().min(1, 'REDIS_URL is required'),
    SESSION_SECRET: zod_1.z
        .string()
        .min(16, 'SESSION_SECRET must be at least 16 characters'),
    ADMIN_API_KEY: zod_1.z
        .string()
        .min(12, 'ADMIN_API_KEY must be at least 12 characters'),
    CORS_ORIGINS: zod_1.z
        .string()
        .default('http://localhost:8080,http://127.0.0.1:8080'),
    MAX_SCORE_ALLOWED: zod_1.z.coerce.number().int().positive().default(8000),
    MAX_ZAPPED_ALLOWED: zod_1.z.coerce.number().int().positive().default(220),
    MIN_GAME_DURATION_SEC: zod_1.z.coerce.number().min(0).default(3),
    LEADERBOARD_CACHE_TTL_SEC: zod_1.z.coerce.number().int().min(1).max(120).default(8),
});
function validateEnv(config) {
    const parsed = envSchema.safeParse(config);
    if (!parsed.success) {
        const errors = parsed.error.issues
            .map((i) => `${i.path.join('.')}: ${i.message}`)
            .join('; ');
        throw new Error(`Invalid environment configuration: ${errors}`);
    }
    return parsed.data;
}
//# sourceMappingURL=env.validation.js.map