import test from 'node:test';
import assert from 'node:assert/strict';
import { MailProviderRegistryService } from '../src/mail/mailbox/mail-provider-registry.service';

const expectedSelect = {
  id: true,
  providerKey: true,
  displayName: true,
  integrationStatus: true,
  lifecycleStatus: true,
  isDemo: true,
  isSelectable: true,
  capabilities: true,
  selectedAt: true,
  authorizedAt: true,
  validatedAt: true,
  activatedAt: true,
  suspendedAt: true,
  lastErrorCode: true,
  createdAt: true,
  updatedAt: true,
};

test('lists providers in ascending provider-key order', async () => {
  let receivedArgs: any;
  const rows = [{ providerKey: 'DEMO' }, { providerKey: 'ZOHO' }];
  const prisma = {
    mailProviderRegistry: {
      findMany: async (args: any) => {
        receivedArgs = args;
        return rows;
      },
    },
  };

  const service = new MailProviderRegistryService(prisma as any);
  const result = await service.listProviders();

  assert.deepEqual(result, rows);
  assert.deepEqual(receivedArgs.orderBy, { providerKey: 'asc' });
});

test('selects only the approved registry fields and excludes configuration metadata', async () => {
  let receivedArgs: any;
  const prisma = {
    mailProviderRegistry: {
      findMany: async (args: any) => {
        receivedArgs = args;
        return [];
      },
    },
  };

  const service = new MailProviderRegistryService(prisma as any);
  await service.listProviders();

  assert.deepEqual(receivedArgs.select, expectedSelect);
  assert.equal(Object.hasOwn(receivedArgs.select, 'configurationMetadata'), false);
  assert.equal(Object.hasOwn(receivedArgs.select, 'credentials'), false);
  assert.equal(Object.hasOwn(receivedArgs.select, 'accessToken'), false);
  assert.equal(Object.hasOwn(receivedArgs.select, 'refreshToken'), false);
});

test('exposes no provider mutation methods', () => {
  const methods = Object.getOwnPropertyNames(MailProviderRegistryService.prototype)
    .filter(name => name !== 'constructor');

  assert.deepEqual(methods, ['listProviders']);
});
