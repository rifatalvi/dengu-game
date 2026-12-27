import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { timingSafeEqual } from 'node:crypto';
import type { AppEnv } from '../config/env.validation';
import { SubmitScoreDto } from './dto/submit-score.dto';
import { LeaderboardService } from './leaderboard.service';

@ApiTags('leaderboard')
@Controller('api')
export class LeaderboardController {
  constructor(
    private readonly leaderboardService: LeaderboardService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  @Get('leaderboard')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Get current week public top scores (auto-resets every Monday BD time, NO phone/email exposed)' })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  async getLeaderboard(@Query('limit') limit?: string) {
    const parsed = limit ? Number.parseInt(limit, 10) : 10;
    return this.leaderboardService.getTopScoresWithWeek(parsed);
  }

  @Post('leaderboard')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Submit score & optional private prize claim details' })
  async submitScore(@Body() dto: SubmitScoreDto) {
    return this.leaderboardService.submitScore(dto);
  }

  @Get('admin/prize-entries')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Admin-only list of prize claim entries (optionally filtered by ?week=current|YYYY-MM-DD|all)' })
  @ApiHeader({ name: 'x-admin-api-key', required: true })
  @ApiQuery({ name: 'limit', required: false, example: 100 })
  @ApiQuery({ name: 'week', required: false, example: 'current' })
  async getPrizeEntries(
    @Headers('x-admin-api-key') apiKey: string | undefined,
    @Query('limit') limit?: string,
    @Query('week') week?: string,
  ) {
    const expected = this.config.get('ADMIN_API_KEY', { infer: true });
    if (!apiKey) {
      throw new UnauthorizedException('Missing x-admin-api-key header');
    }
    const a = Buffer.from(apiKey);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid admin API key');
    }
    const parsed = limit ? Number.parseInt(limit, 10) : 100;
    return this.leaderboardService.getPrizeEntries(parsed, undefined, week);
  }
}
