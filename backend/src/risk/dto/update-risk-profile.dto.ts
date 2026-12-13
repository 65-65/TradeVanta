import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateRiskProfileDto {
  @IsOptional()
  @IsIn(['USD', 'KES', 'EUR', 'GBP'])
  currency?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.1)
  @Max(10)
  maxRiskPerTrade?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.1)
  @Max(50)
  maxDailyLossPercent?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0.00000001)
  maxDailyLossAmount?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.1)
  @Max(50)
  maxOpenRiskPercent?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxConcurrentTrades?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.1)
  @Max(100)
  maxDrawdownPercent?: number;

  @IsOptional()
  @IsBoolean()
  stopLossRequired?: boolean;
}
