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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminController = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const class_validator_1 = require("class-validator");
const node_crypto_1 = require("node:crypto");
const leaderboard_service_1 = require("../leaderboard/leaderboard.service");
class AdminLoginDto {
    password;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    __metadata("design:type", String)
], AdminLoginDto.prototype, "password", void 0);
let AdminController = class AdminController {
    leaderboardService;
    config;
    tokenTtlMs = 12 * 60 * 60 * 1000;
    constructor(leaderboardService, config) {
        this.leaderboardService = leaderboardService;
        this.config = config;
    }
    signAdminToken(payload) {
        const secret = this.config.get('SESSION_SECRET', { infer: true });
        return (0, node_crypto_1.createHmac)('sha256', `${secret}:admin`).update(payload).digest('base64url');
    }
    safeCompare(aStr, bStr) {
        const a = Buffer.from(aStr);
        const b = Buffer.from(bStr);
        return a.length === b.length && (0, node_crypto_1.timingSafeEqual)(a, b);
    }
    verifyAdminAccess(authHeader, apiKeyHeader) {
        const expectedKey = this.config.get('ADMIN_API_KEY', { infer: true });
        if (apiKeyHeader && this.safeCompare(apiKeyHeader, expectedKey)) {
            return;
        }
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.slice(7).trim();
            const parts = token.split('.');
            if (parts.length === 2) {
                const [expStr, sig] = parts;
                const expMs = Number(expStr);
                const expectedSig = this.signAdminToken(expStr);
                if (Number.isFinite(expMs) &&
                    Date.now() < expMs &&
                    this.safeCompare(sig, expectedSig)) {
                    return;
                }
            }
        }
        throw new common_1.UnauthorizedException('Invalid or expired admin credentials');
    }
    login(dto) {
        const expectedKey = this.config.get('ADMIN_API_KEY', { infer: true });
        if (!this.safeCompare(dto.password, expectedKey)) {
            throw new common_1.UnauthorizedException('Incorrect admin password / API key');
        }
        const expiresAtMs = Date.now() + this.tokenTtlMs;
        const expStr = String(expiresAtMs);
        const token = `${expStr}.${this.signAdminToken(expStr)}`;
        return {
            token,
            expiresAt: new Date(expiresAtMs).toISOString(),
        };
    }
    async overview(auth, apiKey) {
        this.verifyAdminAccess(auth, apiKey);
        return this.leaderboardService.getAdminOverview();
    }
    async scores(auth, apiKey, search, prizeOnly, page, limit) {
        this.verifyAdminAccess(auth, apiKey);
        return this.leaderboardService.getAllScoresForAdmin({
            search,
            prizeOnly: prizeOnly === 'true' || prizeOnly === '1',
            page: page ? Number.parseInt(page, 10) : 1,
            limit: limit ? Number.parseInt(limit, 10) : 50,
        });
    }
    async applyForPrize(auth, apiKey, search, page, limit) {
        this.verifyAdminAccess(auth, apiKey);
        return this.leaderboardService.getAllScoresForAdmin({
            search,
            prizeOnly: true,
            page: page ? Number.parseInt(page, 10) : 1,
            limit: limit ? Number.parseInt(limit, 10) : 50,
        });
    }
    async system(auth, apiKey) {
        this.verifyAdminAccess(auth, apiKey);
        const data = await this.leaderboardService.getAdminOverview();
        return {
            stats: {
                totalPlayers: data.stats.totalPlayers,
                totalPrizeClaims: data.stats.totalPrizeClaims,
            },
            system: data.system,
        };
    }
    async deleteScore(id, auth, apiKey) {
        this.verifyAdminAccess(auth, apiKey);
        return this.leaderboardService.deleteScoreById(id);
    }
    async rebuildCache(auth, apiKey) {
        this.verifyAdminAccess(auth, apiKey);
        const rebuilt = await this.leaderboardService.rebuildRedisLeaderboard();
        return { rebuilt };
    }
};
exports.AdminController = AdminController;
__decorate([
    (0, common_1.Post)('login'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60_000 } }),
    (0, swagger_1.ApiOperation)({ summary: 'Authenticate admin with ADMIN_API_KEY and receive bearer token' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [AdminLoginDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "login", null);
__decorate([
    (0, common_1.Get)('overview'),
    (0, swagger_1.ApiHeader)({ name: 'Authorization', required: false }),
    (0, swagger_1.ApiHeader)({ name: 'x-admin-api-key', required: false }),
    (0, swagger_1.ApiOperation)({ summary: 'Get admin dashboard overview stats and system health' }),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Headers)('x-admin-api-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "overview", null);
__decorate([
    (0, common_1.Get)('scores'),
    (0, swagger_1.ApiHeader)({ name: 'Authorization', required: false }),
    (0, swagger_1.ApiHeader)({ name: 'x-admin-api-key', required: false }),
    (0, swagger_1.ApiQuery)({ name: 'search', required: false }),
    (0, swagger_1.ApiQuery)({ name: 'prizeOnly', required: false }),
    (0, swagger_1.ApiQuery)({ name: 'page', required: false }),
    (0, swagger_1.ApiQuery)({ name: 'limit', required: false }),
    (0, swagger_1.ApiOperation)({ summary: 'List all user rankings and scores with search & pagination' }),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Headers)('x-admin-api-key')),
    __param(2, (0, common_1.Query)('search')),
    __param(3, (0, common_1.Query)('prizeOnly')),
    __param(4, (0, common_1.Query)('page')),
    __param(5, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "scores", null);
__decorate([
    (0, common_1.Get)('apply-for-prize'),
    (0, swagger_1.ApiHeader)({ name: 'Authorization', required: false }),
    (0, swagger_1.ApiHeader)({ name: 'x-admin-api-key', required: false }),
    (0, swagger_1.ApiQuery)({ name: 'search', required: false }),
    (0, swagger_1.ApiQuery)({ name: 'page', required: false }),
    (0, swagger_1.ApiQuery)({ name: 'limit', required: false }),
    (0, swagger_1.ApiOperation)({ summary: 'List all users who applied for prize with score and contact info' }),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Headers)('x-admin-api-key')),
    __param(2, (0, common_1.Query)('search')),
    __param(3, (0, common_1.Query)('page')),
    __param(4, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "applyForPrize", null);
__decorate([
    (0, common_1.Get)('system'),
    (0, swagger_1.ApiHeader)({ name: 'Authorization', required: false }),
    (0, swagger_1.ApiHeader)({ name: 'x-admin-api-key', required: false }),
    (0, swagger_1.ApiOperation)({ summary: 'Get live system health, Redis cache metrics, and anti-cheat config' }),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Headers)('x-admin-api-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "system", null);
__decorate([
    (0, common_1.Delete)('scores/:id'),
    (0, swagger_1.ApiHeader)({ name: 'Authorization', required: false }),
    (0, swagger_1.ApiHeader)({ name: 'x-admin-api-key', required: false }),
    (0, swagger_1.ApiOperation)({ summary: 'Delete an invalid/cheat score entry and update Redis cache' }),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Headers)('authorization')),
    __param(2, (0, common_1.Headers)('x-admin-api-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "deleteScore", null);
__decorate([
    (0, common_1.Post)('cache/rebuild'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiHeader)({ name: 'Authorization', required: false }),
    (0, swagger_1.ApiHeader)({ name: 'x-admin-api-key', required: false }),
    (0, swagger_1.ApiOperation)({ summary: 'Rebuild Redis leaderboard cache from PostgreSQL' }),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Headers)('x-admin-api-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "rebuildCache", null);
exports.AdminController = AdminController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, common_1.Controller)('api/admin'),
    __metadata("design:paramtypes", [leaderboard_service_1.LeaderboardService,
        config_1.ConfigService])
], AdminController);
//# sourceMappingURL=admin.controller.js.map