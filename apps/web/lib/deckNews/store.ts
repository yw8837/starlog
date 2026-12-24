import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { randomId } from "@/lib/security/sign";
import { DECK_NEWS_FORM } from "./shared";

/** 덱 소식 rows (migrations/0032_opinions_deck_news.sql). Nothing here logs; callers never log or return the email. */

/** One row per address, trimmed and in lower case. Signing up again is a new consent: its time and its wording replace the old ones. */
export async function addDeckSignup(db: D1Binding, email: string, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO deck_news (id, email, form_version, consent_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (email) DO UPDATE SET form_version = excluded.form_version, consent_at = excluded.consent_at`,
    )
    .bind(randomId(32), email, DECK_NEWS_FORM, now)
    .run();
}

/** Takes the address off the list: the row is deleted, not marked. True when there was one. */
export async function cancelDeckSignup(db: D1Binding, email: string): Promise<boolean> {
  const result = await db.prepare("DELETE FROM deck_news WHERE email = ?").bind(email).run();
  return (result.meta?.changes ?? 0) > 0;
}
