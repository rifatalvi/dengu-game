import { Module } from '@nestjs/common';
import { LeaderboardModule } from '../leaderboard/leaderboard.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [LeaderboardModule],
  controllers: [AdminController],
})
export class AdminModule {}
