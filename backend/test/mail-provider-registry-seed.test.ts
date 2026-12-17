import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAIL_PROVIDER_SEED_CATALOGUE,
  seedMailProviderRegistry,
  type MailProviderRegistrySeedClient,
} from '../prisma/mail-provider-registry.seed';

test('provider catalogue contains the four known providers, all non-selectable by default', () => {
  assert.deepEqual(MAIL_PROVIDER_SEED_CATALOGUE.map(p => p.providerKey), [
    'DEMO', 'ZOHO', 'GOOGLE_WORKSPACE', 'MICROSOFT_365',
  ]);
  assert.ok(MAIL_PROVIDER_SEED_CATALOGUE.every(p => p.isSelectable === false));
  assert.equal(MAIL_PROVIDER_SEED_CATALOGUE.find(p => p.providerKey === 'DEMO')?.isDemo, true);
  assert.equal(MAIL_PROVIDER_SEED_CATALOGUE.find(p => p.providerKey === 'ZOHO')?.integrationStatus, 'PROVISIONING_ONLY');
});

test('provider seed upserts each provider using its stable key', async () => {
  const calls: Array<{ where: { providerKey: string }; update: Record<string, unknown>; create: Record<string, unknown> }> = [];
  const client: MailProviderRegistrySeedClient = {
    mailProviderRegistry: {
      upsert: async args => {
        calls.push(args as typeof calls[number]);
        return {};
      },
    },
  };

  await seedMailProviderRegistry(client);

  assert.equal(calls.length, 4);
  assert.deepEqual(calls.map(c => c.where.providerKey), MAIL_PROVIDER_SEED_CATALOGUE.map(p => p.providerKey));
});

test('provider seed never overwrites lifecycle, capability or configuration state', async () => {
  const calls: Array<{ where: { providerKey: string }; update: Record<string, unknown>; create: Record<string, unknown> }> = [];
  const client: MailProviderRegistrySeedClient = {
    mailProviderRegistry: {
      upsert: async args => {
        calls.push(args as typeof calls[number]);
        return {};
      },
    },
  };

  await seedMailProviderRegistry(client);

  for (const call of calls) {
    assert.deepEqual(Object.keys(call.update).sort(), [
      'displayName', 'integrationStatus', 'isDemo', 'isSelectable',
    ]);
    for (const field of [
      'lifecycleStatus', 'capabilities', 'configurationMetadata', 'selectedAt',
      'authorizedAt', 'validatedAt', 'activatedAt', 'suspendedAt', 'lastErrorCode',
    ]) {
      assert.equal(Object.hasOwn(call.update, field), false, `${call.where.providerKey} update must not include ${field}`);
    }
  }
});
