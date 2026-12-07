import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { randomId } from "@/lib/security/sign";

/**
 * 출시 알림 rows (migrations/0027_launch_notify.sql, design 4.6). Outside lib/pay: the English form posts here through
 * app/api/notify. Nothing here logs; callers never log or return the email.
 */

export interface NotifySignup {
  /** trimmed and in lower case */
  email: string;
  productId: string;
  locale: string;
  sourcePath: string;
}

/**
 * One row for this email and product, consent stamped now, with a random unsubscribe token (32 bytes). An email and
 * product already stored writes nothing (UNIQUE(email, product_id)), unless it was unsubscribed: signing up again is a new
 * consent, so unsubscribed_at is cleared and consent_at stamped now (the token, the first sign-up's time and page stay).
 * True when a row was added or taken back.
 */
export async function addSignup(db: D1Binding, signup: NotifySignup, now: number): Promise<boolean> {
  const result = await db
    .prepare(
      `INSERT INTO launch_notify (id, email, locale, product_id, source_path, consent_at, created_at, unsubscribe_token)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (email, product_id) DO UPDATE SET unsubscribed_at = NULL, consent_at = excluded.consent_at
       WHERE launch_notify.unsubscribed_at IS NOT NULL`,
    )
    .bind(randomId(16), signup.email, signup.locale, signup.productId, signup.sourcePath, now, now, randomId(32))
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/**
 * The unsubscribe link: every row of the token's email gets unsubscribed_at, once (a stamp already there stays). An unknown
 * token changes nothing. The number of rows stamped now.
 */
export async function unsubscribe(db: D1Binding, token: string, now: number): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE launch_notify SET unsubscribed_at = ?
       WHERE unsubscribed_at IS NULL AND email = (SELECT email FROM launch_notify WHERE unsubscribe_token = ?)`,
    )
    .bind(now, token)
    .run();
  return result.meta?.changes ?? 0;
}
