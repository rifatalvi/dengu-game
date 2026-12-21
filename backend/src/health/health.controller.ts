import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@ApiTags('health')
@Controller('api/health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @SkipThrottle()
  @ApiOperation({ summary: 'Check API, PostgreSQL, and Redis health' })
  async check() {
    const [postgres, redis] = await Promise.all([
      this.prisma.ping(),
      this.redis.ping(),
    ]);

    const status = {
      ok: postgres && redis,
      services: {
        postgres: postgres ? 'up' : 'down',
        redis: redis ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };

    if (!postgres) {
      throw new ServiceUnavailableException(status);
    }

    return status;
  }
}
