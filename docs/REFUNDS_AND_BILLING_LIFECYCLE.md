# Billing and Refund Lifecycle — Release 0.2.2

Subscriber refund requests require ownership of an eligible posted/verified payment, a type, reason and positive amount. Full requests use the original payment amount; partial requests use the requested amount. The backend checks outstanding refund amounts against the original payment.

A request alone leaves access unchanged. Approval of a full refund marks the linked subscription `REFUND_PROCESSING`; the normal entitlement resolver only grants active/trialing access, so paid access is withheld. Partial approvals do not downgrade automatically. Rejection leaves subscription state unchanged.

Refund settlement requires explicit confirmation and an evidence reference. The settlement endpoint creates a negative refund ledger entry and marks the refund complete. It does not call a payment provider. Failed/cancelled state handling and explicit audited restoration of access are reserved for the next hardening pass; do not manually mutate production records to simulate these states.

Production requirements still outstanding: provider-specific refund APIs and webhooks, signature verification, reconciliation, transaction-level locking/serializable cumulative-refund enforcement, retry/dead-letter processing, and documented manual settlement controls.
