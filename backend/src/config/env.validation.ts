import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  SESSION_SECRET: z
    .string()
    .min(16, 'SESSION_SECRET must be at least 16 characters'),
  ADMIN_API_KEY: z
    .string()
    .min(12, 'ADMIN_API_KEY must be at least 12 characters'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:8080,http://127.0.0.1:8080'),
  MAX_SCORE_ALLOWED: z.coerce.number().int().positive().default(100000),
  MAX_ZAPPED_ALLOWED: z.coerce.number().int().positive().default(3000),
  MIN_GAME_DURATION_SEC: z.coerce.number().min(0).default(3),
  LEADERBOARD_CACHE_TTL_SEC: z.coerce.number().int().min(1).max(120).default(8),
});

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const errors = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${errors}`);
  }
  return parsed.data;
}
