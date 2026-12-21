import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../config/env.validation';
import { PrismaService } from '../prisma/prisma.service';
export interface VerifiedSession {
    id: string;
    startedAt: Date;
}
export declare class GameService {
    private readonly prisma;
    private readonly config;
    private readonly sessionTtlMs;
    constructor(prisma: PrismaService, config: ConfigService<AppEnv, true>);
    private signPayload;
    private hashValue;
    createSession(ip: string): Promise<{
        sessionToken: string;
        expiresAt: string;
        serverTime: string;
    }>;
    verifyAndConsumeSession(sessionToken: string): Promise<VerifiedSession>;
}
