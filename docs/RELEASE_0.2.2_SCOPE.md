# TradeVanta Release 0.2.2 — Commercial Core and Admin Foundations

## Release goals
Build on the preserved Release 0.1 interface and reconstructed 0.2.1 backend security foundation. This is an incremental release, not a new dashboard.

## Commercial policy
- Plans: Free Trial, Essential and Elite.
- USD is canonical billing currency. Admin display currency may be USD, KES, EUR or GBP using configured rates; display conversion never changes the USD contract price.
- Free Trial is seeded at zero with a 14-day illustrative trial. Essential and Elite prices are null until configured by an administrator.
- Existing KES seed prices are removed; seed reruns preserve admin-configured plan prices.

## Included backend foundations
- Admin subscriber search and ACTIVE/SUSPENDED lifecycle endpoint.
- Plan read/update endpoint with USD enforcement and audit event.
- Display currency/rates configuration endpoint.
- Payment and refund visibility endpoints.
- Subscriber refund request creation and admin review/processing/settlement workflow.
- Full approved refund places linked subscription in `REFUND_PROCESSING`, removing paid entitlements pending settlement.
- Settlement requires an explicit evidence reference/confirmation; cumulative completed refunds are checked against original payment value.
- Refund requests do not change access until full refund approval. Partial refunds do not automatically downgrade.
- Preserved HTML reference interface gains the intelligence, VantaMail and automation navigation areas without changing its design system.

## Refund state flow
`SUBMITTED -> UNDER_REVIEW -> APPROVED | REJECTED`; approved requests proceed through `PROCESSING -> COMPLETED | FAILED | CANCELLED`. A production provider adapter and signed webhook verification remain necessary. The current admin settlement endpoint is an evidence-gated manual/provider confirmation operation, not a real provider API integration.

## API additions
- `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`
- `POST /auth/mfa/setup`, `POST /auth/mfa/verify-setup`, `POST /auth/mfa/disable`, `POST /auth/mfa/challenge`
- `GET /admin/plans`, `PATCH /admin/plans/:code`
- `GET /admin/payments`, `GET /admin/refunds`
- `POST /admin/refunds/:id/review`, `/processing`, `/settle`
- `GET|PATCH /admin/settings/currency`
- `GET|POST /billing/refunds`, `GET /billing/payments`
- `PATCH /admin/subscribers/:id/status`

## Not implemented / not connected
Payment checkout and provider webhooks; live M-Pesa Daraja, IntaSend or Flutterwave adapters; automatic FX-rate feed; actual email delivery; broker APIs/trade execution; VantaNews ingestion; AI provider inference; VantaMail delivery; event automation worker; full course/role CRUD; VantaPerformance broker synchronization and verified calculations. UI areas for future capabilities are clearly previews, not connected services.
