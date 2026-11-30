# Release 0.3.0 — Public Website Pages

Adds editable public website content for About, Contact, Terms of Use, Privacy Notice and Risk Disclosure.

- Public read API: `GET /api/v1/public/pages` and `GET /api/v1/public/pages/:slug`.
- Admin API: `GET /api/v1/admin/public-pages` and `PATCH /api/v1/admin/public-pages/:slug`.
- Admin writes require JWT authentication, `admin.settings.manage`, field validation and an audit-log entry.
- Content is stored in existing `PlatformSetting` records under `public_page.<slug>`; no schema migration is required.
- Public HTML preview footer links open readable page dialogs; admin console includes **Public Website Pages** editor.
- Draft terms/privacy content requires completion with the operating entity, contact information, jurisdiction, processor details and qualified legal review before publication.

This is content-management functionality. It does not establish legal compliance or replace legal review.
