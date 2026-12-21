import 'reflect-metadata';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import compress from '@fastify/compress';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import type { AppEnv } from './config/env.validation';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: false,
      trustProxy: true,
      bodyLimit: 32 * 1024, // 32 KB strict JSON limit
    }),
    { bufferLogs: true },
  );

  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService<AppEnv, true>);
  const nodeEnv = config.get('NODE_ENV', { infer: true });
  const port = config.get('PORT', { infer: true });
  const corsRaw = config.get('CORS_ORIGINS', { infer: true });
  const allowedOrigins = corsRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(compress, {
    encodings: ['br', 'gzip', 'deflate'],
    threshold: 512,
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        cb(null, true);
        return;
      }
      cb(new Error('Not allowed by CORS'), false);
    },
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-admin-api-key', 'Authorization'],
    credentials: false,
  });

  // Serve game & /login/admin pages cleanly when files exist next to backend/ or in /app/public
  const fastify = app.getHttpAdapter().getInstance();
  const findExisting = (candidates: string[]) => candidates.find((p) => existsSync(p));
  const gameHtmlPath = findExisting([
    resolve(process.cwd(), 'public', 'dengue_zap_aedes_defense_v2.html'),
    resolve(process.cwd(), '..', 'dengue_zap_aedes_defense_v2.html'),
  ]);
  const adminHtmlPath = findExisting([
    resolve(process.cwd(), 'public', 'login', 'admin', 'index.html'),
    resolve(process.cwd(), '..', 'login', 'admin', 'index.html'),
  ]);

  if (gameHtmlPath) {
    const serveGame = (_req: unknown, reply: any) => {
      reply.type('text/html; charset=utf-8').send(readFileSync(gameHtmlPath, 'utf8'));
    };
    fastify.get('/', serveGame);
    fastify.get('/dengue_zap_aedes_defense_v2.html', serveGame);
  }
  if (adminHtmlPath) {
    const serveAdmin = (_req: unknown, reply: any) => {
      reply.type('text/html; charset=utf-8').send(readFileSync(adminHtmlPath, 'utf8'));
    };
    fastify.get('/login/admin', serveAdmin);
    fastify.get('/login/admin/', serveAdmin);
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableShutdownHooks();

  if (nodeEnv !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Dengue Zap! — ISc 2027 API')
      .setDescription(
        'High-concurrency NestJS + Fastify + PostgreSQL + Redis backend for Dengue Zap! leaderboard & prize claims.',
      )
      .setVersion('1.0')
      .build();
    const doc = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, doc);
  }

  await app.listen(port, '0.0.0.0');
  const logger = app.get(Logger);
  logger.log(`Dengue Zap! API listening on http://0.0.0.0:${port}`);
}

bootstrap();
