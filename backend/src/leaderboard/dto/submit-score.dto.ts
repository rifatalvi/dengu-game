import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class SubmitScoreDto {
  @ApiProperty({ example: 'Rifat Alvi', maxLength: 20 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1, { message: 'Please enter your name' })
  @MaxLength(20, { message: 'Name must be at most 20 characters' })
  name!: string;

  @ApiProperty({ example: 420 })
  @IsInt()
  @Min(0)
  @Max(200000)
  score!: number;

  @ApiProperty({ example: 18 })
  @IsInt()
  @Min(0)
  @Max(5000)
  zapped!: number;

  @ApiPropertyOptional({ example: 7 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5000)
  maxCombo?: number = 0;

  @ApiProperty({ description: 'Signed token returned by POST /api/game/start' })
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  sessionToken!: string;

  @ApiPropertyOptional({
    description: 'Set true if player opts in to provide contact info for prizes',
  })
  @IsOptional()
  @IsBoolean()
  wantsPrize?: boolean = false;

  @ApiPropertyOptional({ example: '01712345678' })
  @ValidateIf((o: SubmitScoreDto) => Boolean(o.phone && o.phone.trim().length > 0))
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[+\d][\d\s\-()]{6,20}$/, {
    message: 'Please enter a valid phone number',
  })
  phone?: string;

  @ApiPropertyOptional({ example: 'student@uttara.ac.bd' })
  @ValidateIf((o: SubmitScoreDto) => Boolean(o.wantsPrize) || Boolean(o.email && o.email.trim().length > 0))
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Please enter a valid email address' })
  @MaxLength(120)
  email?: string;

  @ApiPropertyOptional({ example: 'Uttara University' })
  @ValidateIf((o: SubmitScoreDto) => Boolean(o.university && o.university.trim().length > 0))
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2, { message: 'Please enter your university name' })
  @MaxLength(100, { message: 'University name must be at most 100 characters' })
  university?: string;
}
