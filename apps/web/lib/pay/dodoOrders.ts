import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { randomId } from "@/lib/security/sign";
import { markPaid, orderById, type OrderRow } from "./orders";
import type { PaidRecord, PaymentProvider } from "./providers/types";

/**
 * Paying a Dodo order (plan 2026-12-07 task 3.6; design 5.3, 5.5, B13). One function for every way the news arrives: the
 * buyer's return (app/api/pay/dodo/confirm), the webhook (a hint, R4) and the cron (4.6). Dodo is asked each time; nothing
 * the caller says is taken as paid.
 * - The claim: `created` or `failed` → `confirming` (a late payment on a closed order is accepted, as Play does), or a
 *   `confirming` left DODO_CLAIM_STALE_MS ago (a crash). Not claimed → `busy` (another call is settling it) or `closed`.
 *   The claim is its time (updated_at): a caller only releases or fails the order while that time is still its own, so a
 *   slow caller never undoes the claim of one that took over (`busy`).
 * - Paid, amount and currency equal to the order's → markPaid (`paid`, `already`, or `orphaned` for an account deleted
 *   meanwhile: that one also gets a refund row of the whole payment, as refundOrphan does for Toss; a later call writes
 *   the row if a crash came between the two).
 * - Paid but different (B13) → no payment row, no lot; the order `refunding` AMOUNT_MISMATCH with the payment's id; a
 *   provider_refunds row of what was actually paid (amount and currency, basis 'payment'); an ops alert. The row is the
 *   `sending` claim task 4.2 sends (it never uses refundTarget, which is computed from the order).
 * - Failed → `failed` (PAYMENT_FAILED). Pending, or the look-up throws → the claim is released (created, or failed when it
 *   was), so the next call may settle it.
 */

export type SettleOutcome = "paid" | "already" | "orphaned" | "mismatch" | "failed" | "pending" | "busy" | "closed";

/** Longer than a settle's worst case: two Dodo calls of up to 30 s each (dodoClient.ts), plus the writes. */
export const DODO_CLAIM_STALE_MS = 2 * 60_000;

/** No refund of the whole payment was ever written for the order (in flight or done). */
const NO_PAYMENT_REFUND = "NOT EXISTS (SELECT 1 FROM provider_refunds r WHERE r.order_id = orders.id AND r.basis = 'payment')";

/** The mismatched payment, to refund whole: the `sending` claim 4.2 picks up. */
function mismatchRefundRow(db: D1Binding, orderId: string, paid: PaidRecord, now: number) {
  return db
    .prepare(
      `INSERT OR IGNORE INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review, created_at, updated_at)
       SELECT ?, NULL, 'dodo', id, ?, ?, ?, 'payment', 'sending', 'ours', 0, ?, ? FROM orders
       WHERE id = ? AND status = 'refunding' AND fail_code = 'AMOUNT_MISMATCH' AND payment_key = ? AND ${NO_PAYMENT_REFUND}`,
    )
    .bind(randomId(18), paid.paymentRef, paid.amount, paid.currencyCode, now, now, orderId, paid.paymentRef);
}

/** A deleted account's payment (markPaid wrote it), to refund whole, from its payments row; once. */
function orphanRefundRow(db: D1Binding, orderId: string, now: number) {
  return db
    .prepare(
      `INSERT OR IGNORE INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review, created_at, updated_at)
       SELECT ?, NULL, 'dodo', orders.id, p.payment_key, p.total_amount, p.currency_code, 'payment', 'sending', 'ours', 0, ?, ?
       FROM orders JOIN payments p ON p.order_id = orders.id
       WHERE orders.id = ? AND orders.provider = 'dodo' AND orders.status = 'refunding' AND orders.fail_code = 'ACCOUNT_DELETED' AND ${NO_PAYMENT_REFUND}`,
    )
    .bind(randomId(18), now, now, orderId);
}

export async function settleDodoOrder(
  db: D1Binding,
  provider: PaymentProvider,
  order: OrderRow,
  paymentRef: string | null,
  now: number,
): Promise<{ outcome: SettleOutcome; order: OrderRow }> {
  if (order.provider !== "dodo" || provider.id !== "dodo") throw new Error(`${order.id} is not a Dodo order`);
  const claimed = await db
    .prepare(
      `UPDATE orders SET status = 'confirming', updated_at = ?
       WHERE id = ? AND provider = 'dodo' AND (status IN ('created', 'failed') OR (status = 'confirming' AND updated_at <= ?)) RETURNING *`,
    )
    .bind(now, order.id, now - DODO_CLAIM_STALE_MS)
    .first<OrderRow>();
  const current = async () => (await orderById(db, order.id)) ?? order;
  if (!claimed) {
    const seen = await current();
    if (seen.status === "refunding" && seen.fail_code === "ACCOUNT_DELETED") await orphanRefundRow(db, order.id, now).run();
    return { outcome: seen.status === "confirming" ? "busy" : "closed", order: seen };
  }
  /** `sql` (an UPDATE whose last two binds are the order id and the claim time) took effect: the claim was still ours. */
  const whileOurs = async (sql: string, ...binds: unknown[]) => ((await db.prepare(sql).bind(...binds, order.id, now).run()).meta?.changes ?? 0) > 0;
  const release = () =>
    whileOurs("UPDATE orders SET status = CASE WHEN fail_code IS NULL THEN 'created' ELSE 'failed' END, updated_at = ? WHERE id = ? AND status = 'confirming' AND updated_at = ?", now);

  let outcome: SettleOutcome;
  try {
    const result = await provider.fetchPaid(claimed, paymentRef);
    if (result === "pending") {
      outcome = (await release()) ? "pending" : "busy";
    } else if (result === "failed") {
      const ours = await whileOurs("UPDATE orders SET status = 'failed', fail_code = 'PAYMENT_FAILED', updated_at = ? WHERE id = ? AND status = 'confirming' AND updated_at = ?", now);
      outcome = ours ? "failed" : "busy";
    } else if (result.amount === claimed.amount_krw && result.currencyCode === claimed.currency_code) {
      outcome = await markPaid(db, claimed, result, now);
      if (outcome === "orphaned") await orphanRefundRow(db, order.id, now).run();
    } else {
      await db.batch([
        db
          .prepare("UPDATE orders SET status = 'refunding', fail_code = 'AMOUNT_MISMATCH', payment_key = ?, updated_at = ? WHERE id = ? AND status = 'confirming' AND updated_at = ?")
          .bind(result.paymentRef, now, order.id, now),
        mismatchRefundRow(db, order.id, result, now),
      ]);
      console.error(
        JSON.stringify({
          evt: "pay.dodo_amount_mismatch", orderId: order.id,
          order: { amount: claimed.amount_krw, currency: claimed.currency_code }, paid: { amount: result.amount, currency: result.currencyCode },
        }),
      );
      outcome = "mismatch";
    }
  } catch (error) {
    await release();
    throw error;
  }
  return { outcome, order: await current() };
}
