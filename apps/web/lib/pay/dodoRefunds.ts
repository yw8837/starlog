import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { isConstraintError } from "@/lib/db/sqlErrors";
import { randomId } from "@/lib/security/sign";
import { DODO_KEPT_REFUNDS_SQL, ORDER_HELD_SQL, lockPaidLotForRefund, refundTarget, revertRefund } from "./ledger";
import { orderById, type OrderRow } from "./orders";
import type { DodoProvider, DodoRefundSeen } from "./providers/dodo";
import { applyCancel } from "./refunds";

/**
 * Dodo refunds (plan 2026-12-07 tasks 4.2, 4.3; design 5.6, R5). Facts: docs/ops/dodo-api-notes.md (F7 the payment's
 * `refunds`, F9 the refund call, F10 the Idempotency-Key, F17 the error codes).
 * - Claim, then look, then send. The claim is a provider_refunds row in `sending`: inserted (basis 'order': the order's
 *   refundTarget), or, for the one row of what was actually paid (basis 'payment', written when the payment was settled:
 *   dodoOrders.ts), that same row taken again. Migration 0029's partial unique index allows one row in flight per order, so
 *   only the caller whose insert or update took effect goes on; the others send nothing (`busy`). A row is held while
 *   updated_at > created_at; one never taken (updated_at = created_at), or held longer than DODO_SENDING_STALE_MS (a send
 *   whose answer was lost, or a crash), may be taken by the next caller.
 * - The look: the payment's refunds at Dodo (refundsOf). Ours are brought up to date by their ids; a live refund we never
 *   sent is recorded with origin 'provider' (4.3: whole → the order is refunded; partial → needs_review, the order held).
 *   What Dodo holds succeeded and in flight is summed: equal to the target and nothing in flight → the ledger (applyCancel:
 *   whole → refunded; a set's part → paid again, the part recorded); in flight → wait; above the target → nothing sent, an
 *   alert; the look failing → nothing sent, the claim released (the cron starts again with a claim).
 * - The send: target less what Dodo holds, whole when nothing was refunded and that is the whole payment, under the key
 *   refund-<row id>-<order cancel_attempt> (design 5.6: the claim row's id). A send whose answer was lost is never sent
 *   again (design 5.6 rule 8): the caller that takes the stale row over looks, and adopts the refund it finds; when it finds
 *   none, the row is flagged needs_review (never claimed again, the order held), with an alert, and the operator settles it
 *   from Dodo's dashboard (runbook); a later look that finds the refund still adopts it and clears the flag.
 *   A refusal moves the order to its next attempt (a new key): one Dodo may lift later (DODO_RETRY_LATER) keeps the order
 *   `refunding` for the cron, with an alert; one no retry lifts (DODO_REFUSED_FOR_GOOD, or any but DODO_RETRY_LATER for a
 *   payment's refund) keeps its row `failed` under review, the cron no longer sending; any other refusal puts the reading
 *   back (revertRefund), with an alert. Dodo answering that a refund is in flight already frees the claim at once.
 * - Never sent while the order has a dispute open, lost or accepted (DISPUTED_SQL): the claim is released.
 */

export interface ProviderRefundRow {
  id: string;
  refund_ref: string | null;
  provider: string;
  order_id: string;
  payment_ref: string;
  amount: number;
  currency_code: string;
  basis: "order" | "payment";
  status: "sending" | "pending" | "review" | "succeeded" | "failed";
  origin: "ours" | "provider";
  needs_review: number;
  created_at: number;
  updated_at: number;
  /** When this row last alerted a refusal Dodo may lift later (migration 0031); null: never. */
  alerted_at: number | null;
}

/** A send's worst case is one Dodo call of 30 s (dodoClient.ts): a row held longer than this lost its caller. */
export const DODO_SENDING_STALE_MS = 2 * 60_000;
/**
 * Refusals Dodo may lift later (design 5.6): the order stays `refunding` and the cron tries again under a new key, with no cap;
 * their alert comes at most once per DODO_RETRY_ALERT_EVERY_MS per refund row.
 */
