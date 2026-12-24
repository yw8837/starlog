-- 의견 칸 and 덱 소식 신청 (owner 2026-12-25). None of the three tables names an account.
-- opinions: why a preview was not opened (components/opinions/OpinionBox.tsx), read by the operator only. No account, no IP address,
-- no reading id, and the KST day instead of a time, so a row cannot be matched with who read what when. note is the one line a
-- reader may add. Kept a year (lib/pay/maintenance.ts OPINION_KEEP_MS).
CREATE TABLE opinions (
  id TEXT PRIMARY KEY,
  place TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  day TEXT NOT NULL
);
CREATE INDEX opinions_day ON opinions(day);
-- deck_news: an address left on /deck to hear about the paper deck. One row per address (trimmed, lower case); it is never logged
-- or sent back. The form takes the address only with its three boxes ticked, so one time stands for both consents (the personal
-- data one and the advertising one), and form_version says which wording was shown. id is a random value nobody can guess, for
-- the cancel link of a mail. A cancel deletes the row at once; otherwise it goes a year after the consent (DECK_NEWS_KEEP_MS).
CREATE TABLE deck_news (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  form_version TEXT NOT NULL,
  consent_at INTEGER NOT NULL
);
CREATE INDEX deck_news_consent ON deck_news(consent_at);
-- seen_counts: how often the two forms were on screen (lib/seen.ts), a day's total per form. Nothing about the device is kept.
CREATE TABLE seen_counts (
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, name)
);
