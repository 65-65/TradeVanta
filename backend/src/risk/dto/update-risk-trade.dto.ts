import {
  IsDateString,
  IsIn,
  IsNumber,
  Matches,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateRiskTradeDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(40)
  instrument?: string;

  @IsOptional()
  @IsIn(['LONG', 'SHORT'])
  direction?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0.00000001)
  @Max(99999999999999)
  quantity?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 10 })
  @Min(0.0000000001)
  @Max(99999999999999)
  entryPrice?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 10 })
  @Min(0.0000000001)
  @Max(99999999999999)
  stopLoss?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 10 })
  @Min(0.0000000001)
  @Max(99999999999999)
  exitPrice?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(-999999999999)
  @Max(999999999999)
  realizedPnl?: number;

  @IsOptional()
  @IsIn(['OPEN', 'CLOSED'])
  status?: string;

  @IsOptional()
  @IsDateString()
  openedAt?: string;

  @IsOptional()
  @IsDateString()
  closedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
