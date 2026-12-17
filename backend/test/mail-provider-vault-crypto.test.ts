import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, randomBytes } from 'node:crypto';
import { InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailProviderVaultCryptoService } from '../src/mail/mailbox/mail-provider-vault-crypto.service';

const KEY = '0123456789abcdef'.repeat(4);
const CONTEXT = { providerKey: 'ZOHO', credentialPurpose: 'MAILBOX_ACCESS' };

function setup(key?: string, version = 'v1', previousKeys?: string) {
  const config = {
    get(name: string) {
      if (name === 'MAIL_PROVIDER_VAULT_ENCRYPTION_KEY') return key;
      if (name === 'MAIL_PROVIDER_VAULT_KEY_VERSION') return version;
      if (name === 'MAIL_PROVIDER_VAULT_PREVIOUS_KEYS') return previousKeys;
      return undefined;
    },
  } as unknown as ConfigService;

  return new MailProviderVaultCryptoService(config);
}

test('encrypts and decrypts a provider credential', () => {
  const service = setup(KEY);
  const encrypted = service.encrypt('secret-value', CONTEXT);
  assert.equal(encrypted.algorithm, 'AES-256-GCM');
  assert.equal(encrypted.keyVersion, 'v1');
  assert.equal(service.decrypt(encrypted, CONTEXT), 'secret-value');
});

test('uses a fresh IV for each encryption', () => {
  const service = setup(KEY);
  const first = service.encrypt('same-value', CONTEXT);
  const second = service.encrypt('same-value', CONTEXT);
  assert.notEqual(first.iv, second.iv);
  assert.equal(service.decrypt(first, CONTEXT), 'same-value');
  assert.equal(service.decrypt(second, CONTEXT), 'same-value');
});

test('rejects missing or malformed vault keys', () => {
  for (const key of [undefined, '', 'abc', 'z'.repeat(64)]) {
    assert.throws(
      () => setup(key).encrypt('secret', CONTEXT),
      error => error instanceof InternalServerErrorException,
    );
  }
});

test('rejects independently tampered ciphertext and authentication tags', () => {
  const service = setup(KEY);
  const encrypted = service.encrypt('secret', CONTEXT);
  const tamperedCiphertext = {
    ...encrypted,
    ciphertext: Buffer.from('tampered').toString('base64'),
  };
  const tamperedTag = {
    ...encrypted,
    authTag: Buffer.from('0'.repeat(16)).toString('base64'),
  };

  assert.throws(
    () => service.decrypt(tamperedCiphertext, CONTEXT),
    error => error instanceof InternalServerErrorException,
  );
  assert.throws(
    () => service.decrypt(tamperedTag, CONTEXT),
    error => error instanceof InternalServerErrorException,
  );
});

test('binds ciphertext to provider and credential purpose', () => {
  const service = setup(KEY);
  const encrypted = service.encrypt('secret', CONTEXT);

  assert.throws(() => service.decrypt(encrypted, {
    providerKey: 'GOOGLE_WORKSPACE',
    credentialPurpose: 'MAILBOX_ACCESS',
  }));

  assert.throws(() => service.decrypt(encrypted, {
    providerKey: 'ZOHO',
    credentialPurpose: 'REFRESH_TOKEN',
  }));
});

test('rejects a different key and an unsupported key version', () => {
  const encrypted = setup(KEY).encrypt('secret', CONTEXT);

  assert.throws(() => setup('fedcba9876543210'.repeat(4)).decrypt(encrypted, CONTEXT));
  assert.throws(() => setup(KEY, 'v2').decrypt(encrypted, CONTEXT));
});

test('decrypts historical credentials after active-key rotation', () => {
  const oldService = setup(KEY, 'v1');
  const encrypted = oldService.encrypt('rotation-test-secret', CONTEXT);
  const newKey = 'fedcba9876543210'.repeat(4);
  const newService = setup(
    newKey,
    'v2',
    JSON.stringify({ v1: KEY }),
  );

  assert.equal(newService.decrypt(encrypted, CONTEXT), 'rotation-test-secret');

  const newlyEncrypted = newService.encrypt('new-secret', CONTEXT);
  assert.equal(newlyEncrypted.keyVersion, 'v2');
  assert.equal(newService.decrypt(newlyEncrypted, CONTEXT), 'new-secret');
});

test('safely resolves historical key versions named __proto__', () => {
  const oldService = setup(KEY, '__proto__');
  const encrypted = oldService.encrypt('legacy-secret', CONTEXT);
  const newKey = 'fedcba9876543210'.repeat(4);
  const newService = setup(
    newKey,
    'v2',
    `{"__proto__":"${KEY}"}`,
  );

  assert.equal(newService.decrypt(encrypted, CONTEXT), 'legacy-secret');
});

test('rejects authenticated plaintext that is not valid UTF-8', () => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(KEY, 'hex'), iv);
  cipher.setAAD(Buffer.from(
    'TradeVanta:MailProviderCredential:ZOHO:MAILBOX_ACCESS:v1',
    'utf8',
  ));
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from([0xff])),
    cipher.final(),
  ]);
  const encrypted = {
    keyVersion: 'v1',
    algorithm: 'AES-256-GCM' as const,
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  };

  assert.throws(
    () => setup(KEY).decrypt(encrypted, CONTEXT),
    error => error instanceof InternalServerErrorException,
  );
});

test('rejects unavailable historical key versions', () => {
  const encrypted = setup(KEY, 'v1').encrypt('secret', CONTEXT);
  const rotatedService = setup(
    'fedcba9876543210'.repeat(4),
    'v2',
  );

  assert.throws(
    () => rotatedService.decrypt(encrypted, CONTEXT),
    error => error instanceof InternalServerErrorException,
  );
});

test('rejects malformed historical keyrings', () => {
  const encrypted = setup(KEY, 'v1').encrypt('secret', CONTEXT);
  const newKey = 'fedcba9876543210'.repeat(4);

  for (const keyring of [
    '{invalid-json',
    '[]',
    JSON.stringify({ v1: 'short' }),
    JSON.stringify({ v2: KEY }),
    JSON.stringify({ v1: KEY, v0: KEY }),
    JSON.stringify({ v0: newKey }),
  ]) {
    const service = setup(newKey, 'v2', keyring);
    assert.throws(
      () => service.decrypt(encrypted, CONTEXT),
      error => error instanceof InternalServerErrorException,
    );
    assert.throws(
      () => service.encrypt('new-secret', CONTEXT),
      error => error instanceof InternalServerErrorException,
    );
  }
});

test('rejects empty and oversized credentials', () => {
  const service = setup(KEY);
  assert.throws(() => service.encrypt('', CONTEXT));
  assert.throws(() => service.encrypt('x'.repeat(64 * 1024 + 1), CONTEXT));
});

test('rejects invalid credential context', () => {
  const service = setup(KEY);
  assert.throws(() => service.encrypt('secret', {
    providerKey: '../ZOHO',
    credentialPurpose: 'MAILBOX_ACCESS',
  }));
});
