import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AppEnv } from '../config/env.validation';
import { PrismaService } from '../prisma/prisma.service';

export interface VerifiedSession {
  id: string;
  startedAt: Date;
}

@Injectable()
export class GameService {
  private readonly sessionTtlMs = 20 * 60 * 1000; // 20 minutes to finish 10-min game + save score/prize info

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private signPayload(payload: string): string {
    const secret = this.config.get('SESSION_SECRET', { infer: true });
    return createHmac('sha256', secret).update(payload).digest('base64url');
  }

  private hashValue(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  async createSession(ip: string) {
    const nonce = randomBytes(16).toString('base64url');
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

  async verifyAndConsumeSession(sessionToken: string): Promise<VerifiedSession> {
    const parts = sessionToken.split('.');
    if (parts.length !== 3) {
      throw new BadRequestException('Invalid game session token format');
    }

    const [ts, nonce, providedSig] = parts;
    const expectedSig = this.signPayload(`${ts}.${nonce}`);

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new BadRequestException('Invalid game session signature');
    }

    const tokenHash = this.hashValue(sessionToken);
    const session = await this.prisma.gameSession.findUnique({
      where: { tokenHash },
      select: { id: true, startedAt: true, expiresAt: true, usedAt: true },
    });

    if (!session) {
      throw new BadRequestException('Game session not found');
    }

    if (session.usedAt) {
      throw new ConflictException('Score already saved for this game session');
    }

    if (Date.now() > session.expiresAt.getTime()) {
      throw new BadRequestException('Game session expired — please play a new round');
    }

    const minDurationMs =
      this.config.get('MIN_GAME_DURATION_SEC', { infer: true }) * 1000;
    const elapsedMs = Date.now() - session.startedAt.getTime();
    if (elapsedMs < minDurationMs) {
      throw new BadRequestException('Game ended too quickly to be valid');
    }

    return { id: session.id, startedAt: session.startedAt };
  }
}
