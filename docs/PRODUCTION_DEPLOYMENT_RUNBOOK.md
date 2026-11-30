# TradeVanta Production Deployment Runbook (Acceptance Draft)

This is a controlled checklist, not authorization to deploy. Do not execute against production until Release 0.3.0 acceptance gates are signed off.

## Before deployment
1. Confirm approved release tag and SHA-256 hashes for source, frontend assets and database migration bundle.
2. Confirm clean `npm ci`, typecheck, backend build, Prisma generation and full test results from CI.
3. Confirm staging acceptance and documented business-owner approval.
4. Confirm secrets are injected by a secrets manager; never store production `.env` in source control.
5. Confirm database backup and point-in-time recovery are healthy; record restore test date.
6. Confirm payment/broker providers are in the intended mode and callback URLs use HTTPS.

## Deployment sequence
1. Announce maintenance window and freeze writes if migration requires it.
2. Take and verify a pre-deployment database backup.
3. Deploy the reviewed migration bundle to staging, then production under change approval.
4. Deploy API and worker versions compatible with the migrated schema.
5. Deploy frontend assets.
6. Run health/readiness checks and controlled smoke tests for auth, entitlements, billing status, broker read-only data, mail suppression and automation queue health.
7. Monitor error rates, webhook backlog, worker failures, payment reconciliation and database saturation.

## Abort / recovery
- Stop rollout on failed health checks, data-integrity errors, duplicate financial ledger entries, unexplained entitlement changes, elevated 5xx rates or provider callback failures.
- Disable affected integrations/worker consumers using approved operational controls.
- Restore from the verified backup or point-in-time recovery according to the tested recovery plan. Do not improvise destructive down-migrations.
- Reconcile payment and broker records after recovery before reopening writes.
- Record timeline, impact, decisions and follow-up actions in the incident log.

## Required operational owners
Assign named owners for incident commander, backend/API, database, security, payments, broker integrations, communications and compliance before launch.
