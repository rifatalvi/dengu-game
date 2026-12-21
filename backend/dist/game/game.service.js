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
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const node_crypto_1 = require("node:crypto");
const prisma_service_1 = require("../prisma/prisma.service");
let GameService = class GameService {
    prisma;
    config;
    sessionTtlMs = 5 * 60 * 1000;
    constructor(prisma, config) {
        this.prisma = prisma;
        this.config = config;
    }
    signPayload(payload) {
        const secret = this.config.get('SESSION_SECRET', { infer: true });
        return (0, node_crypto_1.createHmac)('sha256', secret).update(payload).digest('base64url');
    }
    hashValue(value) {
        return (0, node_crypto_1.createHash)('sha256').update(value).digest('hex');
    }
    async createSession(ip) {
        const nonce = (0, node_crypto_1.randomBytes)(16).toString('base64url');
        const startedAt = new Date();
        const expiresAt = new Date(startedAt.getTime() + this.sessionTtlMs);
        const payload = `${startedAt.getTime()}.${nonce}`;
        const signature = this.signPayload(payload);
        const sessionToken = `${payload}.${signature}`;
        const tokenHash = this.hashValue(sessionToken);
        await this.prisma.gameSession.create({
            data: {
                tokenHash,
                startedAt,
                expiresAt,
                ipHash: this.hashValue(`${ip}:${this.config.get('SESSION_SECRET', { infer: true })}`),
            },
        });
        return {
            sessionToken,
            expiresAt: expiresAt.toISOString(),
            serverTime: startedAt.toISOString(),
        };
    }
    async verifyAndConsumeSession(sessionToken) {
        const parts = sessionToken.split('.');
        if (parts.length !== 3) {
            throw new common_1.BadRequestException('Invalid game session token format');
        }
        const [ts, nonce, providedSig] = parts;
        const expectedSig = this.signPayload(`${ts}.${nonce}`);
        const a = Buffer.from(providedSig);
        const b = Buffer.from(expectedSig);
        if (a.length !== b.length || !(0, node_crypto_1.timingSafeEqual)(a, b)) {
            throw new common_1.BadRequestException('Invalid game session signature');
        }
        const tokenHash = this.hashValue(sessionToken);
        const session = await this.prisma.gameSession.findUnique({
            where: { tokenHash },
            select: { id: true, startedAt: true, expiresAt: true, usedAt: true },
        });
        if (!session) {
            throw new common_1.BadRequestException('Game session not found');
        }
        if (session.usedAt) {
            throw new common_1.ConflictException('Score already saved for this game session');
        }
        if (Date.now() > session.expiresAt.getTime()) {
            throw new common_1.BadRequestException('Game session expired — please play a new round');
        }
        const minDurationMs = this.config.get('MIN_GAME_DURATION_SEC', { infer: true }) * 1000;
        const elapsedMs = Date.now() - session.startedAt.getTime();
        if (elapsedMs < minDurationMs) {
            throw new common_1.BadRequestException('Game ended too quickly to be valid');
        }
        return { id: session.id, startedAt: session.startedAt };
    }
};
exports.GameService = GameService;
exports.GameService = GameService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        config_1.ConfigService])
], GameService);
//# sourceMappingURL=game.service.js.map