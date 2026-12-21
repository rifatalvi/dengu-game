import { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../config/env.validation';
import { GameService } from '../game/game.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import type { SubmitScoreDto } from './dto/submit-score.dto';
export interface PublicScoreEntry {
    id: string;
    name: string;
    score: number;
    zapped: number;
    date: string;
}
export declare class LeaderboardService implements OnModuleInit {
    private readonly prisma;
    private readonly redis;
    private readonly gameService;
    private readonly config;
    private readonly logger;
    constructor(prisma: PrismaService, redis: RedisService, gameService: GameService, config: ConfigService<AppEnv, true>);
    onModuleInit(): Promise<void>;
    private normalizeLimit;
    private toPublicEntry;
    getTopScores(limitParam?: number): Promise<PublicScoreEntry[]>;
    submitScore(dto: SubmitScoreDto): Promise<{
        entryId: string;
        rank: number;
        prizeRegistered: boolean;
        list: PublicScoreEntry[];
    }>;
    getPrizeEntries(limitParam?: number, search?: string): Promise<{
        total: number;
        entries: {
            score: number;
            id: string;
            zapped: number;
            maxCombo: number;
            phone: string | null;
            email: string | null;
            university: string | null;
            playerName: string;
            createdAt: Date;
        }[];
    }>;
    rebuildRedisLeaderboard(): Promise<number>;
    getAdminOverview(): Promise<{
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
            score: number;
            id: string;
            zapped: number;
            maxCombo: number;
            wantsPrize: boolean;
            university: string | null;
            playerName: string;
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
    getAllScoresForAdmin(params: {
        search?: string;
        prizeOnly?: boolean;
        limit?: number;
        page?: number;
    }): Promise<{
        total: number;
        page: number;
        limit: number;
        pages: number;
        entries: {
            score: number;
            id: string;
            zapped: number;
            maxCombo: number;
            wantsPrize: boolean;
            phone: string | null;
            email: string | null;
            university: string | null;
            playerName: string;
            createdAt: Date;
            rank: number;
        }[];
    }>;
    deleteScoreById(id: string): Promise<{
        deleted: boolean;
        id: string;
    }>;
}
