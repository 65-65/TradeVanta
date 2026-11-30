# Release 0.2.5.1 — Super Admin & Governance Foundation

## Implemented in this package
- Extended the existing admin API with staff listing, role/permission catalogue, custom role creation and permission updates.
- Protected role creation, role editing and staff-role assignment to the SUPER_ADMIN role.
- Added staff role assignment, staff deactivation/reactivation, with self-change and protected Super Administrator safeguards.
- Added plan creation, subscription listing/status management, Academy course creation/listing, summary reporting and generic non-secret platform settings.
- Added granular permission keys and seeded least-privilege staff roles: Platform Administrator, Finance Administrator, Support Manager, Support Agent, Marketing Administrator, Email Administrator, Intelligence Administrator, Technical Administrator, Broker Administrator and Read-only Administrator.
- Existing subscriber, payments, refunds, audit and currency administration endpoints remain in place.
- Preserved all existing HTML preview files and copied the pre-change preview as a release baseline.

## API additions
- GET /api/v1/admin/staff
- GET /api/v1/admin/roles
- GET /api/v1/admin/permissions
- POST /api/v1/admin/roles
- PATCH /api/v1/admin/roles/:id
- POST /api/v1/admin/staff/:id/roles
- POST /api/v1/admin/staff/:id/deactivate
- POST /api/v1/admin/staff/:id/reactivate
- POST /api/v1/admin/plans
- GET /api/v1/admin/subscriptions
- PATCH /api/v1/admin/subscriptions/:id/status
- GET /api/v1/admin/academy/courses
- POST /api/v1/admin/academy/courses
- GET /api/v1/admin/reports/summary
- GET /api/v1/admin/settings
- PATCH /api/v1/admin/settings/:key

## Not yet complete
- Frontend admin screens are retained as the existing reference interface and are not yet fully wired to these APIs.
- Staff invitation email/token workflow and expiry are not implemented.
- Full CRUD for lessons, learning paths, brokers, VantaMail, intelligence sources/models and automation workflows remains outstanding.
- Reports are an initial summary endpoint, not the complete reporting suite.
- No database schema migration was required for these API additions, but Prisma generation, migration compatibility and database execution still require environment validation.
- No successful NestJS build, PostgreSQL integration tests or browser end-to-end tests are claimed.

## Security notes
- All endpoints require authenticated JWT and named backend permissions.
- Role creation/editing and staff-role assignment additionally verify the actor holds SUPER_ADMIN.
- SUPER_ADMIN and SUBSCRIBER role keys cannot be modified through the custom-role endpoints.
- Staff cannot change their own roles or deactivate themselves through these endpoints.
- Integration secrets must be stored in server-side secret management, not generic platform settings.
