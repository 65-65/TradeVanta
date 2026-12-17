import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { MailProviderCredentialStoreService } from '../src/mail/mailbox/mail-provider-credential-store.service';

const encrypted = {
  keyVersion: 'v1',
  algorithm: 'AES-256-GCM' as const,
  ciphertext: 'ENCRYPTED_VALUE',
  iv: 'RANDOM_IV',
  authTag: 'AUTH_TAG',
};

const activeRecord = {
  id: 'credential-1',
  providerKey: 'ZOHO',
  credentialPurpose: 'MAILBOX_CLIENT',
  keyVersion: 'v1',
  algorithm: 'AES-256-GCM',
  ciphertext: encrypted.ciphertext,
  iv: encrypted.iv,
  authTag: encrypted.authTag,
  status: 'ACTIVE',
  expiresAt: null,
  createdAt: new Date('2026-12-16T06:00:00.000Z'),
};

function setup(options: {
  records?: any[];
  updateCount?: number;
  auditError?: Error;
  createError?: Error;
  decryptError?: Error;
} = {}) {
  const updates: any[] = [];
  const creates: any[] = [];
  const audits: any[] = [];
  const locks: any[] = [];
  const lookups: any[] = [];
  const encryptCalls: any[] = [];
  const decryptCalls: any[] = [];

  const tx = {
    async $queryRaw(strings: TemplateStringsArray, ...values: any[]) {
      locks.push({ strings: [...strings], values });
      return [];
    },
    mailProviderCredential: {
      async updateMany(args: any) {
        updates.push(args);
        return { count: options.updateCount ?? 1 };
      },
      async create(args: any) {
        creates.push(args);
        if (options.createError) throw options.createError;
        return {
          id: 'credential-new',
          providerKey: args.data.providerKey,
          credentialPurpose: args.data.credentialPurpose,
          keyVersion: args.data.keyVersion,
          status: args.data.status,
          expiresAt: args.data.expiresAt,
          createdAt: new Date('2026-12-16T06:00:00.000Z'),
        };
      },
      async findMany(args: any) {
        lookups.push(args);
        return options.records ?? [];
      },
    },
    auditLog: {
      async create(args: any) {
        audits.push(args);
        if (options.auditError) throw options.auditError;
        return { id: 'audit-1' };
      },
    },
  };

  const prisma = {
    async $transaction(callback: (client: any) => Promise<any>) {
      return callback(tx);
    },
  };

  const vault = {
    encrypt(plaintext: string, context: any) {
      encryptCalls.push({ plaintext, context });
      return encrypted;
    },
    decrypt(envelope: any, context: any) {
      decryptCalls.push({ envelope, context });
      if (options.decryptError) throw options.decryptError;
      return 'provider-secret';
    },
  };

  return {
    service: new MailProviderCredentialStoreService(
      prisma as any,
      vault as any,
    ),
    updates,
    creates,
    audits,
    locks,
    lookups,
    encryptCalls,
    decryptCalls,
  };
}

test('stores encrypted credentials and returns safe metadata only', async () => {
  const ctx = setup();

  const result = await ctx.service.storeCredential(
    'ZOHO',
    'MAILBOX_CLIENT',
    'plaintext-provider-secret',
    'staff-user-1',
  );

  assert.equal(result.id, 'credential-new');
  assert.equal(result.status, 'ACTIVE');
  assert.equal('ciphertext' in result, false);
  assert.equal('iv' in result, false);
  assert.equal('authTag' in result, false);

  assert.equal(ctx.encryptCalls.length, 1);
  assert.equal(ctx.encryptCalls[0].plaintext, 'plaintext-provider-secret');
  assert.deepEqual(ctx.encryptCalls[0].context, {
    providerKey: 'ZOHO',
    credentialPurpose: 'MAILBOX_CLIENT',
  });

  assert.equal(ctx.locks.length, 1);
  assert.deepEqual(ctx.locks[0].values, [
    'mail-provider-credential:ZOHO:MAILBOX_CLIENT',
  ]);

  assert.equal(ctx.updates.length, 1);
  assert.equal(ctx.updates[0].data.status, 'REVOKED');
  assert.equal(ctx.creates.length, 1);
  assert.equal(ctx.creates[0].data.ciphertext, 'ENCRYPTED_VALUE');
  assert.equal(ctx.creates[0].data.createdBy, 'staff-user-1');

  assert.equal(ctx.audits.length, 1);
  assert.equal(ctx.audits[0].data.action, 'MAIL_PROVIDER_CREDENTIAL_STORED');
  assert.deepEqual(ctx.audits[0].data.metadata, {
    providerKey: 'ZOHO',
    credentialPurpose: 'MAILBOX_CLIENT',
    keyVersion: 'v1',
    replacedCount: 1,
    expiresAt: null,
  });
  assert.equal(
    JSON.stringify(ctx.audits).includes('plaintext-provider-secret'),
    false,
  );
  assert.equal(
    JSON.stringify(ctx.audits).includes('ENCRYPTED_VALUE'),
    false,
  );
});

test('stores an explicit future expiry', async () => {
  const ctx = setup();
  const expiry = new Date(Date.now() + 60_000);

  const result = await ctx.service.storeCredential(
    'ZOHO',
    'MAILBOX_CLIENT',
    'secret',
    'staff-user-1',
    expiry,
  );

  assert.equal(result.expiresAt?.getTime(), expiry.getTime());
  assert.equal(ctx.creates[0].data.expiresAt, expiry);
});