export const DODO_RETRY_LATER = new Set(["PARTIAL_REFUND_NOT_ALLOWED", "INSUFFICIENT_WALLET_FUNDS"]);
export const DODO_RETRY_ALERT_EVERY_MS = 24 * 60 * 60_000;
/**
 * Refusals no retry lifts (F17: Dodo refuses every refund once its days after the payment are past; Stage 4 review S3): the
 * claim row stays, `failed` and under review (needs_review = 1), so the order is held and the cron stops sending
 * (REFUSED_FOR_REVIEW) until the operator settles it (runbook 13.2). A payment's refund (basis 'payment') refused for any
 * reason but DODO_RETRY_LATER goes the same way.
 */
const DODO_REFUSED_FOR_GOOD = new Set(["REFUND_WINDOW_EXPIRED"]);
/**
 * The ones only the operator can settle (the balance, Dodo's days past, a refusal under review): the account deletion sets
 * the purchase aside.
 */
export const DODO_OPERATOR_CODES = new Set(["INSUFFICIENT_WALLET_FUNDS", "REFUND_WINDOW_EXPIRED", "REFUSED_FOR_REVIEW"]);
/** A dispute on the order (open, lost or accepted): nothing is sent (Stage 4 review S1; disputes.ts). */
const DISPUTED_SQL = "EXISTS (SELECT 1 FROM disputes d WHERE d.order_id = ? AND d.status IN ('opened', 'challenged', 'expired', 'lost', 'accepted'))";
/** Dodo holds a refund in flight that the look did not show yet: nothing more is sent; the next look adopts it. */
const IN_FLIGHT_AT_DODO = new Set(["EXISTING_REFUND_REQUEST_PROCESSING"]);
/** Dodo holds more refunded than the look showed: the operator looks; the reading is not put back. */
const ALREADY_REFUNDED = new Set([
  "PAYMENT_ALREADY_REFUNDED", "PAYMENT_HAS_BEEN_REFUNDED", "NOTHING_TO_REFUND", "LINE_ITEM_FULLY_REFUNDED",
  "REFUND_AMOUNT_EXCEEDS_PAID_AMOUNT", "LINE_ITEM_REFUND_AMOUNT_TOO_HIGH",
]);

const IN_FLIGHT = new Set(["pending", "review"]);
const LIVE = new Set(["succeeded", "pending", "review"]);
/** A row's status only moves forward: a later answer read before an earlier one never takes it back. */
const RANK: Record<string, number> = { sending: 0, pending: 1, review: 1, succeeded: 2, failed: 2 };

/** The reason Dodo records (it may show it to the buyer): English, no names. */
export const DODO_REFUND_REASON = { buyer: "Customer request: reading not opened", deletion: "Account deleted: reading not opened", payment: "Payment returned in full" } as const;

export const dodoRefundKey = (row: Pick<ProviderRefundRow, "id">, order: Pick<OrderRow, "cancel_attempt">) => `refund-${row.id}-${order.cancel_attempt}`;

const alert = (evt: string, fields: Record<string, unknown>) => console.error(JSON.stringify({ evt, ...fields }));

const rowsOf = async (db: D1Binding, orderId: string) =>
  (await db.prepare("SELECT * FROM provider_refunds WHERE order_id = ? ORDER BY created_at, id").bind(orderId).all<ProviderRefundRow>()).results;

const paymentRow = (rows: ProviderRefundRow[]) => rows.find((row) => row.origin === "ours" && row.basis === "payment") ?? null;

/** What Dodo must hold refunded in all once this refund lands: the order's refundTarget, or the whole of what was paid. */
async function targetOf(db: D1Binding, order: OrderRow, rows: ProviderRefundRow[]): Promise<{ target: number; basis: "order" | "payment"; currency: string }> {
  const payment = paymentRow(rows);
  if (payment) return { target: payment.amount, basis: "payment", currency: payment.currency_code };
  return { target: await refundTarget(db, order), basis: "order", currency: order.currency_code };
}

