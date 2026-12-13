import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTradingSessionDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-z0-9_-]{2,40}$/)
  sessionKey: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  timezone: string;

  @IsInt()
  @Min(0)
  @Max(1439)
  openMinute: number;

  @IsInt()
  @Min(0)
  @Max(1439)
  closeMinute: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays?: number[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
