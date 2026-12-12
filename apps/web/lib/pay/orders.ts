import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { isConstraintError } from "@/lib/db/sqlErrors";
import { randomId } from "@/lib/security/sign";
import { productById, type Product } from "./catalog";
import type { CurrencyCode } from "@/lib/intlPrice";
import { LOT_UNTOUCHED_SQL, ORDER_HELD_SQL, paidLotStatements, type LocaleScope } from "./ledger";
import type { Market, ProviderId } from "./price";
import { tossPaidRecord } from "./providers/toss";
import type { PaidRecord } from "./providers/types";
import { TossError, isPendingTossError, type TossClient, type TossPayment } from "./tossTypes";

/**
 * Orders and Toss confirmation (spec 5.2, 5.3). The amount always comes from the order row, which
 * came from the catalog. Toss is the source of truth: an unknown answer (409 processing, 5xx, none)
 * is settled by looking the payment up, never by guessing.
 */

export type OrderStatus = "created" | "confirming" | "paid" | "failed" | "refunding" | "refunded";

export interface OrderRow {
  id: string;
  user_id: string;
  product_id: string;
  /**
   * The amount in the smallest unit of `currency_code` (원 for KRW, cents for USD): the name is from before English sales
   * and stays (plan 2026-12-07 ruling R1, migration 0028). A sum or comparison across orders must group by currency_code or
   * keep to one currency (task 2.4 found none: lib/pay/currencyAudit.int.test.ts).
   */
  amount_krw: number;
  /** what amount_krw is counted in (migration 0028) */
  currency_code: CurrencyCode;
  /** who takes the payment: toss (Korean orders, and the English alternate), dodo, or play (the Android app) */
  provider: ProviderId;
  market: Market;
  /** the language the order belongs to: its lots open readings, and it is listed, in that language only (design 5.11) */
  locale: string;
  /** Dodo's checkout session id, else null */
  provider_ref: string | null;
  order_name: string;
  status: OrderStatus;
  return_to: string;
  withdrawal_ack_at: number;
  payment_key: string | null;
  fail_code: string | null;
  /** the cancel Idempotency-Key is cancel-<id>-<cancel_attempt> (Task 8) */
  cancel_attempt: number;
  created_at: number;
  updated_at: number;
}

/**
 * A new order at the catalog price. The id is 24 chars of [A-Za-z0-9_-], a valid Toss orderId (6–64).
 * `sale` (an English order, or one paid with Google Play): its price (price.ts priceFor), provider, market and locale; without
 * it the order is Korean, at the catalog's won through Toss, as before (migration 0028's defaults).
 */
