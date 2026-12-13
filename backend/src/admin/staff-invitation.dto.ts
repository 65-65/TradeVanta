import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateStaffInvitationDto {
  @IsEmail()
  @MaxLength(254)
  personalEmail: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  roleKey: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string;
}
