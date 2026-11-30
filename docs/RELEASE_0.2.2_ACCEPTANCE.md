# Release 0.2.2 Acceptance Checklist

## Source and interface
- [x] Original Release 0.1 reference HTML retained and incrementally updated.
- [x] Existing page structure, CSS system and main navigation retained.
- [x] Added navigation areas for VantaNews, VantaPredict/AI Coach, Intelligence QA, VantaPerformance, VantaMail and Automation Studio.
- [x] Sample/demo content labelled as non-live where adjusted.

## Security reconstruction
- [x] DB-backed refresh sessions, token hash storage, rotation and revocation.
- [x] Access JWT session validation.
- [x] TOTP MFA and encrypted secret storage.
- [x] Login lockout after five invalid passwords.
- [x] Password reset revokes active sessions.
- [ ] Automated unit/e2e tests and security review.

## Commercial core
- [x] Free Trial, Essential, Elite seed names.
- [x] USD canonical currency; Essential/Elite seed prices unset.
- [x] Plan admin endpoint and display-currency settings.
- [x] Subscriber status endpoint and audit event.
- [x] Refund request/review/processing/evidence settlement foundations.
- [ ] Payment-provider checkout/webhooks and refund adapters.
- [ ] Transaction-safe concurrency testing and failure/cancellation/restoration workflows.

## Build and deployment
- [ ] Install dependencies and run Prisma generation.
- [ ] Apply schema migration to PostgreSQL.
- [ ] Run typecheck/build and automated tests in configured Node environment.
- [ ] Configure real email, HTTPS, payment providers, backups and monitoring.

This package is a development release candidate, not production-certified.
