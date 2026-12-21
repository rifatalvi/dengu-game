"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const compress_1 = __importDefault(require("@fastify/compress"));
const cors_1 = __importDefault(require("@fastify/cors"));
const helmet_1 = __importDefault(require("@fastify/helmet"));
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const core_1 = require("@nestjs/core");
const platform_fastify_1 = require("@nestjs/platform-fastify");
const swagger_1 = require("@nestjs/swagger");
const nestjs_pino_1 = require("nestjs-pino");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, new platform_fastify_1.FastifyAdapter({
        logger: false,
        trustProxy: true,
        bodyLimit: 32 * 1024,
    }), { bufferLogs: true });
    app.useLogger(app.get(nestjs_pino_1.Logger));
    const config = app.get((config_1.ConfigService));
    const nodeEnv = config.get('NODE_ENV', { infer: true });
    const port = config.get('PORT', { infer: true });
    const corsRaw = config.get('CORS_ORIGINS', { infer: true });
    const allowedOrigins = corsRaw
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
    await app.register(helmet_1.default, {
        contentSecurityPolicy: false,
    });
    await app.register(compress_1.default, {
        encodings: ['br', 'gzip', 'deflate'],
        threshold: 512,
    });
    await app.register(cors_1.default, {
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
    const fastify = app.getHttpAdapter().getInstance();
    const findExisting = (candidates) => candidates.find((p) => (0, node_fs_1.existsSync)(p));
    const gameHtmlPath = findExisting([
        (0, node_path_1.resolve)(process.cwd(), 'public', 'dengue_zap_aedes_defense_v2.html'),
        (0, node_path_1.resolve)(process.cwd(), '..', 'dengue_zap_aedes_defense_v2.html'),
    ]);
    const adminHtmlPath = findExisting([
        (0, node_path_1.resolve)(process.cwd(), 'public', 'login', 'admin', 'index.html'),
        (0, node_path_1.resolve)(process.cwd(), '..', 'login', 'admin', 'index.html'),
    ]);
    if (gameHtmlPath) {
        const serveGame = (_req, reply) => {
            reply.type('text/html; charset=utf-8').send((0, node_fs_1.readFileSync)(gameHtmlPath, 'utf8'));
        };
        fastify.get('/', serveGame);
        fastify.get('/dengue_zap_aedes_defense_v2.html', serveGame);
    }
    if (adminHtmlPath) {
        const serveAdmin = (_req, reply) => {
            reply.type('text/html; charset=utf-8').send((0, node_fs_1.readFileSync)(adminHtmlPath, 'utf8'));
        };
        fastify.get('/login/admin', serveAdmin);
        fastify.get('/login/admin/', serveAdmin);
    }
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
    }));
    app.enableShutdownHooks();
    if (nodeEnv !== 'production') {
        const swaggerConfig = new swagger_1.DocumentBuilder()
            .setTitle('Dengue Zap! — ISc 2027 API')
            .setDescription('High-concurrency NestJS + Fastify + PostgreSQL + Redis backend for Dengue Zap! leaderboard & prize claims.')
            .setVersion('1.0')
            .build();
        const doc = swagger_1.SwaggerModule.createDocument(app, swaggerConfig);
        swagger_1.SwaggerModule.setup('api/docs', app, doc);
    }
    await app.listen(port, '0.0.0.0');
    const logger = app.get(nestjs_pino_1.Logger);
    logger.log(`Dengue Zap! API listening on http://0.0.0.0:${port}`);
}
bootstrap();
//# sourceMappingURL=main.js.map