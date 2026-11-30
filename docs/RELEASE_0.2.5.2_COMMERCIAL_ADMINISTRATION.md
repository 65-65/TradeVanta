# TradeVanta Release 0.2.5.2 — Commercial Administration

## Objective
Connect the existing Super Admin commercial screens to the Release 0.2.5.1 administration API without changing the approved TradeVanta layout, navigation, styling or visual hierarchy.

## Frontend integrations
- **Subscriber Management:** authenticated subscriber search; status and subscription overview; administrative email-verification override; suspend/reactivate actions with a required reason for status changes.
- **Subscriptions & Plans:** live plan listing; create plan; edit plan name, USD price, active state and trial days; list subscriptions; update subscription lifecycle status with an administrative reason.
- **Payments & Finance:** live payment transaction listing (read-only); refund queue; approve/reject with notes; start processing; record independently verified settlement evidence; mark processing failure; cancel; separately permission-gated restoration of access after failed/cancelled full refunds.
- Reuses the preview's existing API base and browser-tab access-token handling. Backend JWT and named permission guards remain authoritative.
- API errors are surfaced in the interface. The UI does not treat a failed request as a successful change.

## Backend change
- Added `POST /api/v1/admin/subscribers/:id/verify`, guarded by `admin.subscribers.manage`.
- The endpoint requires a non-empty manual review reason, records `emailVerifiedAt` if not already set and creates an audit event (`SUBSCRIBER_VERIFICATION_OVERRIDDEN`) with the supplied reason.
- Subscriber listing now returns `emailVerifiedAt` for display.
- This is an administrator override only; it does not send an email verification message or prove mailbox ownership.

## Existing API endpoints consumed
- `GET /admin/subscribers?q=...`
- `POST /admin/subscribers/:id/verify`
- `PATCH /admin/subscribers/:id/status`
- `GET /admin/plans`, `POST /admin/plans`, `PATCH /admin/plans/:code`
- `GET /admin/subscriptions`, `PATCH /admin/subscriptions/:id/status`
- `GET /admin/payments`
- `GET /admin/refunds`
- `POST /admin/refunds/:id/review`
- `POST /admin/refunds/:id/processing`
- `POST /admin/refunds/:id/settle`
- `POST /admin/refunds/:id/fail`
- `POST /admin/refunds/:id/cancel`
- `POST /admin/refunds/:id/restore-access`

## Boundaries / not represented as complete
- The preview includes the backend MFA challenge endpoint for privileged sign-in. It requests a one-time authenticator code after password authentication; MFA enforcement remains server-side.
- Entitlement assignment/editing is not supported by the current plan API and is not exposed as an active control.
- Payment records are read-only. No action in this UI can mark a payment paid or bypass provider verification and ledger posting.
- Subscription status updates do not create charges, renew billing periods or initiate provider transactions.
- Refund settlement is recorded only after the administrator supplies evidence and explicitly confirms independent verification. Actual provider-side refund execution remains outside this UI.
- Subscriber email verification override does not send an email and must be used only after the administrator's independent review.
- This HTML preview is still a single-file preview, not a deployed frontend application.

## Validation performed
- JavaScript extracted from the HTML preview passes `node --check` syntax validation.
- Release archive integrity checked with `unzip -t`.
- Source-level route/permission review performed for the added verification endpoint and consumed API routes.
- No successful NestJS build, Prisma generation, PostgreSQL migration/integration test, live authenticated API test, browser end-to-end test, or payment-provider sandbox test is claimed. Those require dependencies, configured secrets and a test database/provider environment.
