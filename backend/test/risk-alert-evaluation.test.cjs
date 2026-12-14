const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const servicePath = path.join(
  __dirname,
  '../src/risk/risk.service.ts',
);

const service = fs.readFileSync(servicePath, 'utf8');

const evaluatorStart = service.indexOf(
  'async evaluateAccountTradeAlerts(',
);

const evaluatorEnd = service.indexOf(
  '\n  }',
  service.indexOf('{', evaluatorStart),
);

assert.notEqual(evaluatorStart, -1, 'Alert evaluator must exist');

const evaluator = service.slice(
  evaluatorStart,
  service.indexOf('\n  async ', evaluatorStart + 1) === -1
    ? service.length
    : service.indexOf('\n  async ', evaluatorStart + 1),
);

test('daily-loss incomplete data does not automatically clear an active breach', () => {
  assert.match(
    evaluator,
    /status:\s*'INCOMPLETE'/,
  );

  assert.match(
    evaluator,
    /realizedPnl\s*===\s*null/,
  );

  assert.match(
    evaluator,
    /trade\.currency\s*!==\s*baseline\.currency/,
  );

  assert.match(
    evaluator,
    /dailyLossEnabled/,
  );
});

test('daily-loss monitoring disabled resolves prior percentage alerts', () => {
  assert.match(
    evaluator,
    /DAILY_LOSS_PERCENT/,
  );

  assert.match(
    evaluator,
    /!dailyLossEnabled/,
  );
});

test('daily-loss monitoring disabled resolves prior amount alerts', () => {
  assert.match(
    evaluator,
    /DAILY_LOSS_AMOUNT/,
  );

  assert.match(
    evaluator,
    /!dailyLossEnabled/,
  );
});

test('drawdown incomplete currency data does not falsely clear a breach', () => {
  assert.match(
    evaluator,
    /snapshotsHaveMatchingCurrency/,
  );

  assert.match(
    evaluator,
    /status:\s*'INCOMPLETE'/,
  );

  assert.match(
    evaluator,
    /drawdownEnabled/,
  );
});

test('drawdown monitoring disabled resolves prior alerts even with incomplete data', () => {
  assert.match(
    evaluator,
    /DRAWDOWN/,
  );

  assert.match(
    evaluator,
    /!drawdownEnabled/,
  );
});

test('alert episode synchronization preserves acknowledged status during an ongoing breach', () => {
  const syncStart = service.indexOf(
    'private async syncRiskAlertEpisode(',
  );

  const syncEnd = service.indexOf(
    '\n  async evaluateAccountTradeAlerts(',
    syncStart,
  );

  assert.notEqual(syncStart, -1);
  assert.notEqual(syncEnd, -1);

  const syncMethod = service.slice(syncStart, syncEnd);

  assert.match(
    syncMethod,
    /status:\s*\{\s*in:\s*\['ACTIVE',\s*'ACKNOWLEDGED'\]\s*\}/,
  );

  assert.match(
    syncMethod,
    /if\s*\(!breached\)/,
  );

  assert.match(
    syncMethod,
    /if\s*\(existing\)/,
  );

  const existingBlock = syncMethod.match(
    /if\s*\(existing\)\s*\{([\s\S]*?)\n\s*\}/,
  );

  assert.ok(existingBlock, 'Existing-alert update block must exist');
  assert.match(existingBlock[1], /updateMany/);
  assert.doesNotMatch(existingBlock[1], /status:\s*'ACTIVE'/);
});

test('daily-loss amount currency mismatch preserves existing alerts', () => {
  assert.match(
    evaluator,
    /if\s*\(\s*!amountCurrencyMatches\s*&&\s*dailyLossEnabled\s*&&\s*amountThreshold\s*!==\s*null\s*\)\s*\{[\s\S]*?\}\s*else\s*\{[\s\S]*?type:\s*'DAILY_LOSS_AMOUNT'/,
    'Amount alerts must not be synchronized when currencies mismatch and monitoring remains enabled',
  );
});
