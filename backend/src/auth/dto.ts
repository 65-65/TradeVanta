import { IsEmail, IsOptional, IsString, MinLength, Length, IsBoolean, Equals, IsNotEmpty, Matches } from 'class-validator';
export class RegisterDto { @IsEmail() email!: string; @IsBoolean() @Equals(true) acceptTerms!: boolean; @IsString() @IsNotEmpty() termsDocumentId!: string; @IsString() @MinLength(12) password!: string; @IsOptional() @IsString() firstName?: string; @IsOptional() @IsString() lastName?: string; }
export class LoginDto { @IsEmail() email!: string; @IsString() password!: string; }
export class EmailDto { @IsEmail() email!: string; }
export class TokenDto { @IsString() token!: string; }
export class ResetPasswordDto extends TokenDto { @IsString() @MinLength(12) password!: string; }

export class MfaCodeDto { @IsString() @Length(6, 8) code: string; }
export class MfaLoginDto { @IsString() challengeToken: string; @IsString() @Length(6, 8) code: string; }

export class StaffEmailCodeDto {
  @IsString() @IsNotEmpty() challengeId!: string;
  @IsString() @Length(6, 6) @Matches(/^\d{6}$/) code!: string;
}
export class StaffEmailCodeResendDto {
  @IsString() @IsNotEmpty() challengeId!: string;
}


export class ChangePasswordDto {
  @IsString() @IsNotEmpty() currentPassword!: string;
  @IsString() @MinLength(12) newPassword!: string;
}

export class StaffCompanyEmailStartDto {
  @IsString()
  @IsNotEmpty()
  continuationToken!: string;
}

export class StaffCompanyEmailVerifyDto {
  @IsString()
  @IsNotEmpty()
  continuationToken!: string;

  @IsString()
  @IsNotEmpty()
  challengeId!: string;

  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  code!: string;
}

export class StaffCompanyEmailResendDto {
  @IsString()
  @IsNotEmpty()
  continuationToken!: string;
}
