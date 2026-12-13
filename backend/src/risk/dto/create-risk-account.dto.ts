import {
  IsIn,
  IsNumber,
  Matches,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRiskAccountDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsIn(['MANUAL'])
  accountType?: string;

  @IsIn(['USD', 'KES', 'EUR', 'GBP'])
  currency: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0)
  @Max(999999999999)
  initialBalance?: number;
}
