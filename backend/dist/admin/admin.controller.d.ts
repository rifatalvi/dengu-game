import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../config/env.validation';
import { LeaderboardService } from '../leaderboard/leaderboard.service';
declare class AdminLoginDto {
    password: string;
}
export declare class AdminController {
    private readonly leaderboardService;
    private readonly config;
    private readonly tokenTtlMs;
    constructor(leaderboardService: LeaderboardService, config: ConfigService<AppEnv, true>);
    private signAdminToken;
    private safeCompare;
    private verifyAdminAccess;
    login(dto: AdminLoginDto): {
        token: string;
        expiresAt: string;
    };
    overview(auth?: string, apiKey?: string): Promise<{
        stats: {
            totalPlayers: number;
            totalPrizeClaims: number;
            totalSessions: number;
            topScore: number;
            topPlayer: string | null;
            topUniversity: string | null;
            avgScore: number;
            totalZapped: number;
            bestCombo: number;
        };
        recentScores: {
            id: string;
            score: number;
            maxCombo: number;
            zapped: number;
            wantsPrize: boolean;
            playerName: string;
            university: string | null;
            createdAt: Date;
        }[];
        system: {
            postgres: string;
            redis: string;
            redisZsetCount: number;
            cacheTtlSec: number;
            maxScoreAllowed: number;
            maxZappedAllowed: number;
            minGameDurationSec: number;
            timestamp: string;
        };
    }>;
    scores(auth?: string, apiKey?: string, search?: string, prizeOnly?: string, page?: string, limit?: string): Promise<{
        total: number;
        page: number;
        limit: number;
        pages: number;
        entries: {
            id: string;
            score: number;
            maxCombo: number;
            zapped: number;
            wantsPrize: boolean;
            playerName: string;
            phone: string | null;
            email: string | null;
            university: string | null;
            createdAt: Date;
            rank: number;
        }[];
    }>;
    applyForPrize(auth?: string, apiKey?: string, search?: string, page?: string, limit?: string): Promise<{
        total: number;
        page: number;
        limit: number;
        pages: number;
        entries: {
            id: string;
            score: number;
            maxCombo: number;
            zapped: number;
            wantsPrize: boolean;
            playerName: string;
            phone: string | null;
            email: string | null;
            university: string | null;
            createdAt: Date;
            rank: number;
        }[];
    }>;
    system(auth?: string, apiKey?: string): Promise<{
        stats: {
            totalPlayers: number;
            totalPrizeClaims: number;
        };
        system: {
            postgres: string;
            redis: string;
            redisZsetCount: number;
            cacheTtlSec: number;
            maxScoreAllowed: number;
            maxZappedAllowed: number;
            minGameDurationSec: number;
            timestamp: string;
        };
    }>;
    deleteScore(id: string, auth?: string, apiKey?: string): Promise<{
        deleted: boolean;
        id: string;
    }>;
    rebuildCache(auth?: string, apiKey?: string): Promise<{
        rebuilt: number;
    }>;
}
export {};
