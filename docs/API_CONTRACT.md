# TradeVanta API Contract — Release 0.2.2

Base URL: `http://localhost:4000/api/v1`. Authenticated requests use `Authorization: Bearer <accessToken>`. Refresh tokens are HttpOnly cookies, not JSON values.

## Auth
- `POST /auth/register`, `/auth/verify-email`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`
- `POST /auth/refresh`, `/auth/logout`, `/auth/logout-all`
- `POST /auth/mfa/challenge` with `{ "challengeToken": "...", "code": "123456" }`
- Authenticated `POST /auth/mfa/setup`, `/auth/mfa/verify-setup`, `/auth/mfa/disable`
- `GET /auth/me`

## Commercial and admin
- `GET /admin/plans`; `PATCH /admin/plans/:code` body may include `priceMinor`, `isActive`, `trialDays`, `name`; canonical currency remains USD. Amounts are integer minor units (USD cents).
- `GET|PATCH /admin/settings/currency`; rates object must include positive USD/KES/EUR/GBP values and USD=1.
- `GET /admin/payments`; `GET /admin/refunds`.
- `POST /admin/refunds/:id/review` body `{ "decision":"APPROVED|REJECTED", "note":"..." }`.
- `POST /admin/refunds/:id/processing` body `{ "providerReference":"..." }`.
- `POST /admin/refunds/:id/settle` body `{ "confirmed":true, "evidenceReference":"...", "method":"PROVIDER|MANUAL", "note":"..." }`. This is evidence-gated confirmation only, not a provider call.
- `PATCH /admin/subscribers/:id/status` body `{ "status":"ACTIVE|SUSPENDED", "reason":"..." }`.
- Subscriber billing: `GET /billing/payments`, `GET /billing/refunds`, `POST /billing/refunds`.

## Existing routes
`GET /subscriptions/me`, `/subscriptions/entitlements`, `/workspace/notebook`, `/workspace/journal`, `/workspace/academy/courses`, `/admin/overview`, `/admin/subscribers`, `/admin/audit-logs`.
