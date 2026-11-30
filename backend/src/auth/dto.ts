import { IsEmail, IsOptional, IsString, MinLength, Length } from 'class-validator';
export class RegisterDto { @IsEmail() email!: string; @IsString() @MinLength(12) password!: string; @IsOptional() @IsString() firstName?: string; @IsOptional() @IsString() lastName?: string; }
export class LoginDto { @IsEmail() email!: string; @IsString() password!: string; }
export class EmailDto { @IsEmail() email!: string; }
export class TokenDto { @IsString() token!: string; }
export class ResetPasswordDto extends TokenDto { @IsString() @MinLength(12) password!: string; }

export class MfaCodeDto { @IsString() @Length(6, 8) code: string; }
export class MfaLoginDto { @IsString() challengeToken: string; @IsString() @Length(6, 8) code: string; }
