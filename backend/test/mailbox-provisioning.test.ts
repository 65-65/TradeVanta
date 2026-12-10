import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MailboxProvisioningService } from '../src/mail/mailbox/mailbox-provisioning.service';
import { MailboxProvider, MailboxResult } from '../src/mail/mailbox/mailbox-provider.interface';
import { PrismaService } from '../src/common/prisma.service';

const result: MailboxResult = {
  provider: 'DEMO',
  externalId: 'demo-123',
  email: 'staff@tradevanta.test',
  status: 'DEMO',
  isDemo: true,
};

function setup(options: { failCreate?: boolean; failProvider?: boolean } = {}) {
  const calls: Array<{ operation: string; value?: any }> = [];
  const records = new Map<string, any>();

  const provider: MailboxProvider = {
    key: 'DEMO',
    async createMailbox(input) {
      calls.push({ operation: 'provider.create', value: input });
      if (options.failProvider) throw new Error('provider failure');
      return { ...result };
    },
    async getMailbox(externalId) {
      calls.push({ operation: 'provider.get', value: externalId });
      return { ...result, externalId };
    },
    async resetMailboxPassword(externalId) {
      calls.push({ operation: 'provider.reset', value: externalId });
    },
    async suspendMailbox(externalId) {
      calls.push({ operation: 'provider.suspend', value: externalId });
    },
    async activateMailbox(externalId) {
      calls.push({ operation: 'provider.activate', value: externalId });
    },
  };

  const prisma = {
    staffMailbox: {
      async create({ data }: any) {
        calls.push({ operation: 'db.create', value: data });
        if (options.failCreate) throw new Error('database failure');
        records.set(data.externalId, { ...data });
        return data;
      },
      async updateMany({ where, data }: any) {
        calls.push({ operation: 'db.updateMany', value: { where, data } });
        for (const [key, record] of records) {
          if (
            (!where.provider || record.provider === where.provider) &&
            (!where.externalId || record.externalId === where.externalId)
          ) {
            records.set(key, { ...record, ...data });
          }
        }
        return { count: 1 };
      },
    },
  } as unknown as PrismaService;

  return {
    service: new MailboxProvisioningService(provider, prisma),
    calls,
    records,
  };
}

const input = {
  email: 'staff@tradevanta.test',
  firstName: 'Trade',
  lastName: 'Staff',
  displayName: 'Trade Staff',
  initialPassword: 'temporary-test-password',
};

test('creates mailbox and persists metadata without storing its password', async () => {
  const ctx = setup();

  const created = await ctx.service.createMailbox('staff-user-1', input);

  assert.equal(created.externalId, 'demo-123');
  const stored = ctx.records.get('demo-123');
  assert.equal(stored.userId, 'staff-user-1');
  assert.equal(stored.email, 'staff@tradevanta.test');
  assert.equal(stored.domain, 'tradevanta.test');
  assert.equal(stored.provider, 'DEMO');
  assert.equal(stored.isDemo, true);
  assert.equal(stored.status, 'DEMO');
  assert.equal('initialPassword' in stored, false);
  assert.equal(JSON.stringify(stored).includes(input.initialPassword), false);
});

test('syncs provider status when retrieving a mailbox', async () => {
  const ctx = setup();
  await ctx.service.createMailbox('staff-user-1', input);

  await ctx.service.suspendMailbox('demo-123');
  assert.equal(ctx.records.get('demo-123').status, 'SUSPENDED');

  await ctx.service.activateMailbox('demo-123');
  assert.equal(ctx.records.get('demo-123').status, 'DEMO');

  await ctx.service.getMailbox('demo-123');
  assert.ok(ctx.calls.some((call) => call.operation === 'db.updateMany'));
});

test('suspends provider mailbox if database persistence fails', async () => {
  const ctx = setup({ failCreate: true });

  await assert.rejects(
    ctx.service.createMailbox('staff-user-1', input),
    /could not be linked to the staff account/,
  );

  assert.ok(ctx.calls.some((call) => call.operation === 'provider.suspend'));
});

test('does not write to database when provider creation fails', async () => {
  const ctx = setup({ failProvider: true });

  await assert.rejects(
    ctx.service.createMailbox('staff-user-1', input),
    /provisioning is currently unavailable/,
  );

  assert.equal(ctx.calls.some((call) => call.operation === 'db.create'), false);
});

test('delegates password reset without persisting the new password', async () => {
  const ctx = setup();
  await ctx.service.createMailbox('staff-user-1', input);

  await ctx.service.resetMailboxPassword('demo-123', 'replacement-test-password');

  const stored = ctx.records.get('demo-123');
  assert.equal('replacement-test-password' in stored, false);
  assert.ok(ctx.calls.some((call) => call.operation === 'provider.reset'));
});
