# Release 0.2.4 — Subscription and Payment Infrastructure

## Scope

Extend the 0.2.2 billing foundation with provider checkout adapters, authenticated callbacks, independent verification, idempotent financial posting, receipts, refund-state controls and FX snapshots. Preserve the existing TradeVanta preview and navigation.

## Payment lifecycle

1. Authenticated subscriber requests a quote for an active Essential or Elite plan.
2. Quote reads canonical USD plan price and administrator-configured display-currency rates (`display_currency.rates`). Rates are expressed as units of target currency per USD; USD must equal 1. No automatic FX feed is implied.
3. Checkout creates a pending payment linked to the selected plan and a unique TradeVanta merchant reference.
4. Provider creates checkout/STK request. Provider-side reference is stored separately from the merchant reference.
5. Webhook is authenticated using provider-specific controls, stored in `ProviderWebhookEvent`, and independently checked against the provider API.
6. Amount, currency and merchant reference are matched to the payment. Provider transaction IDs and ledger references are unique.
7. One serializable database transaction posts the payment ledger entry, marks the payment `LEDGER_POSTED`, issues a receipt number, and activates the linked plan subscription. Duplicate callbacks cannot post a second ledger entry.
8. Subscriber can retrieve payment status, transaction history and a posted receipt.

## Provider adapters

- **Flutterwave:** hosted Standard checkout, `verif-hash` webhook check, then server-side transaction verification by transaction ID. Match status, tx_ref, amount and currency.
- **IntaSend:** hosted checkout, challenge validation, then server-side invoice status lookup. Only `COMPLETE` can fulfil; compare `api_ref`, value and currency.
- **M-Pesa Daraja:** OAuth, STK Push and STK Push Query. Callback URL includes a configured callback token; the backend queries Daraja independently before posting. M-Pesa direct checkout is KES-only in this adapter.

Provider endpoints and payload handling are based on official documentation. Credentials must remain server-side. Only sandbox credentials are expected during integration testing.

## API routes added

- `GET /api/v1/billing/plans`
- `POST /api/v1/billing/quote`
- `POST /api/v1/billing/checkout`
- `GET /api/v1/billing/payments`
- `GET /api/v1/billing/payments/:id`
- `GET /api/v1/billing/receipts/:id`
- `GET /api/v1/billing/refunds`
- `POST /api/v1/billing/refunds`
- `POST /api/v1/billing/webhooks/flutterwave`
- `POST /api/v1/billing/webhooks/intasend`
- `POST /api/v1/billing/webhooks/mpesa`

Admin refund routes extended with failed, cancelled and explicit access-restoration actions. Access is not automatically restored after refund failure/cancellation. A restoration requires an authorized permission, reason, non-expired original subscription and audit event.

## Database changes

- Payment now stores selected plan, merchant reference, display amount/currency, FX snapshot, failure reason, expiry and receipt number.
- New `ProviderWebhookEvent` table stores unique provider event keys, payload, authentication result, processing state and error.
- Migration: `202611260001_payment_infrastructure`.

## Important known gaps — do not call this production-ready

- Package installation timed out in this environment; Prisma Client generation and NestJS build/typecheck could not be completed.
- No PostgreSQL instance, provider sandbox credentials or merchant accounts were supplied; no real test payment has been run.
- Daraja STK Push Query independently confirms the request result, but the callback's amount metadata is not independently returned by that query. Before production, add a second provider-side amount/receipt confirmation where available and complete sandbox evidence tests.
- Flutterwave/IntaSend/M-Pesa refund API adapters are not yet implemented. Current admin settlement is evidence-based and must not be represented as a provider-verified refund unless separately reconciled against the provider.
- Automatic recurring charges, saved payment mandates, dunning, invoice email delivery and a deployed background reconciliation worker are not yet implemented. The seven-day grace/expiry transition exists as an admin lifecycle sweep endpoint, but it is not scheduled automatically in this release. Payment expiry timestamps are stored, but a scheduled checkout-expiry worker is still required.
- The subscriber HTML preview is not yet wired to these checkout APIs; it remains a visual preview. The backend routes require authenticated integration.
- FX rates remain administrator-entered. The stored snapshot supports audit but no automatic FX feed or historical rate service is connected.
- The existing plan seeds intentionally leave Essential and Elite prices unset. Configure approved prices in admin before attempting a paid checkout.