/** The order is held for the operator (a dispute, a dashboard refund under review: ledger.ts ORDER_HELD_SQL). */
export async function dodoOrderHeld(db: D1Binding, orderId: string): Promise<boolean> {
  return (await db.prepare(`SELECT 1 AS x FROM orders o WHERE o.id = ? AND ${ORDER_HELD_SQL("o.id")}`).bind(orderId).first()) !== null;
}

/** A payment recorded under other Dodo keys than these (a test payment once live keys are in): never sent to Dodo here. */
async function otherKeys(db: D1Binding, provider: DodoProvider, orderId: string): Promise<boolean> {
  const row = await db.prepare("SELECT mode FROM payments WHERE order_id = ?").bind(orderId).first<{ mode: string }>();
  if (!row || row.mode === provider.mode) return false;
  console.warn(JSON.stringify({ evt: "pay.dodo_other_keys", orderId }));
  return true;
}

const CLAIM_SET = `status = 'sending',
  refund_ref = CASE WHEN status = 'failed' THEN NULL ELSE refund_ref END,
  created_at = CASE WHEN status = 'failed' THEN ?1 ELSE created_at END,
  updated_at = CASE WHEN status = 'failed' THEN ?1 + 1 ELSE MAX(?1, created_at + 1) END`;
const CLAIMABLE = `(needs_review = 0 AND (status = 'failed' OR (status = 'sending' AND (updated_at = created_at OR updated_at <= ?3))))`;

/**
 * The claim (above). `takeover`: the row was held before, so its send may have reached Dodo. A refund of the order takes a
 * kept `failed` row again (one that alerted a refusal Dodo may lift later: one row across the retries, its alerted_at kept,
 * so the alert comes at most once a day per row, DODO_RETRY_ALERT_EVERY_MS). Null: not ours to send.
 */
async function claim(db: D1Binding, order: OrderRow, rows: ProviderRefundRow[], basis: "order" | "payment", target: number, now: number) {
  const existing =
    basis === "payment"
      ? paymentRow(rows)
      : (rows.find((row) => row.origin === "ours" && row.basis === "order" && row.status === "sending") ??
        rows.find((row) => row.origin === "ours" && row.basis === "order" && row.status === "failed" && row.refund_ref === null && row.needs_review === 0) ??
        null);
  try {
    if (existing) {
      const takeover = existing.status === "sending" && existing.updated_at !== existing.created_at;
      const row = await db
        .prepare(`UPDATE provider_refunds SET ${CLAIM_SET} WHERE id = ?2 AND ${CLAIMABLE} RETURNING *`)
        .bind(now, existing.id, now - DODO_SENDING_STALE_MS)
        .first<ProviderRefundRow>();
      return row ? { row, takeover } : null;
    }
    if (basis === "payment" || !order.payment_key) return null;
    const row = await db
      .prepare(
        `INSERT INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review, created_at, updated_at)
         VALUES (?, NULL, 'dodo', ?, ?, ?, ?, 'order', 'sending', 'ours', 0, ?, ?) RETURNING *`,
      )
      .bind(randomId(18), order.id, order.payment_key, target, order.currency_code, now, now + 1)
      .first<ProviderRefundRow>();
    return row ? { row, takeover: false } : null;
  } catch (error) {
    if (isConstraintError(error)) return null;
    throw error;
  }
}

/**
 * Nothing was sent under this claim: a refund of the order lets a fresh row go; the payment's row, and a row that alerted a
 * refusal (alerted_at set), wait as `failed` for the next claim, alerted_at keeping when it last alerted (null: never).
 */
