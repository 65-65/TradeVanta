import {
  IsDateString,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

export class CreateRiskAccountSnapshotDto {
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  @Max(999999999999)
  balance: number;

  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  @Max(999999999999)
  equity: number;

  @IsOptional()
  @IsDateString()
  capturedAt?: string;
}
