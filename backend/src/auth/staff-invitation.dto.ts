import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class AcceptStaffInvitationDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @MinLength(12)
  password: string;

  @IsEmail()
  personalEmail: string;
}
