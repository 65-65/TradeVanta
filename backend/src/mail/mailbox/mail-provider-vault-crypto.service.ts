import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TextDecoder } from 'node:util';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type CipherGCM,
  type DecipherGCM,
} from 'crypto';
import type {
  EncryptedMailProviderCredential,
  MailProviderCredentialContext,
  MailProviderCredentialVault,
} from './mail-provider-credential-vault.interface';

const ALGORITHM = 'AES-256-GCM' as const;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const MAX_CREDENTIAL_BYTES = 64 * 1024;
const VERSION_PATTERN = /^[A-Za-z0-9._-]{1,32}$/;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

@Injectable()
export class MailProviderVaultCryptoService implements MailProviderCredentialVault {
  constructor(private readonly config: ConfigService) {}

  private key(): Buffer {
    const value = this.config.get<string>('MAIL_PROVIDER_VAULT_ENCRYPTION_KEY');

    if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) {
      throw new InternalServerErrorException(
        'Mail provider credential vault encryption is not configured.',
      );
    }

    return Buffer.from(value, 'hex');
  }

  private keyVersion(): string {
    const value = this.config.get<string>('MAIL_PROVIDER_VAULT_KEY_VERSION') || 'v1';

    if (!VERSION_PATTERN.test(value)) {
      throw new InternalServerErrorException(
        'Mail provider credential vault key version is invalid.',
      );
    }

    return value;
  }

  private previousKeys(activeVersion: string): Record<string, string> {
    const configured = this.config.get<string>(
      'MAIL_PROVIDER_VAULT_PREVIOUS_KEYS',
    );

    if (!configured) return {};

    let parsed: unknown;

    try {
      parsed = JSON.parse(configured);
    } catch {
      throw new InternalServerErrorException(
        'Mail provider credential vault keyring is invalid.',
      );
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new InternalServerErrorException(
        'Mail provider credential vault keyring is invalid.',
      );
    }

    const entries = Object.entries(parsed as Record<string, unknown>);
    const activeKey = this.key().toString('hex');
    const seenKeys = new Set<string>([activeKey]);
    const result = Object.create(null) as Record<string, string>;

    for (const [keyVersion, keyValue] of entries) {
      if (
        !VERSION_PATTERN.test(keyVersion) ||
        keyVersion === activeVersion ||
        typeof keyValue !== 'string' ||
        !/^[a-fA-F0-9]{64}$/.test(keyValue)
      ) {
        throw new InternalServerErrorException(
          'Mail provider credential vault keyring is invalid.',
        );
      }

      const normalizedKey = keyValue.toLowerCase();

      if (seenKeys.has(normalizedKey)) {
        throw new InternalServerErrorException(
          'Mail provider credential vault keyring is invalid.',
        );
      }

      seenKeys.add(normalizedKey);
      result[keyVersion] = keyValue;
    }

    return result;
  }

  private keyForVersion(version: string): Buffer {
    const activeVersion = this.keyVersion();
    const historicalKeys = this.previousKeys(activeVersion);

    if (version === activeVersion) {
      return this.key();
    }

    const historicalKey = historicalKeys[version];

    if (!historicalKey) {
      throw new InternalServerErrorException(
        'Mail provider credential vault key version is unavailable.',
      );
    }

    return Buffer.from(historicalKey, 'hex');
  }

  private aad(
    context: MailProviderCredentialContext,
    keyVersion: string,
  ): Buffer {
    if (
      !context ||
      typeof context.providerKey !== 'string' ||
      !IDENTIFIER_PATTERN.test(context.providerKey) ||
      typeof context.credentialPurpose !== 'string' ||
      !IDENTIFIER_PATTERN.test(context.credentialPurpose)
    ) {
      throw new InternalServerErrorException(
        'Mail provider credential context is invalid.',
      );
    }

    return Buffer.from(
      `TradeVanta:MailProviderCredential:${context.providerKey}:${context.credentialPurpose}:${keyVersion}`,
      'utf8',
    );
  }

  encrypt(
    plaintext: string,
    context: MailProviderCredentialContext,
  ): EncryptedMailProviderCredential {
    if (
      typeof plaintext !== 'string' ||
      Buffer.byteLength(plaintext, 'utf8') === 0 ||
      Buffer.byteLength(plaintext, 'utf8') > MAX_CREDENTIAL_BYTES
    ) {
      throw new InternalServerErrorException(
        'Mail provider credential value is invalid.',
      );
    }

    const keyVersion = this.keyVersion();
    const aad = this.aad(context, keyVersion);
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.keyForVersion(keyVersion), iv) as CipherGCM;

    cipher.setAAD(aad);

    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);

    return {
      keyVersion,
      algorithm: ALGORITHM,
      ciphertext: ciphertext.toString('base64'),
      iv: iv.toString('base64'),
      authTag: cipher.getAuthTag().toString('base64'),
    };
  }

  decrypt(
    encrypted: EncryptedMailProviderCredential,
    context: MailProviderCredentialContext,
  ): string {
    try {
      if (
        !encrypted ||
        encrypted.algorithm !== ALGORITHM ||
        typeof encrypted.keyVersion !== 'string' ||
        !VERSION_PATTERN.test(encrypted.keyVersion) ||
        typeof encrypted.ciphertext !== 'string' ||
        typeof encrypted.iv !== 'string' ||
        typeof encrypted.authTag !== 'string'
      ) {
        throw new Error('Invalid encrypted credential envelope.');
      }

      const iv = Buffer.from(encrypted.iv, 'base64');
      const ciphertext = Buffer.from(encrypted.ciphertext, 'base64');
      const authTag = Buffer.from(encrypted.authTag, 'base64');

      if (
        iv.length !== IV_BYTES ||
        authTag.length !== AUTH_TAG_BYTES ||
        ciphertext.length === 0 ||
        ciphertext.length > MAX_CREDENTIAL_BYTES ||
        iv.toString('base64') !== encrypted.iv ||
        authTag.toString('base64') !== encrypted.authTag ||
        ciphertext.toString('base64') !== encrypted.ciphertext
      ) {
        throw new Error('Invalid encrypted credential encoding.');
      }

      const decipher = createDecipheriv(ALGORITHM, this.keyForVersion(encrypted.keyVersion), iv) as DecipherGCM;
      decipher.setAAD(this.aad(context, encrypted.keyVersion));
      decipher.setAuthTag(authTag);

      const plaintext = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]);

      return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    } catch {
      throw new InternalServerErrorException(
        'Mail provider credential could not be decrypted.',
      );
    }
  }
}
