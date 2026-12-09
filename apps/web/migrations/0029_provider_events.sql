-- English paid sales (design docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md 5.2, 5.6, 5.7; plan 2026-12-07
-- task 2.3). Created now so production gets every schema change of the English sales in one apply (plan task 2.15); the
-- code that writes them comes in Stages 3 and 4. Times are epoch milliseconds. None references orders by foreign key, as
-- the design lists them: the cron's account purge deletes them with the account's orders (design 5.9).

-- A payment provider's webhook event (Dodo), recorded before it is handled. The body is never stored: a handler asks the
-- provider again by payment_ref / object_id (a refund or dispute id). An event is skipped only once handled_at is set, so one
-- whose handling threw is handled again when the provider redelivers it, or by the cron.
CREATE TABLE provider_events (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  type TEXT NOT NULL,
  payment_ref TEXT,
  object_id TEXT,
  received_at INTEGER NOT NULL,
  handled_at INTEGER,
  PRIMARY KEY (provider, event_id)
);
-- The cron's sweep: events not handled yet, and events older than 90 days (deleted).
CREATE INDEX provider_events_received ON provider_events(received_at);

-- Every refund of a provider payment other than Toss's and Play's: the ones we send and the ones made in the provider's
-- dashboard (origin 'provider'). id is ours (the provider's refund id, refund_ref, is known only once its answer comes back).
-- `sending` is a claim: the one caller whose insert succeeded sends; the partial unique index below allows one refund in
-- flight per order (design 5.6). basis 'order': the order's refund target; 'payment': the whole of what was actually paid
-- (an amount mismatch, or a payment for a deleted account; design 5.3). needs_review: the operator decides (a partial
-- refund made in the dashboard).
CREATE TABLE provider_refunds (
  id TEXT PRIMARY KEY,
  refund_ref TEXT UNIQUE,
  provider TEXT NOT NULL,
  order_id TEXT NOT NULL,
  payment_ref TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency_code TEXT NOT NULL,
  basis TEXT NOT NULL CHECK (basis IN ('order', 'payment')),
  status TEXT NOT NULL CHECK (status IN ('sending', 'pending', 'review', 'succeeded', 'failed')),
  origin TEXT NOT NULL CHECK (origin IN ('ours', 'provider')),
  needs_review INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX provider_refunds_in_flight ON provider_refunds(order_id) WHERE status IN ('sending', 'pending', 'review');
CREATE INDEX provider_refunds_order ON provider_refunds(order_id, status);

-- A dispute (chargeback) on a provider payment, by the provider's dispute id; its status follows the provider's seven events.
CREATE TABLE disputes (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  order_id TEXT NOT NULL,
  payment_ref TEXT,
  amount INTEGER,
  currency_code TEXT,
  status TEXT NOT NULL CHECK (status IN ('opened', 'challenged', 'won', 'lost', 'accepted', 'cancelled', 'expired')),
  opened_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX disputes_order ON disputes(order_id, status);
