import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZohoMailProvider } from '../src/mail/mailbox/providers/zoho-mail.provider';

process.env.ZOHO_MAIL_API_BASE_URL = 'https://mail.zoho.com';
process.env.ZOHO_ACCOUNTS_BASE_URL = 'https://accounts.zoho.com';
process.env.ZOHO_MAIL_ORG_ID = 'org-test-123';
process.env.ZOHO_MAIL_DOMAIN = 'tradevanta.test';
process.env.ZOHO_CLIENT_ID = 'client-test';
process.env.ZOHO_CLIENT_SECRET = 'secret-test';
process.env.ZOHO_REFRESH_TOKEN = 'refresh-test';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

function setup(responses: Response[]) {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method || 'GET',
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    const response = responses.shift();
    if (!response) throw new Error('Unexpected outbound request in test.');
    return response;
  }) as typeof fetch;

  return {
    calls,
    provider: new ZohoMailProvider(),
    restore: () => { globalThis.fetch = originalFetch; },
  };
}

const token = () => json({ access_token: 'mock-access-token', expires_in: 3600 });
const mailbox = {
  zuid: 'zuid-456',
  accountId: 'account-789',
  primaryEmailAddress: 'staff@tradevanta.test',
  mailboxStatus: 'enabled',
};

test('creates, retrieves and resets a Zoho mailbox', async () => {
  const ctx = setup([
    token(),
    json({ status: { code: 200 }, data: mailbox }),
    json({ status: { code: 200 }, data: mailbox }),
    json({ status: { code: 200 } }),
  ]);

  try {
    const created = await ctx.provider.createMailbox({
      email: 'staff@tradevanta.test',
      firstName: 'Trade',
      lastName: 'Staff',
      displayName: 'Trade Staff',
      initialPassword: 'temporary-test-password',
    });

    assert.equal(created.externalId, 'zuid-456');
    assert.equal(created.accountId, 'account-789');
    assert.equal(created.isDemo, false);

    const found = await ctx.provider.getMailbox('zuid-456');
    assert.equal(found?.externalId, 'zuid-456');

    await ctx.provider.resetMailboxPassword('zuid-456', 'replacement-test-password');

    assert.equal(ctx.calls[0].url, 'https://accounts.zoho.com/oauth/v2/token');
    assert.equal(ctx.calls[1].url, 'https://mail.zoho.com/api/organization/org-test-123/accounts');

    const createBody = JSON.parse(ctx.calls[1].body || '{}');
    assert.equal(createBody.primaryEmailAddress, 'staff@tradevanta.test');
    assert.equal(createBody.oneTimePassword, true);
    assert.equal(createBody.role, 'member');

    assert.equal(ctx.calls[2].url, 'https://mail.zoho.com/api/organization/org-test-123/accounts/zuid-456');
    assert.equal(ctx.calls[3].url, 'https://mail.zoho.com/api/organization/org-test-123/accounts/zuid-456');
    assert.equal(ctx.calls[3].method, 'PUT');

    const resetBody = JSON.parse(ctx.calls[3].body || '{}');
    assert.equal(resetBody.zuid, 'zuid-456');
    assert.equal(resetBody.resetAuthToken, true);
  } finally {
    ctx.restore();
  }
});

test('suspends and activates using the Zoho accountId endpoint', async () => {
  const ctx = setup([
    token(),
    json({ status: { code: 200 }, data: mailbox }),
    json({ status: { code: 200 } }),
    json({ status: { code: 200 }, data: mailbox }),
    json({ status: { code: 200 } }),
  ]);

  try {
    await ctx.provider.suspendMailbox('zuid-456');
    await ctx.provider.activateMailbox('zuid-456');

    const writes = ctx.calls.filter((call) => call.method === 'PUT');
    assert.equal(writes.length, 2);
    assert.ok(writes.every((call) => call.url.endsWith('/accounts/account-789')));
    assert.equal(JSON.parse(writes[0].body || '{}').mode, 'disableUser');
    assert.equal(JSON.parse(writes[1].body || '{}').mode, 'enableUser');
  } finally {
    ctx.restore();
  }
});

test('rejects an email outside the configured Zoho domain', async () => {
  const ctx = setup([]);

  try {
    await assert.rejects(
      ctx.provider.createMailbox({
        email: 'staff@outside.test',
        firstName: 'Trade',
        lastName: 'Staff',
        displayName: 'Trade Staff',
        initialPassword: 'temporary-test-password',
      }),
      /does not match the configured Zoho domain/,
    );
    assert.equal(ctx.calls.length, 0);
  } finally {
    ctx.restore();
  }
});

test('handles OAuth and Zoho API failures without exposing credentials', async () => {
  const oauth = setup([json({ error: 'invalid_client' }, 401)]);

  try {
    await assert.rejects(
      oauth.provider.getMailbox('zuid-456'),
      /Zoho OAuth token refresh failed/,
    );
  } finally {
    oauth.restore();
  }

  const api = setup([
    token(),
    json({ status: { code: 400, description: 'bad request' } }, 400),
  ]);

  try {
    await assert.rejects(
      api.provider.getMailbox('zuid-456'),
      /Zoho Mail API operation failed/,
    );
  } finally {
    api.restore();
  }
});
