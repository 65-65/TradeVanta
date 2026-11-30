# TradeVanta Release 0.2.9 — Subscriber Platform Completion

## Scope
This release integrates existing broker, performance, subscription, intelligence and learning foundations into a more coherent subscriber experience while preserving the approved visual system.

## Implemented in this release
- Replaced the Dashboard's hard-coded sample performance tiles with live calls to `/brokers/accounts` and `/brokers/performance?currency=USD`.
- Replaced the VantaChart sample candlestick/demo-order page with an embedded TradingView chart widget, symbol and timeframe controls, and a separate connected-account context panel.
- Removed the demo order action. The TradingView widget is charting/analysis only; it does not connect the user's broker or submit orders.
- Replaced Risk Guard sample figures with calculated realized P&L, realized closed-trade drawdown, losing-trade count and connected-account count from the existing API.
- Replaced the Journal sample table with broker-synchronized trade history. Manual trades continue to use the existing manual trade API and are kept separate by provenance.
- Existing Academy, Notebook and Strategies sections remain integrated through the existing subscriber navigation and content pages.
- Existing entitlement checks remain server-side; UI visibility is not treated as authorization.

## TradingView integration boundary
The embedded TradingView chart provides live/near-live market visualization subject to TradingView's data availability, symbol coverage, licensing and account terms. It is not a full broker-integrated Trading Platform API deployment. Broker-side order tickets, position management, account authentication inside the chart, and one-click execution require a broker adapter and TradingView Trading Platform/Broker integration approval. No order execution is claimed or enabled by this release.

## Risk calculation boundary
Risk Guard currently calculates realized metrics from closed trades stored in TradeVanta. It does not claim to calculate live margin utilization, leverage, floating P&L, equity drawdown, open-position exposure or broker-enforced stop controls until verified live positions and account equity are synchronized by a certified adapter.

## Existing APIs used
- `GET /brokers/accounts`
- `GET /brokers/performance?currency=USD`
- `GET /brokers/accounts/:id/records`
- `POST /brokers/trades/manual`

## Not included / outstanding
- Full TradingView broker integration and broker-side order execution.
- Certified adapters and live synchronization for each broker.
- Live account equity, margin, positions and floating-risk calculations.
- Unified server-backed journal and notebook CRUD where existing modules remain local/demo-only.
- Browser visual regression, PostgreSQL migration execution, Prisma generation, full NestJS build, and end-to-end testing.

## Production acceptance checklist carried forward
- PostgreSQL migrations, seed and rollback tests.
- NestJS build, Prisma validation and generated-client checks.
- M-Pesa, IntaSend and Flutterwave sandbox payment/refund/reconciliation.
- Subscription expiry, grace period and Free Access enforcement.
- Super Admin RBAC, MFA and audit security tests.
- VantaMail consent, delivery, unsubscribe, bounce and complaint handling.
- Automation worker recovery, retries, locking and concurrency.
- Vanta Intelligence source licensing, ingestion, AI provider security and QA.
- Broker adapter certification, credential rotation, sync integrity and webhook verification.
- TradingView licensing and broker integration approval where required.
- Risk calculations reconciled against broker statements.
- Backups, restore drills, monitoring, load, vulnerability and compliance reviews.
