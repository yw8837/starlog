-- English paid sales (design docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md 5.2, plan 2026-12-07 task 2.2).
-- An order now says what it was priced in and where it was sold. orders.amount_krw keeps its name and from here means "the
-- amount in the smallest unit of currency_code" (원 for KRW, cents for USD; plan ruling R1). Every new column has a default,
-- so the code live while this lands writes and reads Korean orders exactly as before:
--   currency_code: KRW or USD; provider: who takes the payment (toss, dodo, play); market: kr or intl (from the page's locale
--   when the order was made, never the IP); locale: the language the order belongs to (ko, en): its lots, history and
--   readings stay in that language (design 5.11); provider_ref: Dodo's checkout session id (design 5.3), else NULL.
-- An order already paid with Google Play (payments.mode 'play', 0024) is marked provider 'play'.
ALTER TABLE orders ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'KRW';
ALTER TABLE orders ADD COLUMN provider TEXT NOT NULL DEFAULT 'toss';
ALTER TABLE orders ADD COLUMN market TEXT NOT NULL DEFAULT 'kr';
ALTER TABLE orders ADD COLUMN locale TEXT NOT NULL DEFAULT 'ko';
ALTER TABLE orders ADD COLUMN provider_ref TEXT;

UPDATE orders SET provider = 'play' WHERE id IN (SELECT order_id FROM payments WHERE mode = 'play');

-- payments.mode gains Dodo's two modes (plan ruling R2): 'dodo_test' (Dodo test mode, which charges nobody: counted like a
-- free reading on production, lib/pay/mode.ts paymentsUnbacked) and 'dodo_live'. SQLite cannot change a CHECK, so the table
-- is rebuilt as 0024 did: the same columns in the same order, the same foreign key and UNIQUE order_id, every row kept,
-- plus currency_code (what total_amount and canceled_amount are counted in) at the end. No table, index or trigger
-- references payments and it has no index of its own (0024), so dropping the old one breaks nothing.
CREATE TABLE payments_new (
  payment_key TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
  method TEXT,
  total_amount INTEGER NOT NULL,
  status TEXT NOT NULL,
  approved_at TEXT,
  receipt_url TEXT,
  canceled_amount INTEGER NOT NULL DEFAULT 0,
  canceled_at TEXT,
  mode TEXT NOT NULL CHECK (mode IN ('test', 'live', 'mock', 'play', 'dodo_test', 'dodo_live')),
  updated_at INTEGER NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'KRW'
);

INSERT INTO payments_new (payment_key, order_id, method, total_amount, status, approved_at, receipt_url, canceled_amount, canceled_at, mode, updated_at)
SELECT payment_key, order_id, method, total_amount, status, approved_at, receipt_url, canceled_amount, canceled_at, mode, updated_at FROM payments;

DROP TABLE payments;

ALTER TABLE payments_new RENAME TO payments;
