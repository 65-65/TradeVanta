# TradeVanta Release 0.3.0 — Production Readiness & Acceptance Testing

## Release intent
Freeze feature development and validate the existing platform. This release preserves the Release 0.2.9 subscriber interface and does not introduce a redesign or claim production certification.

## Audit result at package intake

| Area | Current evidence | Status |
|---|---|---|
| Source package integrity | Release 0.2.9 ZIP extracted successfully | PASS |
| Existing contract/policy tests | 26 Node tests passed | PASS (limited scope) |
| Dependency installation | `npm install --no-audit --no-fund` timed out in this environment | BLOCKED |
| Backend build / TypeScript | Not run; dependencies unavailable | NOT TESTED |
| Prisma schema validation/client generation | Not run; dependencies unavailable | NOT TESTED |
| Database migration chain | Four incremental migrations present; no initial/baseline migration found | BLOCKED |
| PostgreSQL integration / rollback | Docker unavailable; no database endpoint supplied | BLOCKED |
| Payment/refund E2E | No provider sandbox credentials or callback evidence supplied | NOT TESTED |
| MFA/RBAC/data isolation | Static contract tests only; adversarial integration tests outstanding | NOT TESTED |
| Broker integration | Broker adapter/sandbox evidence absent; existing capability is not proof of a live connection | NOT TESTED |
| VantaMail/Automation | Policy tests pass; provider delivery and worker load tests outstanding | NOT TESTED |
| Browser acceptance | No browser E2E suite in package | NOT TESTED |
| Security/performance/recovery | No penetration, load, backup-restore or disaster-recovery evidence | NOT TESTED |

## Critical database finding
The Prisma migration directory currently contains incremental migrations for payment infrastructure, VantaMail/Automation, Vanta Intelligence and Brokers/Performance, but no initial migration creating the foundational tables/enums referenced by those changes. A fresh-database deployment is therefore blocked until a reviewed baseline migration is created and tested. Do not run these migrations against production as-is.

The two 20261128090000 migration directories also share the same timestamp prefix. Prisma uses the full directory name for migration identity, but deployment ordering should be normalized before release to make intended sequencing explicit and repeatable.

## Acceptance gates (must all pass before production approval)

### 1. Dependencies and reproducible builds
- Pin and commit a package lockfile; install with `npm ci` in a clean environment.
- Run `npm run typecheck`, `npm run build`, `npm run prisma:generate`, and `npm run test:all`.
- Record Node/npm versions, dependency audit results, build artifacts and test reports.
- Build the frontend from its actual source repository; the current deliverable contains an HTML preview, not a reproducible frontend application build.

### 2. Database migrations and rollback
- Create a complete baseline migration from the reviewed Prisma schema and validate it against an empty PostgreSQL database.
- Validate the entire migration chain against a copy of the latest supported prior schema.
- Test backup-before-migration, forward migration, application compatibility, rollback/restore procedure and data integrity.
- Confirm foreign keys, unique constraints, indexes, enum values and nullable/default semantics.
- Never treat a down-migration as safe unless explicitly authored and tested; prefer tested point-in-time restore for destructive changes.

### 3. Payments, refunds and subscription lifecycle
- Exercise Flutterwave, IntaSend and M-Pesa sandbox flows: success, pending, timeout, duplicate callback, invalid signature/token, amount/currency mismatch, reversal and late callback.
- Prove provider-side verification independently of callback payload claims.
- Prove idempotent ledger posting and that activation occurs only after verified settlement.
- Test full/partial refund approvals, processing, settlement evidence, duplicate/excess refund rejection, failed refund and access restoration policy.
- Test trial expiry, paid-through expiry, failed renewal, seven-day grace boundary, cancellation and Free Access fallback.

### 4. Identity, permissions and isolation
- Test every role/permission matrix, privilege escalation attempts, MFA setup/verification/disable/recovery and session revocation.
- Use two or more tenants/users to test horizontal access control across every subscriber endpoint and object identifier.
- Verify secrets, tokens, passwords and broker credentials never appear in logs, API responses or client assets.

### 5. Broker data and risk accuracy
- Test only broker-authorized sandbox/read-only credentials initially.
- Reconcile imported orders, positions, transactions and closed trades against provider statements.
- Test duplicate sync, partial sync, stale data, timezone, precision, fees, swap, currency conversion and reconnect behavior.
- Label manual versus broker-sourced records; do not represent chart embedding as broker execution.

### 6. VantaMail and Automation
- Verify sender DNS, provider delivery, bounce, complaint, suppression, unsubscribe, opt-in and retry behavior.
- Load-test campaign batching and worker concurrency; verify no duplicate sends after restarts.
- Test automation idempotency, retry backoff, dead-letter recovery, pause/resume, schedule drift and worker crash recovery.

### 7. Security, performance and recovery
- Complete dependency vulnerability review, static analysis, secrets scan, authenticated API security testing and independent penetration testing.
- Enforce TLS, secure cookies, least-privilege database credentials, key rotation, rate limits and security headers.
- Load-test critical subscriber, billing, webhook and worker paths with defined latency/error budgets.
- Demonstrate encrypted backups, restore to a clean environment, recovery-point and recovery-time objectives, and incident escalation.

### 8. Deployment and operations
- Use separate development/staging/production secrets and databases.
- Define health/readiness checks, structured logs, metrics, alert thresholds and on-call ownership.
- Publish deployment, rollback/restore, incident response and provider outage runbooks.
- Complete legal/compliance review for applicable Kenyan data protection, payments, financial promotions and trading-risk disclosures before launch.

## Preflight helper
`backend/scripts/production-preflight.cjs` checks for basic environment configuration and the presence of a baseline migration. It intentionally fails while critical prerequisites are missing. It is a static configuration check, not a security scanner or production certification. Run with `npm run production:preflight` after creating `backend/.env`.

## Release decision
**NOT APPROVED FOR PRODUCTION.** Current evidence supports only a source-package and limited contract-test pass. Production approval requires documented evidence for every gate above, signed off by the technical owner and relevant payment/broker/compliance stakeholders.