function release(db: D1Binding, row: ProviderRefundRow, now: number, alertedAt = row.alerted_at) {
  return row.basis === "payment" || alertedAt !== null
    ? db.prepare("UPDATE provider_refunds SET status = 'failed', alerted_at = ?, updated_at = ? WHERE id = ? AND status = 'sending'").bind(alertedAt, now, row.id).run()
    : db.prepare("DELETE FROM provider_refunds WHERE id = ? AND status = 'sending'").bind(row.id).run();
}

const nextAttempt = (db: D1Binding, orderId: string, now: number) =>
  db.prepare("UPDATE orders SET cancel_attempt = cancel_attempt + 1, updated_at = ? WHERE id = ? AND status = 'refunding'").bind(now, orderId).run();

/** A refund Dodo holds that we never sent (its dashboard): recorded once; whole → applied below, partial → held for review. */
async function recordProviderRefund(db: D1Binding, order: OrderRow, refund: DodoRefundSeen, currency: string, now: number): Promise<void> {
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review, created_at, updated_at)
       VALUES (?, ?, 'dodo', ?, ?, ?, ?, 'order', ?, 'provider', ?, ?, ?)`,
    )
    .bind(randomId(18), refund.ref, order.id, order.payment_key ?? "", refund.amount ?? 0, refund.currency ?? currency, refund.status, refund.partial ? 1 : 0, now, now)
    .run();
  if (!result.meta?.changes) {
    // Another refund of the order is in flight in our table (one at a time per order): the next look records it.
    console.warn(JSON.stringify({ evt: "pay.dodo_refund_unrecorded", orderId: order.id, refundRef: refund.ref }));
    return;
  }
  if (refund.partial) alert("pay.dodo_partial_refund_review", { orderId: order.id, refundRef: refund.ref, amount: refund.amount, status: refund.status });
  else console.warn(JSON.stringify({ evt: "pay.dodo_dashboard_refund", orderId: order.id, refundRef: refund.ref, status: refund.status }));
}

export interface SeenOutcome {
  order: OrderRow;
  /** the ledger took a refund now (whole, or a set's part) */
  applied: boolean;
  /** an unknown refund was taken as the lost answer of `adoptInto` */
  adopted: boolean;
}

/**
 * Applies what Dodo holds for the order's payment (`seen`, R4: never a webhook's word): our rows by refund id, refunds we
 * never sent, failures of ours (the reading comes back for a refund of the order, with an alert), and the ledger once the
 * refund in flight is complete, or a whole refund made in the dashboard has succeeded. `adoptInto`: a `sending` row of ours
 * whose answer may have been lost; the first live refund we do not know is taken as its send. `own`: the caller's claim.
 * While another caller is sending (a fresh `sending` row of ours without its refund id), a refund we do not know is most
 * likely that send, its answer not written yet: nothing is recorded or applied now; the next look does it.
 */
export async function applySeenRefunds(
  db: D1Binding,
  order: OrderRow,
  seen: { total: number; currency: string; refunds: DodoRefundSeen[] },
  now: number,
  claims: { adoptInto?: ProviderRefundRow | null; own?: ProviderRefundRow | null } = {},
): Promise<SeenOutcome> {
  const adoptInto = claims.adoptInto ?? null;
  const rows = await rowsOf(db, order.id);
  const byRef = new Map(rows.filter((row) => row.refund_ref !== null).map((row) => [row.refund_ref!, row]));
  const sendingNow = rows.some(
    (row) =>
      row.origin === "ours" && row.status === "sending" && row.refund_ref === null && row.needs_review === 0 &&
      row.updated_at > now - DODO_SENDING_STALE_MS && row.id !== claims.own?.id && row.id !== adoptInto?.id,
  );
  let adopted = false;
  let deferred = false;
  const failedOurs: ProviderRefundRow[] = [];
  for (const refund of seen.refunds) {
    const row = byRef.get(refund.ref);
    if (row) {
      if (row.status !== refund.status && (RANK[refund.status] ?? -1) >= (RANK[row.status] ?? 0) && RANK[row.status] !== 2) {
        const moved = await db
          .prepare("UPDATE provider_refunds SET status = ?, updated_at = ? WHERE id = ? AND status = ?")
          .bind(refund.status, now, row.id, row.status)
          .run();
        if (moved.meta?.changes && refund.status === "failed" && row.origin === "ours") failedOurs.push(row);
      }
      continue;
    }
    if (!LIVE.has(refund.status)) continue; // a failed refund moved no money
    if (adoptInto && !adopted) {
      const taken = await db
        .prepare("UPDATE provider_refunds SET refund_ref = ?, status = ?, needs_review = 0, updated_at = ? WHERE id = ? AND status = 'sending' AND refund_ref IS NULL")
        .bind(refund.ref, refund.status, now, adoptInto.id)
        .run();
      if (taken.meta?.changes) {
        adopted = true;
        console.info(JSON.stringify({ evt: "pay.dodo_refund_adopted", orderId: order.id, refundRef: refund.ref }));
        continue;
      }
    }
    if (sendingNow) {
      deferred = true;
      continue;
    }
    await recordProviderRefund(db, order, refund, seen.currency, now);
  }

  for (const row of failedOurs) {
    // The next send goes under a new key (the old one would replay this failure). A refund of the order puts the reading
    // back; the payment's row waits as `failed` for the cron's next claim.
    alert("pay.dodo_refund_failed", { orderId: order.id, refundRef: row.refund_ref, basis: row.basis });
    await nextAttempt(db, order.id, now);
    if (row.basis === "order") await revertRefund(db, order.id, now, { nextKey: false });
  }

  let current = (await orderById(db, order.id)) ?? order;
  if (deferred) return { order: current, applied: false, adopted };
  const live = seen.refunds.filter((refund) => LIVE.has(refund.status));
  if (live.some((refund) => refund.amount === null || (refund.currency ?? seen.currency) !== seen.currency)) {
    alert("pay.dodo_refund_other_currency", { orderId: order.id });
    return { order: current, applied: false, adopted };
  }
  const total = live.reduce((sum, refund) => sum + (refund.amount ?? 0), 0);
  const inFlight = live.some((refund) => IN_FLIGHT.has(refund.status));
  if (inFlight || total <= 0) return { order: current, applied: false, adopted };

  let applied = false;
  const after = await rowsOf(db, order.id);
  if (current.status === "refunding" && total === (await targetOf(db, current, after)).target) {
    await applyCancel(db, current, { paymentRef: current.payment_key ?? "", canceledTotal: total, whole: total >= seen.total }, now);
    applied = true;
  } else if (
    (current.status === "paid" || current.status === "refunding") &&
    total >= seen.total &&
    after.some((row) => row.origin === "provider" && row.needs_review === 0 && row.status === "succeeded")
  ) {
    // Refunded whole in the dashboard: the order is refunded as a whole cancel at Toss is (its unused lots leave as a refund).
    if (current.status === "paid") await lockPaidLotForRefund(db, current.id, now);
    await applyCancel(db, (await orderById(db, current.id)) ?? current, { paymentRef: current.payment_key ?? "", canceledTotal: total, whole: true }, now);
    applied = true;
  }
  if (applied) current = (await orderById(db, order.id)) ?? current;
  return { order: current, applied, adopted };
}

export type DodoDrive =
  | { state: "refunded" }
  | { state: "pending" }
  | { state: "busy" }
  | { state: "held"; reason: string }
  | { state: "refused"; reason: string };

/** Asks Dodo how the order's refunds stand and applies it (the webhook's refund events, the cron); no claim, nothing sent. */
export async function refreshDodoRefunds(db: D1Binding, provider: DodoProvider, order: OrderRow, now: number): Promise<DodoDrive> {
  const seen = await provider.refundsOf(order);
  if (!seen) return { state: "held", reason: "LOOKUP_FAILED" };
  // A send of ours whose answer was lost (a stale `sending` row, or one under review): the refund Dodo shows is its send.
  const adoptInto =
    (await rowsOf(db, order.id)).find(
      (row) => row.origin === "ours" && row.status === "sending" && row.refund_ref === null && (row.needs_review === 1 || (row.updated_at !== row.created_at && row.updated_at <= now - DODO_SENDING_STALE_MS)),
    ) ?? null;
  const after = await applySeenRefunds(db, order, seen, now, { adoptInto });
  if (after.applied) return { state: "refunded" };
  return after.order.status === "refunding" ? { state: "pending" } : { state: "held", reason: after.order.status.toUpperCase() };
}

/**
 * Drives the refund of a `refunding` Dodo order (the rules above): the buyer's 환불받기 and the account deletion (after the
 * lock), a payment's refund (an amount mismatch, a deleted account's payment) and the cron. Never two sends at once.
 */
export async function driveDodoRefund(db: D1Binding, provider: DodoProvider, orderId: string, now: number, reason: string): Promise<DodoDrive> {
  let order = await orderById(db, orderId);
  if (!order || order.provider !== "dodo") return { state: "held", reason: "NOT_DODO" };
  if (order.status !== "refunding") return order.status === "refunded" ? { state: "refunded" } : { state: "held", reason: "NOT_REFUNDING" };
  if (await otherKeys(db, provider, order.id)) return { state: "held", reason: "OTHER_KEYS" };
  const rows = await rowsOf(db, order.id);
  // A refusal no retry lifts, waiting for the operator: no call to Dodo (review S3).
  if (rows.some((row) => row.origin === "ours" && row.status === "failed" && row.needs_review === 1)) return { state: "held", reason: "REFUSED_FOR_REVIEW" };
  const { target, basis } = await targetOf(db, order, rows);
  const claimed = await claim(db, order, rows, basis, target, now);
  if (!claimed) {
    // Another caller holds the claim (a `sending` row not stale yet): it sends. Else a refund is in flight (ours sent, or one
    // made in the dashboard), done and not applied yet, or a lost send under review: ask Dodo how it stands.
    if (rows.some((row) => row.status === "sending" && row.needs_review === 0 && row.updated_at > now - DODO_SENDING_STALE_MS)) return { state: "busy" };
    return refreshDodoRefunds(db, provider, order, now);
  }
  const { row, takeover } = claimed;
  const seen = await provider.refundsOf(order);
  if (!seen) {
    await release(db, row, now);
    console.warn(JSON.stringify({ evt: "pay.dodo_refund_lookup_failed", orderId }));
    return { state: "held", reason: "LOOKUP_FAILED" };
  }
  const after = await applySeenRefunds(db, order, seen, now, { adoptInto: takeover ? row : null, own: row });
  order = after.order;
  if (after.adopted) return order.status === "refunding" ? { state: "pending" } : { state: "refunded" };
  if (order.status !== "refunding") {
    // Applied now or by another caller meanwhile; or a failure of ours Dodo reported put the reading back.
    await release(db, row, now);
    return after.applied || order.status === "refunded" ? { state: "refunded" } : { state: "refused", reason: "REFUND_FAILED" };
  }
  if (takeover) {
    // A send whose answer was lost, and Dodo shows no refund of ours: never sent again (design 5.6 rule 8). The operator looks.
    await db.prepare("UPDATE provider_refunds SET needs_review = 1, updated_at = ? WHERE id = ? AND status = 'sending'").bind(now, row.id).run();
    alert("pay.dodo_refund_send_unknown", { orderId, rowId: row.id });
    return { state: "held", reason: "SEND_UNKNOWN" };
  }

  const live = seen.refunds.filter((refund) => LIVE.has(refund.status));
  if (live.some((refund) => refund.amount === null || (refund.currency ?? seen.currency) !== row.currency_code)) {
    await release(db, row, now);
    return { state: "held", reason: "OTHER_CURRENCY" };
  }
  const total = live.reduce((sum, refund) => sum + (refund.amount ?? 0), 0);
  if (total > target) {
    await release(db, row, now);
    alert("pay.dodo_refund_over_target", { orderId, total, target });
    return { state: "held", reason: "OVER_TARGET" };
  }
  if (live.some((refund) => IN_FLIGHT.has(refund.status))) {
    await release(db, row, now);
    return { state: "pending" };
  }
  if (total === target) {
    await release(db, row, now);
    return { state: "held", reason: "NOTHING_TO_SEND" };
  }
  if (basis === "payment" && total > 0) {
    // Part of a payment we refund whole was refunded already (the dashboard): what is left is the operator's.
    await release(db, row, now);
    alert("pay.dodo_payment_refund_partly_done", { orderId, total, target });
    return { state: "held", reason: "PARTLY_REFUNDED" };
  }
  if (await db.prepare(`SELECT 1 AS x WHERE ${DISPUTED_SQL}`).bind(orderId).first()) {
    // A dispute opened while the order was waiting (e.g. the balance short): Dodo holds the money; nothing is sent (review S1).
    await release(db, row, now);
    console.warn(JSON.stringify({ evt: "pay.dodo_refund_disputed", orderId }));
    return { state: "held", reason: "DISPUTED" };
  }
  const send = target - total;
  const whole = total === 0 && send === seen.total;
  if (basis === "order") await db.prepare("UPDATE provider_refunds SET amount = ? WHERE id = ? AND status = 'sending'").bind(send, row.id).run();
  let answer: Awaited<ReturnType<DodoProvider["refund"]>>;
  try {
    answer = await provider.refund(order, whole ? null : send, reason, dodoRefundKey(row, order));
  } catch (error) {
    // No answer: the refund may have been made. The row stays `sending`; the caller that takes it over looks first.
    console.warn(JSON.stringify({ evt: "pay.dodo_refund_unknown", orderId, error: error instanceof Error ? error.name : typeof error }));
    return { state: "pending" };
  }
  if ("ref" in answer) {
    try {
      await db
        .prepare("UPDATE provider_refunds SET refund_ref = ?, status = ?, updated_at = ? WHERE id = ? AND status = 'sending'")
        .bind(answer.ref, answer.state === "done" ? "succeeded" : "pending", now, row.id)
        .run();
    } catch (error) {
      if (!isConstraintError(error)) throw error;
      console.warn(JSON.stringify({ evt: "pay.dodo_refund_ref_taken", orderId, refundRef: answer.ref }));
    }
    console.info(JSON.stringify({ evt: "pay.dodo_refund_sent", orderId, amount: send, state: answer.state }));
    if (answer.state === "done" && total + send === target) {
      const current = await orderById(db, orderId);
      if (current?.status === "refunding") {
        await applyCancel(db, current, { paymentRef: current.payment_key ?? "", canceledTotal: target, whole: target >= seen.total }, now);
      }
      return { state: "refunded" };
    }
    return { state: "pending" };
  }
  const code = answer.failed;
  await nextAttempt(db, orderId, now);
  if (IN_FLIGHT_AT_DODO.has(code)) {
    // A definite answer (nothing made by this send): the claim goes at once; the next look adopts what Dodo holds (review N7).
    await release(db, row, now);
    console.warn(JSON.stringify({ evt: "pay.dodo_refund_in_flight", orderId }));
    return { state: "pending" };
  }
  if (DODO_RETRY_LATER.has(code)) {
    // Tried again every run, but alerted at most once a day per refund row (coordinator 2026-12-09): the row stays `failed`,
    // its alerted_at the time it last alerted (migration 0031; re-review R2).
    const alertNow = (row.alerted_at ?? 0) <= now - DODO_RETRY_ALERT_EVERY_MS;
    if (alertNow) alert("pay.dodo_refund_refused", { orderId, code, basis });
    else console.warn(JSON.stringify({ evt: "pay.dodo_refund_refused_again", orderId, code }));
    await release(db, row, now, alertNow ? now : row.alerted_at);
    return { state: "held", reason: code };
  }
  alert("pay.dodo_refund_refused", { orderId, code, basis });
  if (DODO_REFUSED_FOR_GOOD.has(code) || basis === "payment") {
    await db.prepare("UPDATE provider_refunds SET status = 'failed', needs_review = 1, updated_at = ? WHERE id = ? AND status = 'sending'").bind(now, row.id).run();
    return { state: "held", reason: code };
  }
  await release(db, row, now);
  if (ALREADY_REFUNDED.has(code)) return { state: "held", reason: code };
  await revertRefund(db, orderId, now, { nextKey: false });
  return { state: "refused", reason: code };
}

export type DodoRefundOutcome =
  | { ok: true; amount: number; state: "refunded" | "refunding"; dodoCode?: string }
  | { ok: false; code: "NOT_REFUNDABLE" | "PAY_FAILED" | "PAY_PENDING" | "REFUND_AMOUNT_CHANGED"; dodoCode?: string };

/**
 * 환불받기 and the account deletion for a paid Dodo order (design 5.6, the same rules as Korean): what was never opened, all
 * of it or a set's unopened part (lockPaidLotForRefund, the amount from the order's price table), only the amount the buyer
 * confirmed (`expected`). Not for a payment under other keys, nor an order held for the operator (a dispute, a dashboard
 * refund under review). `refunded`: the ledger took it; `refunding`: sent and in flight at Dodo, or waiting for the cron
 * (`dodoCode`: why, when Dodo refused for now).
 */
export async function refundUnusedDodoOrder(
  db: D1Binding,
  provider: DodoProvider,
  input: { order: OrderRow; reason: string; now: number; expected?: number },
): Promise<DodoRefundOutcome> {
  const { order, reason, now, expected } = input;
  if (order.provider !== "dodo" || order.status !== "paid" || !order.payment_key) return { ok: false, code: "NOT_REFUNDABLE" };
  if (await otherKeys(db, provider, order.id)) return { ok: false, code: "NOT_REFUNDABLE" };
  if (await dodoOrderHeld(db, order.id)) return { ok: false, code: "NOT_REFUNDABLE" };
  const lock = await lockPaidLotForRefund(db, order.id, now);
  if (!lock) return { ok: false, code: "NOT_REFUNDABLE" };
  // What goes back now, as the buyer's screen showed it (ledger.ts entitlements `refundable`): the lock's amount less a
  // dashboard refund the operator chose to keep (runbook 13.2; review N9). Our own refunds are in the lock's amount already
  // (payments.canceled_amount).
  const kept = await db.prepare(`SELECT ${DODO_KEPT_REFUNDS_SQL("?")} AS n`).bind(order.id).first<{ n: number }>();
  const amount = Math.max(0, lock.amount - (kept?.n ?? 0));
  if (amount <= 0 || (expected !== undefined && amount !== expected)) {
    await revertRefund(db, order.id, now, { nextKey: false });
    if (amount <= 0) return { ok: false, code: "NOT_REFUNDABLE" };
    console.info(JSON.stringify({ evt: "pay.refund_amount_changed", orderId: order.id, expected, amount }));
    return { ok: false, code: "REFUND_AMOUNT_CHANGED" };
  }
  const driven = await driveDodoRefund(db, provider, order.id, now, reason);
  switch (driven.state) {
    case "refunded":
      return { ok: true, amount, state: "refunded" };
    case "pending":
      return { ok: true, amount, state: "refunding" };
    case "held":
      return { ok: true, amount, state: "refunding", dodoCode: driven.reason };
    case "busy":
      return { ok: false, code: "PAY_PENDING" };
    case "refused":
      return { ok: false, code: "PAY_FAILED", dodoCode: driven.reason };
  }
}
