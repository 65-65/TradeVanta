import {
  IsDateString,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CreateRiskDailyBaselineDto {
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0.00000001)
  @Max(999999999999)
  balance: number;

  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/)
  capturedAt?: string;
}
