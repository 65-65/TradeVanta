import { IsBoolean, IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { PrivacyConsentPurpose } from '@prisma/client';

export class AcceptLegalDocumentDto {
  @IsString()
  @IsNotEmpty()
  documentId!: string;
}

export class RecordPrivacyConsentDto {
  @IsEnum(PrivacyConsentPurpose)
  purpose!: PrivacyConsentPurpose;

  @IsString()
  @IsNotEmpty()
  policyVersion!: string;

  @IsBoolean()
  granted!: boolean;
}
