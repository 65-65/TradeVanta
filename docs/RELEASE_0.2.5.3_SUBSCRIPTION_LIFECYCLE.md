# TradeVanta Release 0.2.5.3 — Subscription Lifecycle Notifications & Graceful Access

## Scope
- Add authenticated `GET /subscriptions/lifecycle` to report the latest subscription state, any required notice, and current effective entitlements.
- Distinguish expired Free Trial, expired paid subscription, and failed renewal / past-due payment.
- Add a dismissible in-platform notice inspired by the supplied reference: centered modal, close X at upper-right, primary route to Billing & Payments, and a continue-with-free-access action.
- Dismissal is persisted in browser local storage per subscription, notice type and expiry date. It does not alter the subscription, payment, or server-side entitlements.
- Keep existing seven-day past-due grace period. During grace, paid access remains available; after grace, entitlement resolution returns no paid plan and the user can continue with features available without a paid subscription.
- Lifecycle sweep now expires trials at trialEndsAt, marks elapsed active periods past due, expires scheduled cancellations after their paid-through date, and expires past-due subscriptions after the seven-day grace period.
- Scheduled cancellation retains paid entitlements until the paid-through date.

## User experience
- Trial expired: explain the trial has ended; offer View subscription plans; closing / continuing dismisses the reminder and leaves free-access features available.
- Paid subscription expired: explain non-renewal/expiry; offer renewal via plans; user can dismiss and continue with available free features.
- Renewal payment past due: explain payment needs attention; offer Review payment. During grace, the modal clearly states that paid access remains available until the grace deadline. After the grace deadline, access falls back to available free features.
- A dismissal is not a cancellation, payment action, or access grant. The backend entitlement resolver remains authoritative.

## Access model
- This feature does not lock the account or block the platform shell.
- After paid/trial entitlement expiry, subscription entitlements return empty; platform routes that do not require paid entitlements remain usable. Protected APIs continue to enforce their entitlement checks.
- No automatic downgrade of data or deletion of user work is performed.

## Validation performed
- Static inspection of lifecycle logic, preview modal markup, and API route wiring.
- JavaScript syntax check and ZIP integrity check are run during packaging.
- Full NestJS compilation, Prisma client generation, PostgreSQL migrations, scheduled worker execution and browser/API end-to-end tests require the project dependency/database environment and are not represented as passed here.

## Outstanding before production
- Deploy a scheduler/worker to invoke the protected lifecycle sweep reliably (the endpoint itself is not a scheduler).
- Configure production notification/email channels if required; this release's notice is in-platform and appears on authenticated platform entry/checks.
- Add browser automation for trial expiry, cancellation, grace-period expiry, dismissal persistence, plan renewal and free-feature availability.
- Validate each feature's free vs paid entitlement policy in the central entitlement catalogue.
