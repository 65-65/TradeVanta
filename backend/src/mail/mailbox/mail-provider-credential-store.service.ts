import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Inject,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { MAIL_PROVIDER_CREDENTIAL_VAULT } from './mailbox.constants';
import type { MailProviderCredentialVault } from './mail-provider-credential-vault.interface';

const IDENTIFIER_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

export interface StoredMailProviderCredentialMetadata {
  id: string;
  providerKey: string;
  credentialPurpose: string;
  keyVersion: string;
  status: string;
  expiresAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class MailProviderCredentialStoreService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MAIL_PROVIDER_CREDENTIAL_VAULT)
    private readonly vault: MailProviderCredentialVault,
  ) {}

  private validateIdentifier(value: string, label: string): void {
    if (typeof value !== 'string' || !IDENTIFIER_PATTERN.test(value)) {
      throw new BadRequestException(`${label} is invalid.`);
    }
  }

  private lockKey(providerKey: string, credentialPurpose: string): string {
    return `mail-provider-credential:${providerKey}:${credentialPurpose}`;
  }

  async storeCredential(
    providerKey: string,
    credentialPurpose: string,
    plaintext: string,
    actorUserId: string,
    expiresAt?: Date,
  ): Promise<StoredMailProviderCredentialMetadata> {
    this.validateIdentifier(providerKey, 'Provider key');
    this.validateIdentifier(credentialPurpose, 'Credential purpose');
    this.validateIdentifier(actorUserId, 'Actor');

    if (
      typeof plaintext !== 'string' ||
      Buffer.byteLength(plaintext, 'utf8') === 0 ||
      Buffer.byteLength(plaintext, 'utf8') > 64 * 1024
    ) {
      throw new BadRequestException('Mail provider credential value is invalid.');
    }

    if (
      expiresAt &&
      (!(expiresAt instanceof Date) ||
        !Number.isFinite(expiresAt.getTime()) ||
        expiresAt <= new Date())
    ) {
      throw new BadRequestException('Credential expiry must be a future date.');
    }

    const encrypted = this.vault.encrypt(plaintext, {
      providerKey,
      credentialPurpose,
    });

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtextextended(${this.lockKey(providerKey, credentialPurpose)}, 0)
        )
      `;

      const replaced = await tx.mailProviderCredential.updateMany({
        where: {
          providerKey,
          credentialPurpose,
          status: 'ACTIVE',
          revokedAt: null,
        },
        data: {
          status: 'REVOKED',
          revokedAt: new Date(),
        },
      });

      const record = await tx.mailProviderCredential.create({
        data: {
          providerKey,
          credentialPurpose,
          keyVersion: encrypted.keyVersion,
          algorithm: encrypted.algorithm,
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
          status: 'ACTIVE',
          expiresAt: expiresAt ?? null,
          createdBy: actorUserId,
        },
        select: {
          id: true,
          providerKey: true,
          credentialPurpose: true,
          keyVersion: true,
          status: true,
          expiresAt: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'MAIL_PROVIDER_CREDENTIAL_STORED',
          resource: 'MAIL_PROVIDER_CREDENTIAL',
          resourceId: record.id,
          outcome: 'SUCCESS',
          metadata: {
            providerKey,
            credentialPurpose,
            keyVersion: encrypted.keyVersion,
            replacedCount: replaced.count,
            expiresAt: record.expiresAt?.toISOString() ?? null,
          },
        },
      });

      return record;
    });
  }

  async getCredential(
    providerKey: string,
    credentialPurpose: string,
  ): Promise<string | null> {
    this.validateIdentifier(providerKey, 'Provider key');
    this.validateIdentifier(credentialPurpose, 'Credential purpose');

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtextextended(${this.lockKey(providerKey, credentialPurpose)}, 0)
        )
      `;

      const records = await tx.mailProviderCredential.findMany({
        where: {
          providerKey,
          credentialPurpose,
          status: 'ACTIVE',
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: { createdAt: 'desc' },
        take: 2,
        select: {
          keyVersion: true,
          algorithm: true,
          ciphertext: true,
          iv: true,
          authTag: true,
        },
      });

      if (records.length > 1) {
        throw new InternalServerErrorException(
          'Multiple active credentials exist for this provider purpose.',
        );
      }

      if (records.length === 0) return null;

      const record = records[0];

      try {
        return this.vault.decrypt(
          {
            keyVersion: record.keyVersion,
            algorithm: record.algorithm as 'AES-256-GCM',
            ciphertext: record.ciphertext,
            iv: record.iv,
            authTag: record.authTag,
          },
          { providerKey, credentialPurpose },
        );
      } catch {
        throw new InternalServerErrorException(
          'Mail provider credential could not be retrieved.',
        );
      }
    });
  }

  async revokeCredential(
    providerKey: string,
    credentialPurpose: string,
    actorUserId: string,
  ): Promise<{ revokedCount: number }> {
    this.validateIdentifier(providerKey, 'Provider key');
    this.validateIdentifier(credentialPurpose, 'Credential purpose');
    this.validateIdentifier(actorUserId, 'Actor');

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtextextended(${this.lockKey(providerKey, credentialPurpose)}, 0)
        )
      `;

      const revokedAt = new Date();

      const result = await tx.mailProviderCredential.updateMany({
        where: {
          providerKey,
          credentialPurpose,
          status: 'ACTIVE',
          revokedAt: null,
        },
        data: {
          status: 'REVOKED',
          revokedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'MAIL_PROVIDER_CREDENTIAL_REVOKED',
          resource: 'MAIL_PROVIDER_CREDENTIAL',
          outcome: 'SUCCESS',
          metadata: {
            providerKey,
            credentialPurpose,
            revokedCount: result.count,
          },
        },
      });

      return { revokedCount: result.count };
    });
  }
}
