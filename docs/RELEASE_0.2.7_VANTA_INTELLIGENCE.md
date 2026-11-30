# TradeVanta Release 0.2.7 — Vanta Intelligence

## Delivered foundations
- Governed source registry with domain/type uniqueness, region/market tags, trust status and explicit inactive-by-default activation.
- Editorial news desk: manually enter sourced articles, retain original URLs, summary, category, market tags and importance; publish only through a separate authenticated review action.
- Economic calendar: curated event records with scheduled time, country/currency, impact, forecast/previous, source attribution and later actual/status updates.
- AI provider/model registry: provider/model identifiers, version, purpose, quotas and token limits. Registration does not store provider secrets or invoke a model.
- Intelligence QA queue: log factual accuracy, conflicting source, low confidence, duplicate, stale data and bias/safety issues; assign a status and record resolution.
- Subscriber-authenticated read APIs expose published articles and calendar records only, with the `news` plan entitlement enforced server-side.
- Admin routes require JWT and `admin.intelligence.manage`; actions create audit log records.
- Preview connects existing VantaNews, VantaPredict & AI Coach, and Intelligence QA Review navigation to the new APIs.

## API routes
Admin (`/api/v1/admin/intelligence`): GET/POST sources; PATCH sources/:id; GET/POST articles; POST articles/:id/review; GET/POST calendar; PATCH calendar/:id; GET/POST models; PATCH models/:id; GET/POST reviews; PATCH reviews/:id.
Subscriber (`/api/v1/intelligence`): GET news; GET calendar.

## Explicit limitations
- No external news feed ingestion, licensed news provider, economic calendar vendor or live market data connection is configured.
- News and calendar records are manually curated; source registry metadata is not proof of licensing or feed authenticity.
- No AI model invocation, AI Coach chat, generated prediction, trading signal, backtest, execution or broker connection is implemented. Model registry is governance metadata only.
- Subscriber news and economic-calendar endpoints require the `news` plan entitlement; the existing Free Access and Trial plans do not include it, Essential and Elite do. User-specific alert preferences are not implemented yet.
- No push, SMS or automated market-alert delivery. VantaMail/Automation integration is a subsequent stage.
- No full frontend/browser E2E or PostgreSQL migration execution in this build environment.

## Production verification checklist — carried forward
- [ ] Install dependencies; generate Prisma Client; run all migrations and seed against disposable PostgreSQL; verify rollback.
- [ ] NestJS production build and TypeScript checks.
- [ ] RBAC denial tests for all intelligence routes; verify audit records and privileged MFA.
- [ ] Test source URL validation, duplicate articles, publication/rejection, source deactivation and editorial audit trail.
- [ ] Test economic event timezone handling, corrections and stale-event handling.
- [ ] Connect licensed/approved news and calendar data providers; validate terms, attribution, rate limits and provenance.
- [ ] Add provider secret vault, model invocation gateway, quota enforcement, cost metering and output safety before AI model use.
- [ ] Add subscriber entitlements and preferences before exposing premium intelligence.
- [ ] Add alert approvals, stale-data checks, deduplication, quiet hours, delivery retries and emergency pause.
- [ ] Complete all inherited payment/refund, subscription expiry, Free Access, VantaMail/Automation, security, backup, privacy and regulatory production checks from Release 0.2.6 and earlier.
