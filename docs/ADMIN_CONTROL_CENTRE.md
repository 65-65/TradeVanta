# Admin Control Centre — Release 0.2.2 foundations

The original Admin Console navigation is retained. New intelligence and automation navigation areas are added within the existing visual language. Backend endpoints are permission-gated.

## Roles and controls
The baseline seed grants seeded permissions to `SUPER_ADMIN`. Custom least-privilege roles, admin invitations, role editor UI, approval separation and protected primary-admin workflows remain future work. Do not treat the current seed as a complete enterprise RBAC implementation.

## Commercial administration
Plan configuration and display-currency controls require `admin.plans.manage` and `admin.settings.manage`. Subscriber suspension requires `admin.subscribers.suspend`. Payment reads and refund processing require separate permissions. Sensitive changes write audit events.

## Currency model
Canonical stored prices and payments are USD. Display conversion settings are stored under `display_currency`, with USD rate fixed at 1 and rates for KES/EUR/GBP supplied by an administrator. Rate source and update timestamp are returned; automated rate sourcing and historical rate snapshots are not yet implemented.

## Operational limitations
The included admin HTML remains a reference interface. It does not call these new APIs yet. Provider secrets, mail credentials and broker credentials must not be entered into the preview.
