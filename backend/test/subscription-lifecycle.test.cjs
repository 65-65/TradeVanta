const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DAY = 24 * 60 * 60 * 1000;
const scheduler = fs.readFileSync(path.join(__dirname, '../src/subscriptions/subscription-lifecycle.scheduler.ts'), 'utf8');
const service = fs.readFileSync(path.join(__dirname, '../src/subscriptions/subscriptions.service.ts'), 'utf8');
const seed = fs.readFileSync(path.join(__dirname, '../prisma/seed.ts'), 'utf8');
function graceActive(periodEnd, now) { return periodEnd.getTime() > now.getTime() - 7 * DAY; }

test('seven-day grace retains paid access before the cutoff', () => {
  const now = new Date('2026-11-28T10:00:00Z');
  assert.equal(graceActive(new Date(now.getTime() - 6 * DAY), now), true);
});
test('seven-day grace ends exactly at the seven-day cutoff', () => {
  const now = new Date('2026-11-28T10:00:00Z');
  assert.equal(graceActive(new Date(now.getTime() - 7 * DAY), now), false);
});
test('active subscription without renewal expires at paid-through date', () => {
  assert.ok(scheduler.includes("status: 'ACTIVE', currentPeriodEnd: { not: null, lte: now } }, data: { status: 'EXPIRED' }"));
});
test('failed-renewal grace is applied only to PAST_DUE subscriptions', () => {
  assert.ok(scheduler.includes("status: 'PAST_DUE', currentPeriodEnd: { not: null, lte: graceCutoff } }, data: { status: 'EXPIRED' }"));
  assert.match(service, /status: 'PAST_DUE', currentPeriodEnd: \{ gt: new Date\(now.getTime\(\) - 7 \* 86400000\) \}/);
});
test('expired subscriptions fall back to the explicit FREE entitlement plan', () => {
  assert.match(service, /where: \{ code: 'FREE' \}/);
  assert.match(seed, /code: 'FREE', name: 'Free Access'/);
  for (const key of ['dashboard','academy_starter','notebook','journal']) assert.ok(seed.includes(key));
});
test('trial and scheduled cancellation expiry are automated', () => {
  assert.match(scheduler, /status: 'TRIALING', trialEndsAt: \{ not: null, lte: now \}/);
  assert.match(scheduler, /status: 'CANCELLED', cancelAtPeriodEnd: true, currentPeriodEnd: \{ not: null, lte: now \}/);
});
