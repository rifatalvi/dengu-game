import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../config/env.validation';
import { SubmitScoreDto } from './dto/submit-score.dto';
import { LeaderboardService } from './leaderboard.service';
export declare class LeaderboardController {
    private readonly leaderboardService;
    private readonly config;
    constructor(leaderboardService: LeaderboardService, config: ConfigService<AppEnv, true>);
    getLeaderboard(limit?: string): Promise<{
        list: import("./leaderboard.service").PublicScoreEntry[];
    }>;
    submitScore(dto: SubmitScoreDto): Promise<{
        entryId: string;
        rank: number;
        prizeRegistered: boolean;
        list: import("./leaderboard.service").PublicScoreEntry[];
    }>;
    getPrizeEntries(apiKey: string | undefined, limit?: string): Promise<{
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
}
