import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { lockPaidLotForRefund } from "./ledger";
import { orderById, type OrderRow } from "./orders";
import type { DodoProvider } from "./providers/dodo";
import { applyCancel } from "./refunds";

/**
 * Disputes (plan 2026-12-07 task 4.4, design 5.7, B7, Q15). Facts: docs/ops/dodo-api-notes.md F20 (Dodo's seven dispute
 * events and statuses, the 10 days to answer) and F21 (the dispute read by its id, `respond_by`). R4: the webhook's word is not taken; the dispute is read from Dodo by its id.
 * One row per dispute (migration 0029 `disputes`), its status as Dodo holds it now, written only when it changed (a replay
 * changes nothing):
 * - opened: the order is held (ledger.ts ORDER_HELD_SQL: its unused lots open nothing and are not refunded, never revoked;
 *   delivered readings stay readable), an alert with the deadline to answer.
 * - challenged: the status only (still held). expired: still held, an alert (what Dodo means by it is not documented yet).
 * - won, cancelled: closed; the hold lifts by itself.
 * - lost, accepted: closed; the payment is gone, so the order is booked as refunded once: its unused lots leave as a refund,
 *   a lot in use is revoked, delivered readings are kept (applyCancel whole).
 * Q15: a user with a dispute open, lost or accepted places no new order (DISPUTE_BLOCKS_NEW_ORDERS); the operator lifts it
 * by setting the dispute's closed_at to 0 (docs/runbook-payments.md).
 */

export const DISPUTE_STATUSES = ["opened", "challenged", "expired", "won", "lost", "accepted", "cancelled"] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

/** Q15 on: the orders route refuses a new order of a user with a blocking dispute. */
export const DISPUTE_BLOCKS_NEW_ORDERS = true;
/** Dodo gives 10 days to answer (F20); the cron alerts again from day 8 (two days before `respond_by`). */
export const DISPUTE_RESPOND_DAYS = 10;
export const DISPUTE_REMIND_AFTER_MS = 8 * 24 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const REMIND_BEFORE_MS = DISPUTE_RESPOND_DAYS * DAY_MS - DISPUTE_REMIND_AFTER_MS;

const CLOSED: ReadonlySet<DisputeStatus> = new Set(["won", "lost", "accepted", "cancelled"]);
const BOOKED_AS_REFUNDED: ReadonlySet<DisputeStatus> = new Set(["lost", "accepted"]);
const BLOCKING = "('opened', 'challenged', 'expired', 'lost', 'accepted')";

const alert = (evt: string, fields: Record<string, unknown>) => console.error(JSON.stringify({ evt, ...fields }));