## Required completion evidence

For each provider sandbox, record a test showing: checkout request; provider transaction reference; authenticated webhook; independent provider verification; matching amount/currency/reference; exactly one payment ledger entry; exactly one active subscription with correct plan entitlements; receipt retrieval; replayed webhook idempotency; failed/pending/reversed paths; and reconciliation result.

## Release 0.2.4.1 — integration validation and subscriber billing connection

### Subscriber billing interface

The preserved TradeVanta subscriber interface now replaces fabricated billing metrics and sample payment rows with an API-connected billing workspace. It supports account sign-in against `/auth/login`, live plan/subscription/payment retrieval, quote requests, checkout creation for Flutterwave, IntaSend and M-Pesa, payment verification refresh, and receipt retrieval. The access token is held in `sessionStorage` for the browser tab and is not written to persistent local storage. The browser preview must be served from an origin allowed by `APP_WEB_URL`; opening the HTML as a `file://` URL will not satisfy normal credentialed CORS requirements. The preview's sign-in bridge currently does not complete MFA challenges; accounts with MFA enabled must complete the full application sign-in flow before using billing.

### Payment status refresh

Added authenticated `POST /billing/payments/:id/verify`. The endpoint verifies a pending provider transaction server-to-server using the stored provider reference, then passes the result through the same ledger/subscription posting service as the webhook flow. A subscriber can only refresh their own payment. This does not replace webhook processing or scheduled reconciliation.

### Validation performed on 26 November 2026

- Updated subscriber preview JavaScript passed `node --check`.
- Backend TypeScript files were parsed by the globally available TypeScript compiler. No TS1xxx syntax diagnostics were reported. Full type checking did not pass because NestJS, Prisma Client and Node type dependencies are not installed.
- `npm install` timed out; an offline retry confirmed required packages are not cached (`ENOTCACHED`).
- Docker and `psql` are unavailable in the execution environment, so PostgreSQL startup, migration application, Prisma schema validation and database integration tests could not be run.
- No provider credentials or merchant sandbox accounts were supplied. No live/sandbox charge, callback, reversal or refund has been executed. Provider integration remains unverified against provider sandboxes.

### Migration deployment warning

The package currently contains the Release 0.2.4 payment extension migration and PostgreSQL migration lock file. The earlier Release 0.2.2 schema did not include a complete Prisma migration history. Before using `prisma migrate deploy` on a new database, create and review a baseline migration for the complete pre-0.2.4 schema, then apply the payment extension migration. For an existing database created from the prior schema by `prisma db push`, inspect and reconcile the live schema before baselining; do not blindly apply the extension migration or reset production data.

### Remaining acceptance blockers

1. Generate and review the full baseline migration for the pre-existing schema.
2. Install dependencies and pass `prisma validate`, Prisma Client generation, NestJS build and full type checking.
3. Apply migrations against a clean PostgreSQL database and an upgrade copy of the prior schema.
4. Complete provider sandbox tests for successful, pending, failed, duplicate, reversed and amount/currency/reference mismatch cases for each supported provider.
5. Test webhook retries, ledger idempotency, entitlement activation, subscription expiry/grace period, receipts and full/partial refund settlement.
6. Complete MFA-capable subscriber authentication in the preview/app and production email receipt delivery.

### Webhook state-transition idempotency correction
IntaSend emits repeated events for the same invoice as it moves through states (for example, `PENDING` to `COMPLETE`). The webhook event key now includes the resource identifier, event type and state. This prevents an earlier pending event from marking the later successful event as already processed. Repeated delivery of the same resource/type/state remains idempotent.
