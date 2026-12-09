-- English paid sales (design docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md 5.6; plan 2026-12-07 task 4.2,
-- Stage 4 re-review R2): when a refund row last alerted a refusal Dodo may lift later (INSUFFICIENT_WALLET_FUNDS,
-- PARTIAL_REFUND_NOT_ALLOWED), epoch milliseconds, so the cron's retries alert at most once a day per row
-- (lib/pay/dodoRefunds.ts DODO_RETRY_ALERT_EVERY_MS). NULL: never alerted. created_at keeps its own meaning. No backfill.
ALTER TABLE provider_refunds ADD COLUMN alerted_at INTEGER;
