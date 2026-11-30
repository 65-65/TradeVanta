# Release 0.2 scope and acceptance gates

## Included in this foundation package
- PostgreSQL/Prisma schema for identity, roles, permissions, tokens, plans, entitlements, subscriptions, payments, ledger, Academy, Notebook, Journal and audit events.
- NestJS API with register, verify, login, me, password recovery, entitlement lookup, workspace persistence and guarded admin read endpoints.
- Local database orchestration and seed data.

## Acceptance gates before production use
1. Database migrations run cleanly on a fresh PostgreSQL instance and on a backup restore.
2. Registration normalizes email, hashes passwords, and does not activate an unverified account.
3. Verification and reset tokens are single-use, hashed at rest, expire, and do not disclose whether an email exists.
4. Admin endpoints deny requests without the exact permission; admin roles cannot be self-assigned.
5. Entitlement checks are server-side and fail closed when no active/trial subscription exists.
6. Payment activation is impossible until a provider event is signature-verified, checked server-side and idempotently posted to the ledger.
7. Private journal/notebook data is always scoped to the authenticated owner.
8. Security testing covers brute force, token replay, privilege escalation, IDOR, injection, CORS, secrets and audit integrity.

## Explicitly not complete yet
- Production email provider, refresh-token rotation, MFA, rate limiting and session revocation.
- Full admin CRUD and audit instrumentation for every sensitive mutation.
- Production payment adapters, verified callbacks, refunds and reconciliation.
- Broker API adapters, agreements, live account data and order execution.
- Production deployment, monitoring, backups, incident response and compliance sign-off.


> **Status note:** This document records the original Release 0.2 scope. Items subsequently reconstructed or advanced are tracked in `RELEASE_0.2.1_RECONSTRUCTION.md` and `RELEASE_0.2.2_SCOPE.md`. Do not treat this historical list as the current release status.
