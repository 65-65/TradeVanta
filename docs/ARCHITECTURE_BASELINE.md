# TradeVanta — Initial Architecture Blueprint

## Application surfaces
- Public website: marketing, pricing, registration and legal pages.
- Subscriber application: trading, education, analytics, account and support modules.
- Super Admin: operations, configuration, content, finance, security and audit.

## Proposed production architecture
- Web client: Next.js + TypeScript + accessible component system.
- API: NestJS modular monolith initially, versioned REST APIs; WebSockets for live updates.
- Database: PostgreSQL with tenant-aware ownership and row-level access patterns.
- Queue/cache: Redis + BullMQ for email, webhook processing, synchronization and reports.
- Object storage: S3-compatible private buckets for agreements, lesson files and attachments.
- Identity target: secure server-side sessions, MFA, verified email and recovery tokens. Current Release 0.2.2 implementation uses bcryptjs (cost 12), database-backed rotating refresh sessions and TOTP MFA; Argon2id remains a future hardening option.
- Observability: structured logs, metrics, traces, alerting and immutable audit events.

## Core bounded contexts
1. Identity & Access: users, profiles, sessions, MFA, verification, recovery, roles, permissions.
2. Subscription & Billing: plans, trials, entitlements, invoices, payment attempts, refunds, ledger and settlements.
3. Broker Connectivity: broker directory, agreement lifecycle, OAuth/API credentials, linked accounts, synchronization and execution adapters.
4. Trading Workspace: chart configuration, watchlists, order intents, broker execution status and positions.
5. Risk: user risk policies, pre-trade checks, exposure calculations, breach events and supported enforcement adapters.
6. Performance & Journal: broker-sourced trade records, manual records, analytics, journal entries and exports.
7. Learning: academy courses, levels, lessons, resources, quizzes, progress, certificates and external content references.
8. Notebook & Sanctuary: private notes, templates, reflections, goals and user-controlled sharing.
9. Content & Intelligence: strategies, news feeds, source attribution and publishing workflow.
10. Communications: VantaMail, transactional email, campaigns, signatures, notification preferences and social integrations.
11. Support: tickets, messages, attachments, assignments, SLA and knowledge base.
12. Administration & Audit: feature flags, configuration, staff roles, approvals, audit events and system health.

## Key design rules
- One canonical user identity across public, subscriber and admin surfaces.
- Entitlements are computed centrally; the frontend never decides access by itself.
- Payment activation only follows server-side provider verification and idempotent webhook processing.
- Payment ledger events are append-only; corrections use compensating entries.
- Broker account names and identifiers originate from broker-authorized metadata; secrets are not stored in browser storage.
- Broker agreements, technical connectivity and subscriber availability are separate approval states.
- Read-only broker connections are distinguished from trade-sync and execution permissions.
- Risk warnings are distinguished from broker-enforced restrictions.
- Public third-party videos cannot be made private by embedding; enforce access at the content source or use protected hosting.
- Subscriber notebooks and journals are private by default; staff access is restricted and audited.
- Admin financial/security changes require MFA, least privilege and append-only audit events. Release 0.2.2 enforces MFA enrollment for privileged roles at protected API routes; complete custom role governance remains future work.
- External integrations use official APIs, explicit consent, scoped credentials and token rotation.

## Payment lifecycle
Created -> Pending Provider -> Provider Verified -> Ledger Posted -> Subscription Activated.
Alternative terminal states include Failed, Cancelled, Expired, Reversed and Refunded. Webhooks must be signature-verified, replay-protected, idempotent and reconciled against provider transaction lookup.

## Broker lifecycle
Broker registered -> Agreement submitted -> Legal/administrative review -> Integration configured -> Sandbox tested -> Production approval -> Subscriber visibility enabled. Agreement validity and API health are monitored independently.

## Next delivery gates
- Gate 1: approve UX, roles, plan entitlements and data model.
- Gate 2: backend foundation and identity.
- Gate 3: subscription engine and payment sandbox.
- Gate 4: broker read-only connections, then execution adapters.
- Gate 5: learning/content, support and communications.
- Gate 6: security, compliance, load, recovery and production acceptance.
