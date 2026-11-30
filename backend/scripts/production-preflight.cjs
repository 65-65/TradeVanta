#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const envFile = path.join(root, '.env');
const env = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !m[1].startsWith('#')) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const migrationsDir = path.join(root, 'prisma', 'migrations');
const migrations = fs.existsSync(migrationsDir) ? fs.readdirSync(migrationsDir).filter(n => fs.statSync(path.join(migrationsDir,n)).isDirectory()).sort() : [];
const hasBaseline = migrations.some(n => /baseline|init|initial/i.test(n));
const checks = [
  ['DATABASE_URL configured', !!(process.env.DATABASE_URL || env.DATABASE_URL)],
  ['JWT_ACCESS_SECRET is non-placeholder and at least 32 chars', ((process.env.JWT_ACCESS_SECRET || env.JWT_ACCESS_SECRET || '').length >= 32 && !/replace|change_me|example/i.test(process.env.JWT_ACCESS_SECRET || env.JWT_ACCESS_SECRET || ''))],
  ['MFA_ENCRYPTION_KEY is 64 hex characters', /^[a-f0-9]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY || env.MFA_ENCRYPTION_KEY || '')],
  ['BROKER_CREDENTIALS_KEY is 64 hex characters', /^[a-f0-9]{64}$/i.test(process.env.BROKER_CREDENTIALS_KEY || env.BROKER_CREDENTIALS_KEY || '')],
  ['MAIL_UNSUBSCRIBE_SECRET configured (32+ chars)', (process.env.MAIL_UNSUBSCRIBE_SECRET || env.MAIL_UNSUBSCRIBE_SECRET || '').length >= 32],
  ['Initial/baseline Prisma migration present', hasBaseline],
  ['Prisma migration lock present', fs.existsSync(path.join(migrationsDir, 'migration_lock.toml'))],
  ['Production cookie security enabled', (process.env.COOKIE_SECURE || env.COOKIE_SECURE) === 'true'],
  ['Production environment selected', (process.env.NODE_ENV || env.NODE_ENV) === 'production'],
];
let failed = 0;
for (const [label, ok] of checks) { console.log(`${ok ? 'PASS' : 'BLOCK'}  ${label}`); if (!ok) failed++; }
console.log(`\n${checks.length-failed}/${checks.length} preflight checks passed.`);
console.log('This static preflight does not prove database connectivity, migration success, provider verification, security, or production readiness.');
process.exitCode = failed ? 1 : 0;
