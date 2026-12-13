import {
  IsBoolean,
  IsIn,
  IsNumber,
  Matches,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateRiskAccountDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(['USD', 'KES', 'EUR', 'GBP'])
  currency?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  @Max(999999999999)
  initialBalance?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
