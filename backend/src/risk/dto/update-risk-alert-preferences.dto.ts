import { IsBoolean, ValidateIf } from 'class-validator';

export class UpdateRiskAlertPreferencesDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  dailyLossEnabled?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  tradeRiskEnabled?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  openRiskEnabled?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  concurrentTradesEnabled?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  drawdownEnabled?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  missingStopLossEnabled?: boolean;
}
