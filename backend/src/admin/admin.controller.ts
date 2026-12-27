import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MinLength } from 'class-validator';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AppEnv } from '../config/env.validation';
import { LeaderboardService } from '../leaderboard/leaderboard.service';

class AdminLoginDto {
  @IsString()
  @MinLength(1)
  password!: string;
}

@ApiTags('admin')
@Controller('api/admin')
export class AdminController {
  private readonly tokenTtlMs = 12 * 60 * 60 * 1000; // 12 hours

  constructor(
    private readonly leaderboardService: LeaderboardService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private signAdminToken(payload: string): string {
    const secret = this.config.get('SESSION_SECRET', { infer: true });
    return createHmac('sha256', `${secret}:admin`).update(payload).digest('base64url');
  }

  private safeCompare(aStr: string, bStr: string): boolean {
    const a = Buffer.from(aStr);
    const b = Buffer.from(bStr);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private verifyAdminAccess(authHeader?: string, apiKeyHeader?: string): void {
    const expectedKey = this.config.get('ADMIN_API_KEY', { infer: true });

    // Option 1: Direct x-admin-api-key header (CLI / curl)
    if (apiKeyHeader && this.safeCompare(apiKeyHeader, expectedKey)) {
      return;
    }

    // Option 2: Bearer token returned by POST /api/admin/login
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const parts = token.split('.');
      if (parts.length === 2) {
        const [expStr, sig] = parts;
        const expMs = Number(expStr);
        const expectedSig = this.signAdminToken(expStr);
        if (
          Number.isFinite(expMs) &&
          Date.now() < expMs &&
          this.safeCompare(sig, expectedSig)
        ) {
          return;
        }
      }
    }

    throw new UnauthorizedException('Invalid or expired admin credentials');
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Authenticate admin with ADMIN_API_KEY and receive bearer token' })
  login(@Body() dto: AdminLoginDto) {
    const expectedKey = this.config.get('ADMIN_API_KEY', { infer: true });
    if (!this.safeCompare(dto.password, expectedKey)) {
      throw new UnauthorizedException('Incorrect admin password / API key');
    }
    const expiresAtMs = Date.now() + this.tokenTtlMs;
    const expStr = String(expiresAtMs);
    const token = `${expStr}.${this.signAdminToken(expStr)}`;
    return {
      token,
      expiresAt: new Date(expiresAtMs).toISOString(),
    };
  }

  @Get('weeks')
  @ApiHeader({ name: 'Authorization', required: false })
  @ApiHeader({ name: 'x-admin-api-key', required: false })
  @ApiOperation({ summary: 'List current and previous weekly periods with score & prize counts' })
  async weeks(
    @Headers('authorization') auth?: string,
    @Headers('x-admin-api-key') apiKey?: string,
  ) {
    this.verifyAdminAccess(auth, apiKey);
    return this.leaderboardService.getAvailableWeeks();
  }

  @Get('overview')
  @ApiHeader({ name: 'Authorization', required: false })
  @ApiHeader({ name: 'x-admin-api-key', required: false })
  @ApiQuery({ name: 'week', required: false, example: 'current' })
  @ApiOperation({ summary: 'Get admin dashboard overview stats and system health (optionally filtered by ?week=)' })
  async overview(
    @Headers('authorization') auth?: string,
    @Headers('x-admin-api-key') apiKey?: string,
    @Query('week') week?: string,
  ) {
    this.verifyAdminAccess(auth, apiKey);
    return this.leaderboardService.getAdminOverview(week);
  }

  @Get('scores')
  @ApiHeader({ name: 'Authorization', required: false })
  @ApiHeader({ name: 'x-admin-api-key', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'prizeOnly', required: false })
  @ApiQuery({ name: 'week', required: false, example: 'current' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOperation({ summary: 'List all user rankings and scores with search, week archive filter & pagination' })
  async scores(
    @Headers('authorization') auth?: string,
    @Headers('x-admin-api-key') apiKey?: string,
    @Query('search') search?: string,
    @Query('prizeOnly') prizeOnly?: string,
    @Query('week') week?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    this.verifyAdminAccess(auth, apiKey);
    return this.leaderboardService.getAllScoresForAdmin({
      search,
      prizeOnly: prizeOnly === 'true' || prizeOnly === '1',
      week,
      page: page ? Number.parseInt(page, 10) : 1,
      limit: limit ? Number.parseInt(limit, 10) : 50,
    });
  }

  @Get('apply-for-prize')
  @ApiHeader({ name: 'Authorization', required: false })
  @ApiHeader({ name: 'x-admin-api-key', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'week', required: false, example: 'current' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOperation({ summary: 'List all users who applied for prize with score, contact info & optional week filter' })
  async applyForPrize(
    @Headers('authorization') auth?: string,
    @Headers('x-admin-api-key') apiKey?: string,
    @Query('search') search?: string,
    @Query('week') week?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    this.verifyAdminAccess(auth, apiKey);
    return this.leaderboardService.getAllScoresForAdmin({
      search,
      prizeOnly: true,
      week,
      page: page ? Number.parseInt(page, 10) : 1,
      limit: limit ? Number.parseInt(limit, 10) : 50,
    });
  }

  @Get('system')
  @ApiHeader({ name: 'Authorization', required: false })
  @ApiHeader({ name: 'x-admin-api-key', required: false })
  @ApiQuery({ name: 'week', required: false })
  @ApiOperation({ summary: 'Get live system health, Redis cache metrics, and anti-cheat config' })
  async system(
    @Headers('authorization') auth?: string,
    @Headers('x-admin-api-key') apiKey?: string,
    @Query('week') week?: string,
  ) {
    this.verifyAdminAccess(auth, apiKey);
    const data = await this.leaderboardService.getAdminOverview(week);
    return {
      stats: {
        totalPlayers: data.stats.totalPlayers,
        totalPrizeClaims: data.stats.totalPrizeClaims,
      },
      system: data.system,
      week: data.week,
    };
  }

  @Delete('scores/:id')
  @ApiHeader({ name: 'Authorization', required: false })
  @ApiHeader({ name: 'x-admin-api-key', required: false })
  @ApiOperation({ summary: 'Delete an invalid/cheat score entry and update Redis cache' })
  async deleteScore(
    @Param('id') id: string,
    @Headers('authorization') auth?: string,
    @Headers('x-admin-api-key') apiKey?: string,
  ) {
    this.verifyAdminAccess(auth, apiKey);
    return this.leaderboardService.deleteScoreById(id);
  }

  @Post('cache/rebuild')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'Authorization', required: false })
  @ApiHeader({ name: 'x-admin-api-key', required: false })
  @ApiOperation({ summary: 'Rebuild Redis leaderboard cache from PostgreSQL' })
  async rebuildCache(
    @Headers('authorization') auth?: string,
    @Headers('x-admin-api-key') apiKey?: string,
  ) {
    this.verifyAdminAccess(auth, apiKey);
    const rebuilt = await this.leaderboardService.rebuildRedisLeaderboard();
    return { rebuilt };
  }
}