test('rejects invalid identifiers, empty credentials and expired dates', async () => {
  const ctx = setup();

  await assert.rejects(
    ctx.service.storeCredential('', 'MAILBOX_CLIENT', 'secret', 'staff-user-1'),
    BadRequestException,
  );
  await assert.rejects(
    ctx.service.storeCredential('ZOHO', 'MAILBOX_CLIENT', '', 'staff-user-1'),
    BadRequestException,
  );
  await assert.rejects(
    ctx.service.storeCredential(
      'ZOHO',
      'MAILBOX_CLIENT',
      'secret',
      'staff-user-1',
      new Date(Date.now() - 1000),
    ),
    BadRequestException,
  );

  assert.equal(ctx.creates.length, 0);
  assert.equal(ctx.audits.length, 0);
});

test('does not persist a credential when creation fails', async () => {
  const createError = new Error('database create failure');
  const ctx = setup({ createError });

  await assert.rejects(
    ctx.service.storeCredential('ZOHO', 'MAILBOX_CLIENT', 'secret', 'staff-user-1'),
    (error: unknown) => error === createError,
  );

  assert.equal(ctx.audits.length, 0);
});

test('propagates audit failure so the transaction can roll back', async () => {
  const auditError = new Error('audit storage unavailable');
  const ctx = setup({ auditError });

  await assert.rejects(
    ctx.service.storeCredential('ZOHO', 'MAILBOX_CLIENT', 'secret', 'staff-user-1'),
    (error: unknown) => error === auditError,
  );

  assert.equal(ctx.creates.length, 1);
  assert.equal(ctx.audits.length, 1);
});

test('retrieves and decrypts only the active unexpired credential for the requested provider and purpose', async () => {
  const ctx = setup({ records: [activeRecord] });

  const result = await ctx.service.getCredential('ZOHO', 'MAILBOX_CLIENT');

  assert.equal(result, 'provider-secret');
  assert.deepEqual(ctx.lookups[0].where, {
    providerKey: 'ZOHO',
    credentialPurpose: 'MAILBOX_CLIENT',
    status: 'ACTIVE',
    revokedAt: null,
    OR: [
      { expiresAt: null },
      { expiresAt: { gt: ctx.lookups[0].where.OR[1].expiresAt.gt } },
    ],
  });
  assert.equal(ctx.lookups[0].take, 2);
  assert.equal(ctx.decryptCalls.length, 1);
  assert.deepEqual(ctx.decryptCalls[0].context, {
    providerKey: 'ZOHO',
    credentialPurpose: 'MAILBOX_CLIENT',
  });
  assert.equal(ctx.locks.length, 1);
  assert.deepEqual(ctx.locks[0].values, [
    'mail-provider-credential:ZOHO:MAILBOX_CLIENT',
  ]);
});

test('returns null when no active unexpired credential exists', async () => {
  const ctx = setup();

  assert.equal(
    await ctx.service.getCredential('ZOHO', 'MAILBOX_CLIENT'),
    null,
  );
  assert.equal(ctx.decryptCalls.length, 0);
});

test('fails closed if multiple active credentials exist', async () => {
  const ctx = setup({ records: [activeRecord, activeRecord] });

  await assert.rejects(
    ctx.service.getCredential('ZOHO', 'MAILBOX_CLIENT'),
    InternalServerErrorException,
  );
  assert.equal(ctx.decryptCalls.length, 0);
});

test('does not expose decryption failures', async () => {
  const ctx = setup({
    records: [activeRecord],
    decryptError: new Error('sensitive cryptographic detail'),
  });

  await assert.rejects(
    ctx.service.getCredential('ZOHO', 'MAILBOX_CLIENT'),
    (error: unknown) =>
      error instanceof Error &&
      !error.message.includes('sensitive cryptographic detail'),
  );
});

test('revokes credentials under a transaction lock and records safe audit metadata', async () => {
  const ctx = setup({ updateCount: 2 });

  const result = await ctx.service.revokeCredential(
    'ZOHO',
    'MAILBOX_CLIENT',
    'staff-user-1',
  );

  assert.deepEqual(result, { revokedCount: 2 });
  assert.equal(ctx.locks.length, 1);
  assert.deepEqual(ctx.locks[0].values, [
    'mail-provider-credential:ZOHO:MAILBOX_CLIENT',
  ]);
  assert.equal(ctx.updates.length, 1);
  assert.equal(ctx.updates[0].data.status, 'REVOKED');
  assert.ok(ctx.updates[0].data.revokedAt instanceof Date);
  assert.equal(ctx.audits[0].data.action, 'MAIL_PROVIDER_CREDENTIAL_REVOKED');
  assert.deepEqual(ctx.audits[0].data.metadata, {
    providerKey: 'ZOHO',
    credentialPurpose: 'MAILBOX_CLIENT',
    revokedCount: 2,
  });
});

test('propagates audit failure during revocation', async () => {
  const auditError = new Error('audit storage unavailable');
  const ctx = setup({ auditError });

  await assert.rejects(
    ctx.service.revokeCredential('ZOHO', 'MAILBOX_CLIENT', 'staff-user-1'),
    (error: unknown) => error === auditError,
  );

  assert.equal(ctx.updates.length, 1);
  assert.equal(ctx.audits.length, 1);
});
