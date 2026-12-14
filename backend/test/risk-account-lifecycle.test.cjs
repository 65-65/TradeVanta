const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const service = fs.readFileSync(
  path.join(__dirname, '../src/risk/risk.service.ts'),
  'utf8',
);
const controller = fs.readFileSync(
  path.join(__dirname, '../src/risk/risk.controller.ts'),
  'utf8',
);
const dto = fs.readFileSync(
  path.join(__dirname, '../src/risk/dto/update-risk-account.dto.ts'),
  'utf8',
);

function method(source, name) {
  const start = source.indexOf(`  async ${name}(`);
  assert.notEqual(start, -1, `Method ${name} must exist`);
  const next = source.indexOf('\n  async ', start + 1);
  return source.slice(start, next === -1 ? source.length : next);
}

test('suspension locks the owner-scoped account row inside a transaction', () => {
  const body = method(service, 'suspendAccount');
  assert.match(body, /\$transaction\(async \(tx\)/);
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /rp\."userId" = \$\{userId\}/);
  assert.match(body, /lockedAccounts\.length !== 1/);
  assert.match(body, /profile: \{ is: \{ userId \} \}/);
});

test('suspension rejects repeated requests and accounts with open trades', () => {
  const body = method(service, 'suspendAccount');
  assert.match(body, /if \(!account\.isActive\)/);
  assert.match(body, /ConflictException/);
  assert.match(body, /riskTrade\.count/);
  assert.match(body, /status: 'OPEN'/);
  assert.match(body, /if \(openTradeCount > 0\)/);
  assert.match(body, /data: \{ isActive: false \}/);
});

test('unsuspension locks ownership and rejects repeated requests', () => {
  const body = method(service, 'unsuspendAccount');
  assert.match(body, /\$transaction\(async \(tx\)/);
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /rp\."userId" = \$\{userId\}/);
  assert.match(body, /if \(account\.isActive\)/);
  assert.match(body, /ConflictException/);
  assert.match(body, /data: \{ isActive: true \}/);
});

test('ordinary account updates cannot change lifecycle state', () => {
  assert.doesNotMatch(dto, /\bisActive\b/);
  const body = method(service, 'updateAccount');
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /profile: \{ is: \{ userId \} \}/);
  assert.doesNotMatch(body, /isActive\s*:/);
});

test('new trades recheck account activity after acquiring the row lock', () => {
  const body = method(service, 'createTrade');
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /if \(!lockedAccount\.isActive\)/);
  assert.match(body, /riskTrade\.create/);
  assert.ok(
    body.indexOf('if (!lockedAccount.isActive)') <
      body.indexOf('riskTrade.create'),
  );
});

test('trade updates are blocked for suspended accounts after locking', () => {
  const body = method(service, 'updateTrade');
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /if \(!lockedAccount\.isActive\)/);
  assert.match(body, /riskTrade\.updateMany/);
  assert.ok(
    body.indexOf('if (!lockedAccount.isActive)') <
      body.indexOf('riskTrade.updateMany'),
  );
});

test('closing an open trade remains possible without requiring an active account', () => {
  const body = method(service, 'closeTrade');
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /status: 'OPEN'/);
  assert.match(body, /status: 'CLOSED'/);
  assert.doesNotMatch(body, /isActive/);
});

test('daily baselines are blocked for suspended accounts after locking', () => {
  const body = method(service, 'createDailyBaseline');
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /if \(!account\.isActive\)/);
  assert.match(body, /riskDailyBaseline\.create/);
  assert.ok(
    body.indexOf('if (!account.isActive)') <
      body.indexOf('riskDailyBaseline.create'),
  );
});

test('snapshots are blocked for suspended accounts after locking', () => {
  const body = method(service, 'createAccountSnapshot');
  assert.match(body, /FOR UPDATE OF ra/);
  assert.match(body, /if \(!account\.isActive\)/);
  assert.match(body, /riskAccountSnapshot\.create/);
  assert.ok(
    body.indexOf('if (!account.isActive)') <
      body.indexOf('riskAccountSnapshot.create'),
  );
});

test('suspended account trades and snapshots remain readable to their owner', () => {
  const trades = method(service, 'listTrades');
  const snapshots = method(service, 'listAccountSnapshots');
  assert.match(trades, /await this\.getAccount\(userId, accountId\)/);
  assert.match(trades, /riskTrade\.findMany/);
  assert.match(snapshots, /profile: \{ is: \{ userId \} \}/);
  assert.match(snapshots, /riskAccountSnapshot\.findMany/);
  assert.doesNotMatch(trades, /isActive/);
  assert.doesNotMatch(snapshots, /isActive/);
});

test('lifecycle routes retain JWT, legal acceptance, and entitlement checks', () => {
  assert.match(
    controller,
    /@UseGuards\(JwtAuthGuard, LegalAcceptanceGuard\)/,
  );

  for (const [route, methodName] of [
    ['suspend', 'suspendAccount'],
    ['unsuspend', 'unsuspendAccount'],
  ]) {
    const body = method(controller, methodName);
    assert.ok(controller.includes(`@Post('accounts/:id/${route}')`));
    assert.match(body, /requireRiskEntitlement\(user\.sub\)/);
    assert.match(body, new RegExp(`riskService\\.${methodName}\\(user\\.sub, id\\)`));
  }
});
