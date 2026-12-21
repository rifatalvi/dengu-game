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
exports.LeaderboardController = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const node_crypto_1 = require("node:crypto");
const submit_score_dto_1 = require("./dto/submit-score.dto");
const leaderboard_service_1 = require("./leaderboard.service");
let LeaderboardController = class LeaderboardController {
    leaderboardService;
    config;
    constructor(leaderboardService, config) {
        this.leaderboardService = leaderboardService;
        this.config = config;
    }
    async getLeaderboard(limit) {
        const parsed = limit ? Number.parseInt(limit, 10) : 10;
        const list = await this.leaderboardService.getTopScores(parsed);
        return { list };
    }
    async submitScore(dto) {
        return this.leaderboardService.submitScore(dto);
    }
    async getPrizeEntries(apiKey, limit) {
        const expected = this.config.get('ADMIN_API_KEY', { infer: true });
        if (!apiKey) {
            throw new common_1.UnauthorizedException('Missing x-admin-api-key header');
        }
        const a = Buffer.from(apiKey);
        const b = Buffer.from(expected);
        if (a.length !== b.length || !(0, node_crypto_1.timingSafeEqual)(a, b)) {
            throw new common_1.UnauthorizedException('Invalid admin API key');
        }
        const parsed = limit ? Number.parseInt(limit, 10) : 100;
        return this.leaderboardService.getPrizeEntries(parsed);
    }
};
exports.LeaderboardController = LeaderboardController;
__decorate([
    (0, common_1.Get)('leaderboard'),
    (0, throttler_1.Throttle)({ default: { limit: 60, ttl: 60_000 } }),
    (0, swagger_1.ApiOperation)({ summary: 'Get public top scores (Redis-cached, NO phone/email exposed)' }),
    (0, swagger_1.ApiQuery)({ name: 'limit', required: false, example: 10 }),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LeaderboardController.prototype, "getLeaderboard", null);
__decorate([
    (0, common_1.Post)('leaderboard'),
    (0, throttler_1.Throttle)({ default: { limit: 15, ttl: 60_000 } }),
    (0, swagger_1.ApiOperation)({ summary: 'Submit score & optional private prize claim details' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [submit_score_dto_1.SubmitScoreDto]),
    __metadata("design:returntype", Promise)
], LeaderboardController.prototype, "submitScore", null);
__decorate([
    (0, common_1.Get)('admin/prize-entries'),
    (0, throttler_1.Throttle)({ default: { limit: 20, ttl: 60_000 } }),
    (0, swagger_1.ApiOperation)({ summary: 'Admin-only list of prize claim entries (name, phone, email, score)' }),
    (0, swagger_1.ApiHeader)({ name: 'x-admin-api-key', required: true }),
    (0, swagger_1.ApiQuery)({ name: 'limit', required: false, example: 100 }),
    __param(0, (0, common_1.Headers)('x-admin-api-key')),
    __param(1, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LeaderboardController.prototype, "getPrizeEntries", null);
exports.LeaderboardController = LeaderboardController = __decorate([
    (0, swagger_1.ApiTags)('leaderboard'),
    (0, common_1.Controller)('api'),
    __metadata("design:paramtypes", [leaderboard_service_1.LeaderboardService,
        config_1.ConfigService])
], LeaderboardController);
//# sourceMappingURL=leaderboard.controller.js.map