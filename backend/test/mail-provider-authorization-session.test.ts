import assert from 'node:assert/strict';
import { createHash } from 'crypto';
import test from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { MailProviderAuthorizationSessionService } from '../src/mail/mailbox/mail-provider-authorization-session.service';

function fixture(options: { auditFails?: boolean; auditFailsOnAction?: string; corruptReturnedStateHash?: string } = {}) {
  const records = new Map<string, any>();
  const audits: any[] = [];
  let nextId = 0;
  let consumeCount = 0;

  const tx = {
    mailProviderAuthorizationSession: {
      async create(args: any) {
        const record = {
          id: `session-${++nextId}`,
          providerKey: args.data.providerKey,
          stateHash: args.data.stateHash,
          status: args.data.status,
          createdBy: args.data.createdBy,
          expiresAt: args.data.expiresAt,
          pkceChallenge: args.data.pkceChallenge,
          pkceMethod: args.data.pkceMethod,
          requestedScopes: args.data.requestedScopes,
          consumedAt: null,
          revokedAt: null,
        };
        records.set(record.id, record);
        return {
          id: record.id,
          providerKey: record.providerKey,
          status: record.status,
          expiresAt: record.expiresAt,
        };
      },
      async findUnique(args: any) {
        const record = [...records.values()].find(
          (record) => record.stateHash === args.where.stateHash,
        );
        return record
          ? {
              ...record,
              stateHash: options.corruptReturnedStateHash ?? record.stateHash,
            }
          : null;
      },
      async updateMany(args: any) {
        const record = records.get(args.where.id);
        const now = new Date();
        if (
          !record ||
          record.providerKey !== args.where.providerKey ||
          record.createdBy !== args.where.createdBy ||
          record.status !== args.where.status ||
          record.consumedAt !== args.where.consumedAt ||
          record.revokedAt !== args.where.revokedAt ||
          record.expiresAt <= now ||
          (args.where.expiresAt?.gt && record.expiresAt <= args.where.expiresAt.gt)
        ) return { count: 0 };

        if (args.data.status === 'CONSUMED') {
          consumeCount += 1;
          if (consumeCount > 1) return { count: 0 };
        }

        Object.assign(record, args.data);
        return { count: 1 };
      },
    },
    auditLog: {
      async create(args: any) {
        if (
          options.auditFails ||
          options.auditFailsOnAction === args.data.action
        ) {
          throw new Error('audit storage unavailable');
        }
        audits.push(args.data);
        return args.data;
      },
    },
  };

  const prisma: any = {
    mailProviderAuthorizationSession: tx.mailProviderAuthorizationSession,
    async $transaction(callback: any) {
      const recordSnapshot = new Map(
        [...records.entries()].map(([id, record]) => [id, { ...record }]),
      );
      const auditLength = audits.length;
      const consumeCountSnapshot = consumeCount;

      try {
        return await callback(tx);
      } catch (error) {
        records.clear();
        for (const [id, record] of recordSnapshot) {
          records.set(id, record);
        }
        audits.length = auditLength;
        consumeCount = consumeCountSnapshot;
        throw error;
      }
    },
  };

  return {
    service: new MailProviderAuthorizationSessionService(prisma),
    records,
    audits,
  };
}

const actor = 'staff-123';
const provider = 'ZOHO';
const pkce = 'A'.repeat(43);

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

test('creates a high-entropy state and persists only its SHA-256 hash', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);

  assert.match(created.state, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(created.status, 'PENDING');
  assert.equal(created.pkceEnabled, false);
  assert.equal(created.requestedScopes.length, 0);

  const record = [...ctx.records.values()][0];
  assert.equal(record.stateHash, hash(created.state));
  assert.notEqual(record.stateHash, created.state);
  assert.equal(JSON.stringify(record).includes(created.state), false);
  assert.equal(ctx.audits.length, 1);
  assert.equal(JSON.stringify(ctx.audits).includes(created.state), false);
});

test('uses a ten-minute default expiry and returns safe metadata', async () => {
  const ctx = fixture();
  const before = Date.now();
  const created = await ctx.service.createSession(provider, actor);
  const after = Date.now();

  assert.ok(created.expiresAt.getTime() >= before + 600_000);
  assert.ok(created.expiresAt.getTime() <= after + 600_000);
  assert.equal('stateHash' in created, false);
});

test('supports S256 PKCE and approved scope metadata', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor, {
    pkceChallenge: pkce,
    pkceMethod: 'S256',
    requestedScopes: ['mail.read', 'mail.send'],
  });

  const record = [...ctx.records.values()][0];
  assert.equal(created.pkceEnabled, true);
  assert.equal(record.pkceChallenge, pkce);
  assert.equal(record.pkceMethod, 'S256');
  assert.deepEqual(record.requestedScopes, ['mail.read', 'mail.send']);
  assert.equal(JSON.stringify(ctx.audits).includes(pkce), false);
});

