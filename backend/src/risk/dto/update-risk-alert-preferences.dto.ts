import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateRiskAlertPreferencesDto {
  @IsOptional()
  @IsBoolean()
  dailyLossEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  tradeRiskEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  openRiskEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  concurrentTradesEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  drawdownEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  missingStopLossEnabled?: boolean;
}
