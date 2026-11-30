# TradeVanta Release 0.2.6 — VantaMail & Automation

## Scope delivered
- VantaMail sender identity registry with per-sender DNS TXT challenge verification. Resend domain verification, SPF, DKIM and DMARC remain separate provider/DNS setup steps.
- Server-side Resend API adapter. No provider secret is exposed to browser code.
- Email templates with MARKETING vs TRANSACTIONAL classification and basic `{{firstName}}` / `{{email}}` variable substitution.
- Campaign drafts and manual dispatch to active, email-verified users who explicitly opted into marketing. Consent is rechecked immediately before dispatch; unsubscribed/non-consenting users are excluded.
- Signed one-click unsubscribe token endpoint and `List-Unsubscribe` headers. Transactional messages are not subject to marketing opt-in, but must be limited to service-related communication.
- Automation workflows with EVENT and recurring SCHEDULE triggers; SEND_EMAIL and AUDIT_EVENT actions; persisted execution queue, deduplication keys, retries (three attempts), and DEAD_LETTER state.
- Super Admin preview pages for sender identities, templates, campaigns, workflow definitions, enable/pause, test enqueue and execution history.
- Backend permission keys `admin.mail.manage` and `admin.automation.manage` are already seeded in the source release; endpoint-level guards are applied.

## Operational boundaries
- Configure `RESEND_API_KEY`, `PUBLIC_APP_URL`, `PUBLIC_API_URL`, `MAIL_UNSUBSCRIBE_SECRET`, and DNS/domain authentication in deployment secrets/provider consoles.
- Campaign scheduling is represented in schema but scheduled dispatch is not yet automated; use draft + explicit dispatch in this release.
- No inbound mailbox/IMAP, reply inbox, SMS, WhatsApp, push delivery, multi-provider failover, provider delivery/bounce webhook ingestion, visual drag-and-drop editor, segmentation builder, or full CRM is included.
- Automation is a database-backed lightweight worker in this modular monolith, not a horizontally scaled Redis/BullMQ queue. Run one worker instance or add distributed locking before scaling replicas.
- EVENT workflows are enqueued through the protected admin event endpoint; platform domain events have not yet all been wired automatically.
- Scheduled workflows currently support interval-based triggers; no cron/timezone calendar designer or quiet-hours engine.
- Automation SEND_EMAIL requires a target user ID and an active template; transactional templates are recommended.
- HTML templates are trusted admin-authored content; sanitize/restrict editor permissions and review content security before enabling untrusted template authors.

## Outstanding production verification checklist
- [ ] Install dependencies; generate Prisma Client; run migration deploy and seed on a disposable PostgreSQL database.
- [ ] NestJS production build and TypeScript checks.
- [ ] Test Resend sandbox/test recipient flow, DNS sender verification, SPF/DKIM/DMARC, unsubscribe and provider failure paths.
- [ ] Verify consent, suppression, bounce/complaint and duplicate-campaign protections.
- [ ] Test workflow scheduling, event deduplication, worker restart recovery, retries, dead-letter handling and concurrency.
- [ ] Browser E2E tests for Super Admin screens and RBAC denial cases.
- [ ] Complete outstanding Release 0.2.5.4 checks: payments/refunds, subscription lifecycle, Free Access entitlement enforcement, scheduler, migrations, backups and access control.
- [ ] Security review, secrets rotation, rate limiting, monitoring, retention/privacy review and data-protection/legal review before production email to subscribers.
- Subscriber self-service marketing preferences are available at `GET/PATCH /api/v1/mail/preferences`; opt-in/out changes are audit logged. Signed unsubscribe links are available via `GET/POST /api/v1/mail/unsubscribe`.
- Campaign creation requires an active MARKETING template; campaigns cannot dispatch arbitrary inline HTML.

## API outline
- `GET/POST /api/v1/admin/mail/senders`
- `POST /api/v1/admin/mail/senders/:id/verify`
- `GET/POST /api/v1/admin/mail/templates`; `PATCH /api/v1/admin/mail/templates/:id`
- `GET/POST /api/v1/admin/mail/campaigns`; `POST /api/v1/admin/mail/campaigns/:id/send`; `GET /api/v1/admin/mail/campaigns/:id/recipients`
- `GET/PATCH /api/v1/mail/preferences` (authenticated subscriber)
- `GET/POST /api/v1/mail/unsubscribe` (signed token; GET is informational, POST applies one-click opt-out)
- `GET /api/v1/admin/automation/resources`, `GET/POST /api/v1/admin/automation/workflows`, `PATCH /api/v1/admin/automation/workflows/:id`, `POST /api/v1/admin/automation/workflows/:id/test`, `GET /api/v1/admin/automation/runs`, `POST /api/v1/admin/automation/events`

All admin routes require JWT authentication and the matching permission. Campaign dispatch is a real external email action and requires explicit confirmation in the preview.