export async function createOrder(
  db: D1Binding,
  input: { userId: string; product: Product; returnTo: string; now: number; sale?: { amount: number; currencyCode: CurrencyCode; provider: ProviderId; market: Market; locale: string } },
): Promise<OrderRow> {
  const sale = input.sale ?? { amount: input.product.krw, currencyCode: "KRW", provider: "toss", market: "kr", locale: "ko" };
  const row = await db
    .prepare(
      `INSERT INTO orders (id, user_id, product_id, amount_krw, order_name, status, return_to, withdrawal_ack_at, created_at, updated_at, currency_code, provider, market, locale)
       VALUES (?, ?, ?, ?, ?, 'created', ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    )
    .bind(
      randomId(18), input.userId, input.product.id, sale.amount, input.product.orderName, input.returnTo, input.now, input.now, input.now,
      sale.currencyCode, sale.provider, sale.market, sale.locale,
    )
    .first<OrderRow>();
  if (!row) throw new Error("order insert returned no row");
  return row;
}

export function orderById(db: D1Binding, id: string): Promise<OrderRow | null> {
  return db.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first<OrderRow>();
}

export function orderForUser(db: D1Binding, id: string, userId: string): Promise<OrderRow | null> {
  return db.prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?").bind(id, userId).first<OrderRow>();
}

async function setStatus(db: D1Binding, id: string, from: OrderStatus[], to: OrderStatus, now: number, failCode: string | null = null): Promise<void> {
  await db
    .prepare(`UPDATE orders SET status = ?, fail_code = ?, updated_at = ? WHERE id = ? AND status IN (${from.map(() => "?").join(", ")})`)
    .bind(to, failCode, now, id, ...from)
    .run();
}

/** The Toss payment is the one this order expects: DONE, same order, same amount. */
const matches = (order: OrderRow, payment: TossPayment) => payment.status === "DONE" && payment.orderId === order.id && payment.totalAmount === order.amount_krw;

/** Toss's answers when our API keys themselves are refused. */
const KEY_ERRORS = new Set(["UNAUTHORIZED_KEY", "INVALID_API_KEY", "INVALID_CLIENT_KEY", "INVALID_SECRET_KEY"]);
const KEY_REJECTED_MESSAGE = "결제 승인을 받지 못했어요. 돈은 빠져나가지 않았어요. 잠시 뒤 다시 시도해 주세요.";
/**
 * Toss's answers when this store itself may not take payments (set on Toss's side; the owner's live tries, 10/14):
 * not transient (a card company still reviewing the store), so another card or 간편결제, never "잠시 뒤" (F3).
 */
const MERCHANT_ERRORS = new Set(["NOT_AVAILABLE_PAYMENT_BY_MERCHANT"]);
const MERCHANT_REFUSED_MESSAGE = "이 결제 수단으로는 지금 결제할 수 없어요. 돈은 빠져나가지 않았어요. 다른 카드나 간편결제로 다시 해 보세요.";
/** A card decline in Toss's own words, with the way on (card companies still reviewing the store decline like this too). */
const OTHER_CARD = "다른 카드나 간편결제로 다시 해 보세요.";
const withOtherCard = (message: string) => (message.includes(OTHER_CARD) ? message : `${message.trim()} ${OTHER_CARD}`.trim());

/** The payment Toss has for this order, "none" when it has none, "unknown" when it could not be asked. */
async function lookUpByOrder(toss: TossClient, orderId: string): Promise<TossPayment | "none" | "unknown"> {
  try {
    return await toss.getPaymentByOrder(orderId);
  } catch (error) {
    return error instanceof TossError && error.code === "NOT_FOUND_PAYMENT" ? "none" : "unknown";
  }
}

export type MarkPaidResult = "paid" | "orphaned" | "already";

/** The order's account is not deleted (markPaid, and a Google Play purchase: playOrders.ts). */
export const LIVE_ACCOUNT = "EXISTS (SELECT 1 FROM users u WHERE u.id = orders.user_id AND u.deleted_at IS NULL)";

/**
 * Records a payment the provider approved (`paid`, providers/types.ts: a DONE Toss payment through tossPaidRecord) in one batch:
 * - the order becomes `paid`, or `refunding` with fail_code ACCOUNT_DELETED when its account was
 *   deleted meanwhile ("orphaned": Task 8 cancels the payment; nothing is granted);
 * - the payment row (UNIQUE payment_key and order_id);
 * - the paid lot and its grant, written only if the order became `paid`.
 * A second call (a repeated confirm, or the webhook first) breaks a UNIQUE key and changes nothing: "already", but only
 * when the payment row is there. Any other constraint failure (a migration missing, such as 0023 for a set's two lots)
 * rolled the whole batch back, so it is logged and thrown: a paid order is never left unrecorded as "already".
 */
export async function markPaid(db: D1Binding, order: OrderRow, paid: PaidRecord, now: number): Promise<MarkPaidResult> {
  if (!productById(order.product_id)) throw new Error(`unknown product ${order.product_id}`);
  // An amount means nothing in another currency (R1): such a payment is never recorded or granted; the operator looks.
  if (paid.currencyCode !== order.currency_code) {
    console.error(JSON.stringify({ evt: "pay.currency_mismatch", orderId: order.id, order: order.currency_code, paid: paid.currencyCode }));
    throw new Error(`currency mismatch on ${order.id}`);
  }
  const { mode } = paid;
  try {
    await db.batch([
      db
        .prepare(
          `UPDATE orders SET
             status = CASE WHEN ${LIVE_ACCOUNT} THEN 'paid' ELSE 'refunding' END,
             fail_code = CASE WHEN ${LIVE_ACCOUNT} THEN NULL ELSE 'ACCOUNT_DELETED' END,
             payment_key = ?, updated_at = ?
           WHERE id = ? AND status IN ('created', 'confirming', 'failed')`,
        )
        .bind(paid.paymentRef, now, order.id),
      db
        .prepare(
          "INSERT INTO payments (payment_key, order_id, method, total_amount, status, approved_at, receipt_url, mode, currency_code, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(paid.paymentRef, order.id, paid.method, paid.amount, paid.status, paid.approvedAt, paid.receiptUrl, mode, paid.currencyCode, now),
      ...paidLotStatements(db, { userId: order.user_id, orderId: order.id, productId: order.product_id, now }),
    ]);
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    if (await db.prepare("SELECT 1 AS x FROM payments WHERE order_id = ?").bind(order.id).first()) return "already";
    console.error(JSON.stringify({ evt: "pay.mark_paid_failed", orderId: order.id, mode, message: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
  const after = await orderById(db, order.id);
  if (after?.status === "refunding") {
    console.warn(JSON.stringify({ evt: "pay.paid_for_deleted_account", orderId: order.id, mode }));
    return "orphaned";
  }
  console.info(JSON.stringify({ evt: "pay.paid", orderId: order.id, mode }));
  return "paid";
}

/** Shown when a payment arrives for an account deleted in the meantime. */
export const ORPHAN_MESSAGE = "탈퇴한 계정이라 이 결제는 바로 취소돼요. 청구된 금액은 카드사를 거쳐 환불돼요.";
/** Shown for an order the account deletion closed before it was paid (eraseDeletedAccount): nothing was charged. */
export const CLOSED_BY_DELETION_MESSAGE = "탈퇴한 계정의 주문이라 결제하지 않았어요. 청구된 금액은 없어요.";

/**
 * `orphaned`: this very call recorded a payment for a deleted account; the caller cancels it (Task 8).
 * A repeat (a reload of the success page) only gets the message: the Cron Trigger retries the cancel.
 */
export type ConfirmOutcome = { ok: true; order: OrderRow } | { ok: false; code: "PAY_FAILED" | "PAY_PENDING" | "BAD_REQUEST"; message?: string; orphaned?: boolean };

async function outcomeOfPaid(db: D1Binding, toss: TossClient, order: OrderRow, payment: TossPayment, now: number): Promise<ConfirmOutcome> {
  const result = await markPaid(db, order, tossPaidRecord(payment, toss.mode), now);
  const current = (await orderById(db, order.id)) ?? order;
  if (result === "orphaned" || current.fail_code === "ACCOUNT_DELETED") return { ok: false, code: "PAY_FAILED", message: ORPHAN_MESSAGE, orphaned: result === "orphaned" };
  return { ok: true, order: current };
}

/** The successUrl's confirm (spec 5.3): amount check, one claim per order, Toss confirm, then markPaid. */
export async function confirmOrder(db: D1Binding, toss: TossClient, input: { order: OrderRow; paymentKey: string; amount: number; now: number }): Promise<ConfirmOutcome> {
  const { order, paymentKey, amount, now } = input;
  if (order.fail_code === "ACCOUNT_DELETED") {
    // Closed by the deletion before Toss confirmed anything: never confirmed, so nothing was charged.
    if (order.status === "failed") return { ok: false, code: "PAY_FAILED", message: CLOSED_BY_DELETION_MESSAGE };
    // Orphaned by an earlier call: its cancel was sent then, and the Cron Trigger retries it.
    return { ok: false, code: "PAY_FAILED", message: ORPHAN_MESSAGE };
  }
  if (order.status === "paid" || order.status === "refunding" || order.status === "refunded") return { ok: true, order };
  if (order.status === "failed") return { ok: false, code: "PAY_FAILED" };
  if (amount !== order.amount_krw) {
    // Nothing changes: anyone holding the order id could send a wrong amount, and the buyer's own
    // confirm must still go through. Toss lets an unconfirmed payment expire, so nothing is charged.
    console.warn(JSON.stringify({ evt: "pay.amount_mismatch", orderId: order.id }));
    return { ok: false, code: "BAD_REQUEST" };
  }
  // Toss confirms Toss orders only (R11): another provider's order is never claimed nor sent to toss.confirm.
  if (order.provider !== "toss") return { ok: false, code: "BAD_REQUEST" };
  // One confirm per order: a double tap or a reload finds the order already claimed.
  const claimed = await db
    .prepare("UPDATE orders SET status = 'confirming', payment_key = ?, updated_at = ? WHERE id = ? AND status = 'created' RETURNING id")
    .bind(paymentKey, now, order.id)
    .first();
  if (!claimed) {
    const current = await orderById(db, order.id);
    if (current?.status === "paid") return { ok: true, order: current };
    return { ok: false, code: current?.status === "failed" ? "PAY_FAILED" : "PAY_PENDING" };
  }
  let payment: TossPayment;
  try {
    payment = await toss.confirm({ paymentKey, orderId: order.id, amount: order.amount_krw });
  } catch (error) {
    if (isPendingTossError(error)) {
      // 409 processing, 5xx or no answer: the payment may have gone through. The order stays
      // `confirming`; the success page asks again and reconcileConfirming() looks it up.
      console.warn(JSON.stringify({ evt: "pay.confirm_unknown", orderId: order.id, code: error instanceof TossError ? error.code : "UNKNOWN", message: error instanceof TossError ? error.message : String(error) }));
      return { ok: false, code: "PAY_PENDING" };
    }
    const refusal = error as TossError;
    if (refusal.status === 401 || KEY_ERRORS.has(refusal.code)) {
      // Our keys were refused (a wrong or mismatched secret key): nothing here can confirm the payment,
      // and Toss lets an unconfirmed one expire. Waiting would only keep the buyer staring at a spinner.
      console.error(JSON.stringify({ evt: "pay.key_rejected", orderId: order.id, status: refusal.status, code: refusal.code, message: refusal.message }));
      await setStatus(db, order.id, ["confirming"], "failed", now, refusal.code);
      return { ok: false, code: "PAY_FAILED", message: KEY_REJECTED_MESSAGE };
    }
    if (MERCHANT_ERRORS.has(refusal.code)) {
      // Toss refused the store, not this payment: no confirm can pass and the lookup is refused as well,
      // so waiting would leave the order at 확인 중 for good. An unconfirmed payment expires uncharged.
      console.error(JSON.stringify({ evt: "pay.merchant_refused", orderId: order.id, status: refusal.status, code: refusal.code, message: refusal.message }));
      await setStatus(db, order.id, ["confirming"], "failed", now, refusal.code);
      return { ok: false, code: "PAY_FAILED", message: MERCHANT_REFUSED_MESSAGE };
    }
    // A definite answer (a decline, ALREADY_PROCESSED_PAYMENT, …): look the payment up before deciding.
    const found = await lookUpByOrder(toss, order.id);
    if (found === "unknown") {
      console.warn(JSON.stringify({ evt: "pay.confirm_lookup_unknown", orderId: order.id, status: refusal.status, code: refusal.code, message: refusal.message }));
      return { ok: false, code: "PAY_PENDING" };
    }
    if (found !== "none" && matches(order, found)) return outcomeOfPaid(db, toss, order, found, now);
    if (found === "none") {
      // Toss holds no payment for this order: the paymentKey was not its own (a forged or stray one,
      // or a decline Toss keeps nothing for). The order goes back to its buyer as it was.
      await db
        .prepare("UPDATE orders SET status = 'created', payment_key = NULL, updated_at = ? WHERE id = ? AND status = 'confirming' AND payment_key = ?")
        .bind(now, order.id, paymentKey)
        .run();
      console.info(JSON.stringify({ evt: "pay.confirm_refused", orderId: order.id, code: refusal.code, message: refusal.message }));
      return { ok: false, code: "PAY_FAILED", message: withOtherCard(refusal.message) };
    }
    await setStatus(db, order.id, ["confirming"], "failed", now, refusal.code);
    console.info(JSON.stringify({ evt: "pay.confirm_declined", orderId: order.id, code: refusal.code, message: refusal.message }));
    return { ok: false, code: "PAY_FAILED", message: withOtherCard(refusal.message) };
  }
  if (!matches(order, payment)) {
    await setStatus(db, order.id, ["confirming"], "failed", now, `UNEXPECTED_${payment.status}`);
    console.error(JSON.stringify({ evt: "pay.confirm_mismatch", orderId: order.id, status: payment.status }));
    return { ok: false, code: "PAY_FAILED" };
  }
  return outcomeOfPaid(db, toss, order, payment, now);
}

/** How long a `confirming` order waits before we ask Toss what became of it. */
export const RECONCILE_AFTER_MS = 30_000;
/** After this, a payment Toss has not approved never will be: its 10-minute confirm window is over. */
export const STALE_CONFIRM_MS = 15 * 60_000;
/** Toss confirms a payment only within 10 minutes of the buyer's authentication (which came before our claim). */
export const CONFIRM_WINDOW_MS = 10 * 60_000;

/**
 * A `confirming` order whose confirm answer was lost or unknown: Toss decides.
 * - IN_PROGRESS (authenticated, never confirmed) within CONFIRM_WINDOW_MS of our claim → our confirm
 *   never arrived: it is sent once more under the same Idempotency-Key (confirm-<orderId>; Toss
 *   replays the first answer if it did), and its answer is used as below.
 * - DONE → paid (or orphaned, for a deleted account).
 * - ABORTED, EXPIRED, CANCELED → failed.
 * - Not found, or still not done, after STALE_CONFIRM_MS → failed; before that it keeps waiting.
 * `force` skips the RECONCILE_AFTER_MS wait (account deletion). `confirmAgain: false` never sends the
 * confirm again (account deletion: it waits for the payment instead of charging an account it closes).
 */
export async function reconcileConfirming(
  db: D1Binding,
  toss: TossClient,
  order: OrderRow,
  now: number,
  options: { force?: boolean; confirmAgain?: boolean } = {},
): Promise<OrderRow> {
  if (order.status !== "confirming" || order.provider !== "toss") return order;
  if (!options.force && now - order.updated_at < RECONCILE_AFTER_MS) return order;
  let found = await lookUpByOrder(toss, order.id);
  if (found === "unknown") return order;
  const again = options.confirmAgain !== false && now - order.updated_at < CONFIRM_WINDOW_MS;
  if (again && found !== "none" && found.status === "IN_PROGRESS" && found.paymentKey === order.payment_key) {
    const authenticated = found;
    found = await toss.confirm({ paymentKey: authenticated.paymentKey, orderId: order.id, amount: order.amount_krw }).catch(() => authenticated);
  }
  if (found !== "none" && matches(order, found)) await markPaid(db, order, tossPaidRecord(found, toss.mode), now);
  else if (found !== "none" && ["ABORTED", "EXPIRED", "CANCELED"].includes(found.status)) await setStatus(db, order.id, ["confirming"], "failed", now, found.status);
  else if (now - order.updated_at >= STALE_CONFIRM_MS) await setStatus(db, order.id, ["confirming"], "failed", now, found === "none" ? "NOT_FOUND_PAYMENT" : `UNCONFIRMED_${found.status}`);
  return (await orderById(db, order.id)) ?? order;
}

export interface OrderListItem {
  orderId: string;
  productId: string;
  amount: number;
  status: OrderStatus;
  createdAt: number;
  receiptUrl: string | null;
  method: string | null;
  /** paid, with a reading never opened: the 환불받기 button (a set with one opened: the other's part) */
  refundable: boolean;
  /** paid and opened (or being opened) */
  opened: boolean;
  /** the readings of it opened or being opened (a set's names which of its two) */
  openedProducts: string[];
  /** refunded so far, in 원 (Toss's cancelled amount): 일부 환불 while the order is still paid */
  refunded: number;
  /** how it was paid: Google Play in the Android app (payments.mode 'play'; refunds go through Google), else the order's provider (Toss, or Dodo for an English one) */
  provider: ProviderId;
  /**
   * paid and used up with no reading delivered: its client left while it was written once more than
   * MAX_RESTORES allows (lib/pay/ledger.ts releaseUnlock), so it was never "opened" (F2-b). A purchase
   * past MAX_BEGAN_RESTORES is not one: it got its units back and only opens no more (L-1)
   */
  unfinished: boolean;
  /** what `amount` and `refunded` count in: only on an order made in another language than Korean (plan 2026-12-07 task 2.13) */
  currencyCode?: CurrencyCode;
  /** held for the operator (an open dispute, or a dashboard refund under review: ledger.ts ORDER_HELD_SQL), so the button refunds nothing; only on an order made in another language than Korean (plan 2026-12-07 task 7.4) */
  held?: boolean;
}

/** A lot (aliased `lot`) none of whose openings was delivered or is under way. */
const NOTHING_DELIVERED_SQL = (lot: string) =>
  `NOT EXISTS (SELECT 1 FROM ledger g JOIN unlocks u ON u.id = g.unlock_id WHERE g.lot_id = ${lot}.id AND g.kind = 'reserve' AND u.status IN ('reserved', 'delivered'))`;

/** An active lot (aliased `e`) of order `o` that is used up (units_left 0), with `delivered` true or false. */
const EMPTY_LOT = (delivered: boolean) =>
  `e.order_id = o.id AND e.status = 'active' AND e.units_left = 0 AND ${delivered ? "NOT " : ""}${NOTHING_DELIVERED_SQL("e")}`;

/**
 * 결제 내역: the user's orders that reached Toss, newest first, one row per order (a set holds two lots): `refundable`
 * while a lot of it is untouched (LOT_UNTOUCHED_SQL; a set with one opened refunds the other's part), `opened` once any
 * of its readings was delivered or is being opened (`openedProducts` names them), `unfinished` when one was used up with
 * nothing delivered and none was opened, `refunded` what Toss cancelled so far (a set's part while it stays paid).
 * `locale` (plan 2026-12-07 task 2.9): only the orders made in that language; `all` for every one. Korean callers pass nothing.
 */
export async function orderHistory(db: D1Binding, userId: string, limit = 50, locale: LocaleScope = "ko"): Promise<OrderListItem[]> {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.product_id, o.amount_krw, o.status, o.created_at, o.locale, o.currency_code, o.provider, p.receipt_url, p.method, p.mode, COALESCE(p.canceled_amount, 0) AS refunded,
              EXISTS (SELECT 1 FROM credit_lots l WHERE l.order_id = o.id AND ${LOT_UNTOUCHED_SQL("l")}) AS untouched,
              (SELECT GROUP_CONCAT(COALESCE(e.product_id, ''), ' ') FROM credit_lots e WHERE ${EMPTY_LOT(true)}) AS opened,
              EXISTS (SELECT 1 FROM credit_lots e WHERE ${EMPTY_LOT(false)}) AS undelivered,
              ${ORDER_HELD_SQL("o.id")} AS held
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.user_id = ? AND o.status IN ('confirming', 'paid', 'refunding', 'refunded') AND (? = 'all' OR o.locale = ?)
       ORDER BY o.created_at DESC LIMIT ?`,
    )
    .bind(userId, locale, locale, limit)
    .all<{
      id: string; product_id: string; amount_krw: number; status: OrderStatus; created_at: number; locale: string; currency_code: CurrencyCode; provider: ProviderId;
      receipt_url: string | null; method: string | null; mode: string | null;
      refunded: number; untouched: number; opened: string | null; undelivered: number; held: number;
    }>();
  return results.map((row) => {
    const paid = row.status === "paid";
    const openedProducts = paid && row.opened ? row.opened.split(" ") : [];
    const opened = openedProducts.length > 0;
    return {
      orderId: row.id,
      productId: row.product_id,
      amount: row.amount_krw,
      status: row.status,
      createdAt: row.created_at,
      receiptUrl: row.receipt_url,
      method: row.method,
      refundable: paid && Boolean(row.untouched),
      opened,
      openedProducts,
      refunded: row.refunded,
      unfinished: paid && !opened && Boolean(row.undelivered),
      provider: row.mode === "play" ? "play" : row.provider,
      ...(row.locale === "ko" ? {} : { currencyCode: row.currency_code, held: Boolean(row.held) }),
    };
  });
}
