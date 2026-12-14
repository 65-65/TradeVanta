import {
  IsDateString,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CloseRiskTradeDto {
  @IsNumber({ maxDecimalPlaces: 10 })
  @Min(0.0000000001)
  @Max(99999999999999)
  exitPrice: number;

  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/)
  closedAt: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(-999999999999)
  @Max(999999999999)
  realizedPnl?: number;
}
