-- 출시 알림 (design docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md 4.6, plan 2026-12-07 task 1.2): an email
-- left at an English lock spot or /en/pricing, to be told once when the product goes on sale. No account and no foreign key:
-- the row is removed by its unsubscribe link, a request through /en/contact, or the cron (lib/pay/maintenance.ts). The email is
-- stored as typed (trimmed, lower case) because the one notice has to reach it; it is never logged or sent back
-- (app/api/notify/route.ts). One row per email and product. unsubscribe_token is a random value nobody can guess. Times are
-- epoch milliseconds; unsubscribed_at and notified_at stay NULL until that happens.
CREATE TABLE launch_notify (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  locale TEXT NOT NULL,
  product_id TEXT NOT NULL,
  source_path TEXT NOT NULL,
  consent_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  unsubscribe_token TEXT NOT NULL UNIQUE,
  unsubscribed_at INTEGER,
  notified_at INTEGER,
  UNIQUE (email, product_id)
);
-- The cron's purge (lib/pay/maintenance.ts) deletes by each of these times, as 0025 indexes reading_reports(created_at).
CREATE INDEX launch_notify_notified ON launch_notify(notified_at);
CREATE INDEX launch_notify_unsubscribed ON launch_notify(unsubscribed_at);
CREATE INDEX launch_notify_created ON launch_notify(created_at);
