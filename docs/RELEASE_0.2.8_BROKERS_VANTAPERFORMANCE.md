# TradeVanta Release 0.2.8 — Brokers & VantaPerformance

## Scope delivered
- Broker directory and Super Admin broker governance (approval, visibility, integration readiness).
- Subscriber broker account connection requests with AES-256-GCM encrypted credential storage; credentials are omitted from API responses.
- Broker account, trade, order, position, transaction and synchronization-run persistence models.
- Manual trade entry with explicit `MANUAL` provenance.
- Broker-origin trade records reserved for verified adapter ingestion and labelled `BROKER_SYNC`.
- VantaPerformance API: closed-trade P&L, win rate, profit factor, average trade, max drawdown and instrument breakdown, with source filtering and provenance counts.
- Subscriber broker and performance screens use authenticated API calls rather than fabricated demo records.
- Super Admin Broker Management uses the broker governance API.

## Important integration boundary
No live broker API adapter is included or certified in this release. Broker account requests remain pending review/authentication unless an approved adapter is separately implemented. Sync requests are only queued when both the broker is marked `AVAILABLE` and the account is `CONNECTED`; otherwise the API refuses to claim a sync occurred. Do not set `AVAILABLE` without partner authorization, adapter implementation, sandbox testing, data mapping, least-privilege credential scopes and security review.

Broker credentials require `BROKER_CREDENTIALS_KEY` (64 hexadecimal characters, 32 bytes). Generate and store this key in a production secrets manager. Never commit it or place it in browser code. The UI asks for read-only API credentials; withdrawal credentials and trading passwords must never be requested.

## Performance calculation notes
- Closed trades only contribute to realized metrics.
- Net P&L is recorded in the trade's stated currency. This release does not convert mixed currencies; reports must be interpreted within the currency context of each record.
- Max drawdown is calculated from the cumulative sequence of returned closed-trade net P&L, not from intraday mark-to-market equity. It is therefore a simplified realized-trade drawdown metric.
- Profit factor is gross positive net-trade P&L divided by absolute negative net-trade P&L; it is null where there are no losses.
- Manual records are never described as broker verified.

## Entitlements and permissions
- Broker connections use the existing `brokers` entitlement.
- VantaPerformance uses `performance_analytics`.
- Broker administration uses `admin.brokers.manage`.
- Subscriber data endpoints scope every account and trade query to the authenticated user.

## Migration
Adds Broker, BrokerAccount, TradeRecord, BrokerOrder, BrokerPosition, BrokerTransaction and BrokerSyncRun tables, indexes and foreign keys. Run `npx prisma generate` and `npx prisma migrate deploy` in a backed-up test environment before deployment.

## Not included
Live broker adapters/OAuth, verified synchronization ingestion, broker webhooks, historical account balance/equity snapshots, order execution, multi-currency normalization, portfolio-level risk analytics, downloadable report exports and external partner certification.