/** Q15: the user has a dispute open, lost or accepted that the operator has not cleared (closed_at = 0). */
export async function disputeBlocksOrders(db: D1Binding, userId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS x FROM disputes d JOIN orders o ON o.id = d.order_id
       WHERE o.user_id = ? AND d.status IN ${BLOCKING} AND COALESCE(d.closed_at, -1) <> 0 LIMIT 1`,
    )
    .bind(userId)
    .first();
  return row !== null;
}

/** The Dodo order a payment belongs to: by the payment id it was paid with (orders.payment_key, else payments). */
async function orderOfPayment(db: D1Binding, paymentRef: string): Promise<OrderRow | null> {
  const direct = await db.prepare("SELECT * FROM orders WHERE provider = 'dodo' AND payment_key = ?").bind(paymentRef).first<OrderRow>();
  if (direct) return direct;
  const viaPayment = await db.prepare("SELECT order_id FROM payments WHERE payment_key = ?").bind(paymentRef).first<{ order_id: string }>();
  const order = viaPayment ? await orderById(db, viaPayment.order_id) : null;
  return order?.provider === "dodo" ? order : null;
}

/** A lost or accepted dispute: the order is booked as refunded whole, once (applyCancel reads D1 as it is now). */
async function bookAsRefunded(db: D1Binding, order: OrderRow, now: number): Promise<void> {
  if (order.status === "refunded") return;
  if (order.status === "refunding") alert("pay.dodo_dispute_lost_while_refunding", { orderId: order.id });
  if (order.status !== "paid" && order.status !== "refunding") return;
  if (order.status === "paid") await lockPaidLotForRefund(db, order.id, now);
  const current = (await orderById(db, order.id)) ?? order;
  const paid = await db.prepare("SELECT total_amount FROM payments WHERE order_id = ?").bind(order.id).first<{ total_amount: number }>();
  await applyCancel(db, current, { paymentRef: current.payment_key ?? "", canceledTotal: paid?.total_amount ?? current.amount_krw, whole: true }, now);
}

/**
 * Applies a dispute as Dodo holds it now (the webhook's dispute.* events, the cron's retry). `handled`: written, or nothing
 * changed; `no_order`: Dodo has no such dispute, its payment is no order of ours, or its status is not one of the seven
 * (alerts). Dodo not answering throws.
 */
export async function applyDispute(db: D1Binding, provider: DodoProvider, disputeId: string, now: number): Promise<"handled" | "no_order"> {
  const seen = await provider.dispute(disputeId);
  if (!seen) return "no_order";
  if (!(DISPUTE_STATUSES as readonly string[]).includes(seen.status)) {
    alert("pay.dodo_dispute_unknown_status", { disputeId, status: seen.status });
    return "no_order";
  }
  const status = seen.status as DisputeStatus;
  const order = await orderOfPayment(db, seen.paymentRef);
  if (!order) return "no_order";
  const before = await db.prepare("SELECT status FROM disputes WHERE id = ?").bind(seen.id).first<{ status: string }>();
  if (before?.status !== status) {
    // An operator's clearing (closed_at = 0) holds while the dispute is open or ends well; a loss blocks again (review N3).
    await db
      .prepare(
        `INSERT INTO disputes (id, provider, order_id, payment_ref, amount, currency_code, status, opened_at, closed_at)
         VALUES (?1, 'dodo', ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(id) DO UPDATE SET status = excluded.status, amount = COALESCE(excluded.amount, disputes.amount),
           currency_code = COALESCE(excluded.currency_code, disputes.currency_code),
           closed_at = CASE WHEN disputes.closed_at = 0 AND excluded.status NOT IN ('lost', 'accepted') THEN 0 ELSE excluded.closed_at END`,
      )
      .bind(seen.id, order.id, seen.paymentRef, seen.amount, seen.currency, status, now, CLOSED.has(status) ? now : null)
      .run();
    if (status === "opened") alert("pay.dodo_dispute_opened", { orderId: order.id, disputeId: seen.id, respondBy: seen.respondBy, respondDays: DISPUTE_RESPOND_DAYS });
    else if (status === "expired") alert("pay.dodo_dispute_expired", { orderId: order.id, disputeId: seen.id });
    else console.warn(JSON.stringify({ evt: "pay.dodo_dispute_status", orderId: order.id, disputeId: seen.id, status }));
    // Dodo documents no turn after a loss (docs/ops/dodo-api-notes.md F20, F21), but its dispute_stage has pre_arbitration:
    // a booked loss is never undone by itself; the operator decides (docs/runbook-payments.md 13.3).
    if (before && BOOKED_AS_REFUNDED.has(before.status as DisputeStatus) && !BOOKED_AS_REFUNDED.has(status)) {
      alert("pay.dodo_dispute_reversed", { orderId: order.id, disputeId: seen.id, from: before.status, to: status });
    }
  }
  // Booked even when the status is unchanged: a booking that failed after the status was written is done by the retry
  // (review B1). bookAsRefunded books once (an order already refunded is left).
  if (BOOKED_AS_REFUNDED.has(status)) await bookAsRefunded(db, order, now);
  return "handled";
}

/**
 * Disputes still `opened` from two days before their deadline until a day past it: one alert per cron run listing them.
 * The deadline is Dodo's `respond_by` (F21), read again each run through `respondByOf` (review S8: a late webhook makes our
 * opened_at later than Dodo's); without it (no Dodo, no room left in the run, no answer) DISPUTE_RESPOND_DAYS after opened_at.
 */
export async function remindOpenDisputes(db: D1Binding, now: number, respondByOf?: (disputeId: string) => Promise<number | null>): Promise<number> {
  const { results } = await db
    .prepare("SELECT id, order_id, opened_at FROM disputes WHERE status = 'opened' AND opened_at > ? ORDER BY opened_at LIMIT 20")
    .bind(now - (DISPUTE_RESPOND_DAYS + 1) * DAY_MS)
    .all<{ id: string; order_id: string; opened_at: number }>();
  const due: { disputeId: string; orderId: string; openedAt: number; respondBy: number }[] = [];
  for (const row of results) {
    const respondBy = (respondByOf ? await respondByOf(row.id).catch(() => null) : null) ?? row.opened_at + DISPUTE_RESPOND_DAYS * DAY_MS;
    if (now >= respondBy - REMIND_BEFORE_MS && now <= respondBy + DAY_MS) due.push({ disputeId: row.id, orderId: row.order_id, openedAt: row.opened_at, respondBy });
  }
  if (due.length) alert("pay.dodo_dispute_deadline", { disputes: due });
  return due.length;
}