test('rejects invalid lifetime, PKCE combinations and scopes', async () => {
  const ctx = fixture();

  for (const ttlSeconds of [0, 59, 901, 1.5, NaN]) {
    await assert.rejects(
      ctx.service.createSession(provider, actor, { ttlSeconds }),
      BadRequestException,
    );
  }

  await assert.rejects(
    ctx.service.createSession(provider, actor, {
      pkceMethod: 'S256',
    }),
    BadRequestException,
  );
  await assert.rejects(
    ctx.service.createSession(provider, actor, {
      pkceChallenge: pkce,
    }),
    BadRequestException,
  );
  await assert.rejects(
    ctx.service.createSession(provider, actor, {
      pkceChallenge: pkce,
      pkceMethod: 'plain' as any,
    }),
    BadRequestException,
  );
  await assert.rejects(
    ctx.service.createSession(provider, actor, {
      requestedScopes: ['mail.read', 'mail.read'],
    }),
    BadRequestException,
  );
  await assert.rejects(
    ctx.service.createSession(provider, actor, {
      requestedScopes: ['invalid scope'],
    }),
    BadRequestException,
  );
});

test('consumes a session once and records a safe audit event', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);
  const result = await ctx.service.consumeSession(created.state, provider, actor);

  assert.equal(result.id, created.id);
  assert.equal(result.providerKey, provider);
  assert.ok(result.consumedAt instanceof Date);
  assert.equal(ctx.records.get(created.id).status, 'CONSUMED');
  assert.equal(ctx.audits.length, 2);
  assert.equal(JSON.stringify(ctx.audits).includes(created.state), false);

  await assert.rejects(
    ctx.service.consumeSession(created.state, provider, actor),
    BadRequestException,
  );
});

test('rejects malformed, unknown and tampered state values', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);

  for (const state of ['short', `${created.state.slice(0, -1)}A`, 'x'.repeat(43)]) {
    await assert.rejects(
      ctx.service.consumeSession(state, provider, actor),
      BadRequestException,
    );
  }
});

test('rejects a malformed stored state hash without consuming the session', async () => {
  const ctx = fixture({ corruptReturnedStateHash: 'not-a-valid-sha256-hash' });
  const created = await ctx.service.createSession(provider, actor);

  await assert.rejects(
    ctx.service.consumeSession(created.state, provider, actor),
    BadRequestException,
  );

  assert.equal(ctx.records.get(created.id).status, 'PENDING');
  assert.equal(ctx.records.get(created.id).consumedAt, null);
});

test('prevents consumption by another provider or actor', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);

  await assert.rejects(
    ctx.service.consumeSession(created.state, 'GOOGLE_WORKSPACE', actor),
    BadRequestException,
  );
  await assert.rejects(
    ctx.service.consumeSession(created.state, provider, 'another-staff'),
    BadRequestException,
  );
  assert.equal(ctx.records.get(created.id).status, 'PENDING');
});

test('rejects expired sessions', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);
  ctx.records.get(created.id).expiresAt = new Date(Date.now() - 1000);

  await assert.rejects(
    ctx.service.consumeSession(created.state, provider, actor),
    BadRequestException,
  );
});

test('only one concurrent consumer can consume the same session', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);

  const results = await Promise.allSettled([
    ctx.service.consumeSession(created.state, provider, actor),
    ctx.service.consumeSession(created.state, provider, actor),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
});

test('revokes a pending session and prevents later consumption', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);

  assert.deepEqual(
    await ctx.service.revokeSession(created.id, provider, actor),
    { revoked: true },
  );
  assert.equal(ctx.records.get(created.id).status, 'REVOKED');

  await assert.rejects(
    ctx.service.consumeSession(created.state, provider, actor),
    BadRequestException,
  );
  assert.deepEqual(
    await ctx.service.revokeSession(created.id, provider, actor),
    { revoked: false },
  );
});

test('does not revoke another actor or provider session', async () => {
  const ctx = fixture();
  const created = await ctx.service.createSession(provider, actor);

  assert.deepEqual(
    await ctx.service.revokeSession(created.id, provider, 'another-staff'),
    { revoked: false },
  );
  assert.deepEqual(
    await ctx.service.revokeSession(created.id, 'GOOGLE_WORKSPACE', actor),
    { revoked: false },
  );
  assert.equal(ctx.records.get(created.id).status, 'PENDING');
});

test('propagates audit failure during session creation', async () => {
  const ctx = fixture({ auditFails: true });

  await assert.rejects(
    ctx.service.createSession(provider, actor),
    /audit storage unavailable/,
  );
});

test('rolls back consumption when its audit event cannot be written', async () => {
  const ctx = fixture({
    auditFailsOnAction: 'MAIL_PROVIDER_AUTHORIZATION_SESSION_CONSUMED',
  });
  const created = await ctx.service.createSession(provider, actor);
  const record = ctx.records.get(created.id);

  await assert.rejects(
    ctx.service.consumeSession(created.state, provider, actor),
    /audit storage unavailable/,
  );

  const restoredRecord = ctx.records.get(created.id);
  assert.equal(restoredRecord.status, 'PENDING');
  assert.equal(restoredRecord.consumedAt, null);
  assert.equal(ctx.audits.length, 1);
});

test('rolls back revocation when its audit event cannot be written', async () => {
  const ctx = fixture({
    auditFailsOnAction: 'MAIL_PROVIDER_AUTHORIZATION_SESSION_REVOKED',
  });
  const created = await ctx.service.createSession(provider, actor);

  await assert.rejects(
    ctx.service.revokeSession(created.id, provider, actor),
    /audit storage unavailable/,
  );

  const restoredRecord = ctx.records.get(created.id);
  assert.equal(restoredRecord.status, 'PENDING');
  assert.equal(restoredRecord.revokedAt, null);
  assert.equal(ctx.audits.length, 1);
});
