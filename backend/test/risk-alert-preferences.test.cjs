const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dtoPath = path.join(
  __dirname,
  '../src/risk/dto/update-risk-alert-preferences.dto.ts',
);

const servicePath = path.join(
  __dirname,
  '../src/risk/risk.service.ts',
);

const dto = fs.readFileSync(dtoPath, 'utf8');
const service = fs.readFileSync(servicePath, 'utf8');

const preferences = [
  'dailyLossEnabled',
  'tradeRiskEnabled',
  'openRiskEnabled',
  'concurrentTradesEnabled',
  'drawdownEnabled',
  'missingStopLossEnabled',
];

test('all six alert preferences validate supplied values as booleans', () => {
  for (const preference of preferences) {
    const fieldPattern = new RegExp(
      `@ValidateIf\\(\\(_object, value\\) => value !== undefined\\)\\s+@IsBoolean\\(\\)\\s+${preference}\\?: boolean;`,
    );

    assert.match(
      dto,
      fieldPattern,
      `${preference} must accept omission but reject null and non-booleans`,
    );
  }
});

test('alert preference DTO does not use IsOptional', () => {
  assert.doesNotMatch(dto, /IsOptional/);
});

test('implemented alert preferences are connected to alert evaluation', () => {
  const implementedPreferences = [
    'dailyLossEnabled',
    'concurrentTradesEnabled',
    'drawdownEnabled',
    'missingStopLossEnabled',
  ];

  for (const preference of implementedPreferences) {
    assert.ok(
      service.includes(preference),
      `${preference} should be used by the Risk Guard service`,
    );
  }
});

test('trade-risk and open-risk preferences are declared but not yet implemented', () => {
  for (const preference of ['tradeRiskEnabled', 'openRiskEnabled']) {
    assert.ok(dto.includes(preference));
    assert.equal(
      service.includes(preference),
      false,
      `${preference} should not be represented as implemented`,
    );
  }
});
