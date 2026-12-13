import "server-only";
import type { D1Binding, D1Statement } from "@/lib/db/d1";
import { isConstraintError } from "@/lib/db/sqlErrors";
import { randomId } from "@/lib/security/sign";
import type { CurrencyCode } from "@/lib/intlPrice";
import { GIFT_DAYS, GIFT_PRODUCT, SET_PRODUCT_ID, lotProducts, productById, refundAmount } from "./catalog";
import type { PayKeyMode } from "./mode";
import { unitPrice } from "./price";

export { GIFT_DAYS };

/**
 * Which language's purchases a request sees (design 5.11, plan 2026-12-07 task 2.9): an order's lots open readings, and it is
 * listed, in its own language only (orders.locale, migration 0028); a lot without an order (the signup gift) is Korean.
 * `all`: every language (account deletion, the cron).
 */
export type LocaleScope = "ko" | "en" | "all";

/** The `?locale=` of an account route (plan 2026-12-07 task 2.13): Korean without one, English with `en`; null for anything else. */
export function localeQuery(value: string | null): "ko" | "en" | null {
  return value === null || value === "ko" ? "ko" : value === "en" ? "en" : null;
}

/** A reading's single price in the currency of its order (design 3.3): refundAmount's `unit`. */
const unitIn = (currencyCode: string | null | undefined) => (id: string) => unitPrice(id, (currencyCode ?? "KRW") as CurrencyCode);

/**
 * The one ledger for what opens a full reading (spec 5.4): purchases and the signup gift.
 *
 * - Every lot is one opening: a paid lot per order, earmarked for its product, and a free lot for
 *   the signup gift, which opens one standard tarot reading (GIFT_PRODUCT) and nothing else.
 * - Opening a reading reserves one whole lot (an unlock). The reservation is then either spent,
 *   when the reading is delivered, or restored when it fails.
 * - Every movement is a ledger row with a UNIQUE idempotency key. Every multi-step change is one
 *   D1 batch, so a retry or a crash never moves an opening twice.
 * - Nothing is reserved or spent for a deleted account (users.deleted_at).
 * - Lot invariant (tested): units_left = grant - reserve + restore - refund - expire. A lot holds one
 *   unit; one written before 2026-10-08 may hold 10 (the old count per reading), and still opens once.
 */

/** credit_lots.currency: a purchase, or the signup gift. */
export type Currency = "paid" | "free";
export type LedgerKind = "grant" | "reserve" | "spend" | "restore" | "refund" | "expire";

export interface Lot {
  id: string;
  user_id: string;
  currency: Currency;
  source: "order" | "gift" | "admin";
  order_id: string | null;
  product_id: string | null;
  units_total: number;
  units_left: number;
  status: "active" | "refunding" | "refunded" | "expired" | "revoked";
  expires_at: number | null;
  created_at: number;
}

export type Allocation = [lotId: string, units: number];

/** How long an unlock holds its lot: the 240 s generation budget plus margin. Then a sweep returns it. */
export const RESERVATION_MS = 6 * 60 * 1000;

/** SEC-02: a lot gets its units back after its client left at most this many times; after that leaving uses it up. */
export const MAX_RESTORES = 3;

/**
 * L-1: a lot opens again after at most this many openings the model began writing (its cost was recorded)
 * and that never finished, left openings included. Past it reserveUnlock refuses it (`capped`), so it costs
 * no more model calls; it always got its units back (a failure on our side never uses a purchase, terms
 * 제7조), so it stays unused and, unless it was left or a premium part was written, refundable. A failure
 * before the model began (it cost nothing, a provider outage included) and a lapsed reservation (the
 * sweep) never count.
 */
export const MAX_BEGAN_RESTORES = 10;

/**
 * SEC-02: the restore of an opening the client left after the model began answering. The lot can open
 * again, but the purchase is no longer refundable: its reading was (partly) written and paid for.
 */
const LEFT_RESTORE = "restore-left:";
/**
 * L-2: the restore of a premium opening that had written a part (unlocks.part_written, or a reservation
 * taken for part 2 or later). The lot can open again to finish it, but the purchase is no longer
 * refundable, like a delivered one. Not counted toward MAX_RESTORES: the client did not leave.
 */
const PART_RESTORE = "restore-part:";
/**
 * L-1: the restore of an opening that failed on the server after the model began writing. Counted toward
 * MAX_BEGAN_RESTORES; still refundable, since the failure was ours.
 */
const BEGAN_RESTORE = "restore-began:";
/** L-1 and L-2: the same for a premium opening that had written a part: counted, and no longer refundable. */
const PART_BEGAN_RESTORE = "restore-part-began:";
const marked = (...markers: string[]) => markers.map((marker) => `idem_key LIKE '${marker}%'`).join(" OR ");
/**
 * True for a lot (aliased `lot`) that is not refundable any more: given back after its client left, or
 * after a part of its premium reading was written (L-2).
 */
export const LEFT_SQL = (lot: string) =>
  `EXISTS (SELECT 1 FROM ledger WHERE lot_id = ${lot}.id AND (${marked(LEFT_RESTORE, PART_RESTORE, PART_BEGAN_RESTORE)}))`;

/**
 * True for a paid lot (aliased `lot`) that is untouched, and so refundable: active, holding all it was granted, and never
 * given back after its client left or a part was written. A purchase refunds its untouched lots: a set's two while neither
 * reading was opened, or the unopened one's part once the other was opened or is being opened (owner 2026-11-10; the amount
 * is catalog.ts refundAmount, never the client's).
 */
export const LOT_UNTOUCHED_SQL = (lot: string) =>
  `(${lot}.status = 'active' AND ${lot}.units_left = ${lot}.units_total AND NOT ${LEFT_SQL(lot)})`;

/**
 * True while the order `order` (an SQL expression) is held for the operator (plan 2026-12-07 tasks 4.3, 4.4; design B7, 5.6):
 * an open dispute (opened, challenged, or expired, whose meaning leans against us), or a refund made in the provider's
 * dashboard that needs review. Its unused lots stay in place (never revoked) but open nothing (reserveUnlock) and are not
 * refunded by the button or the account deletion (dodoRefunds.ts); readings already delivered stay readable. The hold is
 * read from those rows, so it lifts by itself once the dispute is won or cancelled or the review flag is cleared (runbook).
 * Only provider payments other than Toss's and Play's have such rows: a Korean order is never held.
 */
export const ORDER_HELD_SQL = (order: string) =>
  `(EXISTS (SELECT 1 FROM disputes hd WHERE hd.order_id = ${order} AND hd.status IN ('opened', 'challenged', 'expired'))
    OR EXISTS (SELECT 1 FROM provider_refunds hr WHERE hr.order_id = ${order} AND hr.needs_review = 1))`;

/** What a new lot holds: one opening. */
const ONE_OPENING = 1;

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_MS = 9 * 60 * 60 * 1000;

/** The last moment of the KST day `days` days after `now` (received 10-01 → usable through 12-30). */
export function giftExpiry(now: number, days: number = GIFT_DAYS): number {
  const startOfToday = Math.floor((now + KST_MS) / DAY_MS) * DAY_MS - KST_MS;
  return startOfToday + (days + 1) * DAY_MS - 1;
}

// ---- ledger rows ----

interface Entry {
  userId: string;
  currency: Currency;
  kind: LedgerKind;
  units: number;
  lotId: string;
  unlockId?: string | null;
  orderId?: string | null;
  idem: string;
  now: number;
}

const COLUMNS = "(user_id, currency, kind, units, lot_id, unlock_id, order_id, idem_key, created_at)";
const values = (e: Entry) => [e.userId, e.currency, e.kind, e.units, e.lotId, e.unlockId ?? null, e.orderId ?? null, e.idem, e.now];

function ledgerRow(db: D1Binding, e: Entry): D1Statement {
  return db.prepare(`INSERT INTO ledger ${COLUMNS} VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values(e));
}

const RESERVED = "EXISTS (SELECT 1 FROM unlocks WHERE id = ? AND status = 'reserved')";
const USER_LIVE = "EXISTS (SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL)";

// ---- grants ----

export interface NewLot {
  id: string;
  userId: string;
  currency: Currency;
  source: Lot["source"];
  orderId: string | null;
  productId: string | null;
  units: number;
  expiresAt: number | null;
}

export function grantStatements(db: D1Binding, lot: NewLot, now: number): D1Statement[] {
  return [
    db
      .prepare(
        `INSERT INTO credit_lots (id, user_id, currency, source, order_id, product_id, units_total, units_left, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(lot.id, lot.userId, lot.currency, lot.source, lot.orderId, lot.productId, lot.units, lot.units, lot.expiresAt, now),
    ledgerRow(db, { userId: lot.userId, currency: lot.currency, kind: "grant", units: lot.units, lotId: lot.id, orderId: lot.orderId, idem: `grant:${lot.id}`, now }),
  ];
}

/**
 * The signup gift, one free standard tarot reading, once per Kakao or Google account (gift_claims
 * outlives the account by a year). The claim, the lot and its ledger row are one batch: a failure
 * leaves no claim behind, so the next login tries again (minor 5). False when it was given before.
 */
export async function grantSignupGift(db: D1Binding, input: { userId: string; kakaoKey: string; now: number }): Promise<boolean> {
  const claimed = await db.prepare("SELECT 1 AS x FROM gift_claims WHERE kakao_key = ?").bind(input.kakaoKey).first();
  if (claimed) return false;
  const lot: NewLot = {
    id: `lot_${randomId(12)}`,
    userId: input.userId,
    currency: "free",
    source: "gift",
    orderId: null,
    productId: GIFT_PRODUCT,
    units: ONE_OPENING,
    expiresAt: giftExpiry(input.now),
  };
  try {
    await db.batch([
      db.prepare("INSERT INTO gift_claims (kakao_key, claimed_at) VALUES (?, ?)").bind(input.kakaoKey, input.now),
      ...grantStatements(db, lot, input.now),
    ]);
    return true;
  } catch (error) {
    if (isConstraintError(error)) return false;
    throw error;
  }
}

/**
 * The paid lots an order grants, one opening of each reading its product opens (lotProducts: the product
 * itself, or each reading of a set), written only while the order is `paid` (markPaid sets it in the same
 * batch, and leaves a deleted account's order unpaid). Their ids come from the order id (and the reading,
 * for a set), and UNIQUE(order_id, product_id) holds too (0023), so each can exist only once.
 */
export function paidLotStatements(db: D1Binding, input: { userId: string; orderId: string; productId: string; now: number }): D1Statement[] {
  const product = productById(input.productId);
  const readings = product ? lotProducts(product) : [input.productId];
  const PAID = "EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'paid')";
  return readings.flatMap((productId) => {
    const id = readings.length === 1 ? `lot_${input.orderId}` : `lot_${input.orderId}_${productId}`;
    return [
      db
        .prepare(
          `INSERT INTO credit_lots (id, user_id, currency, source, order_id, product_id, units_total, units_left, expires_at, created_at)
           SELECT ?, ?, 'paid', 'order', ?, ?, ?, ?, NULL, ? WHERE ${PAID}`,
        )
        .bind(id, input.userId, input.orderId, productId, ONE_OPENING, ONE_OPENING, input.now, input.orderId),
      db
        .prepare(`INSERT INTO ledger ${COLUMNS} SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${PAID}`)
        .bind(...values({ userId: input.userId, currency: "paid", kind: "grant", units: ONE_OPENING, lotId: id, orderId: input.orderId, idem: `grant:${id}`, now: input.now }), input.orderId),
    ];
  });
}

// ---- reserve, deliver, release ----

export function reserveStatements(
  db: D1Binding,
  input: { unlockId: string; userId: string; productId: string; currency: Currency; allocations: Allocation[]; now: number; partSeq?: number },
): D1Statement[] {
  const { unlockId, userId, productId, currency, allocations, now, partSeq = 0 } = input;
  return [
    db
      .prepare(
        `INSERT INTO unlocks (id, user_id, product_id, currency, allocations, status, reserved_until, created_at, part_seq)
         VALUES (?, ?, ?, ?, ?, 'reserved', ?, ?, ?)`,
      )
      .bind(unlockId, userId, productId, currency, JSON.stringify(allocations), now + RESERVATION_MS, now, partSeq),
    ...allocations.flatMap(([lotId, units]) => [
      // A lot that is no longer active, or whose account was deleted, becomes -1, which the CHECK
      // rejects: the whole batch rolls back.
      db
        .prepare(
          `UPDATE credit_lots SET units_left = CASE
             WHEN status = 'active' AND EXISTS (SELECT 1 FROM users u WHERE u.id = credit_lots.user_id AND u.deleted_at IS NULL)
             THEN units_left - ? ELSE -1 END
           WHERE id = ?`,
        )
        .bind(units, lotId),
      ledgerRow(db, { userId, currency, kind: "reserve", units, lotId, unlockId, idem: `reserve:${unlockId}:${lotId}`, now }),
    ]),
  ];
}

/** `capped`: the only lots that could open it are past MAX_BEGAN_RESTORES (L-1), the first of them `lotId`. */
/** `mode`: the payments.mode of the lot taken (null for a lot without a payment: the signup gift), for the paid verdict (R10). */
export type ReserveResult = { ok: true; unlockId: string; allocations: Allocation[]; mode: string | null } | { ok: false; capped?: true; lotId?: string };

/**
 * Holds one whole lot of `currency` for opening `productId` (one purchase, or the signup gift, never
 * parts of two): lots earmarked for the product first, a single purchase's before a set's (a set opened
 * later still refunds whole), then the ones that expire soonest. A lot
 * changed meanwhile (spent elsewhere, refunded, expired, account deleted) fails the CHECK and rolls
 * the reservation back; one retry from a fresh read, then nothing to open with.
 * - The signup gift (`free`) opens a standard tarot reading only (GIFT_PRODUCT), whatever its lot
 *   says: a gift lot from before 2026-10-08 names no product.
 * - A lot bought with an order counts only when its payment was made under `payMode`, this deploy's
 *   Toss keys (mode.ts payKeyMode): test payments never pay for live readings; null takes none of them.
 *   A Google Play payment (`play`, the Android app) counts under any keys, none included: Google vouched for it.
 *   `modes` (mode.ts backedModes): the whole list of payment modes that count here, this deploy's Dodo mode among them
 *   (plan 2026-12-07 task 2.12); without it, `payMode` and `play` as before.
 * - `locale` (plan 2026-12-07 task 2.9): a lot bought with an order counts only when the order was made in this language;
 *   a lot without an order (the signup gift) only for `ko`. Korean callers pass nothing.
 * - A lot of an order held for the operator (ORDER_HELD_SQL: a dispute, a dashboard refund under review) is never taken.
 * - `earmarked` (premium readings, P5) takes only lots bought for `productId` itself.
 * - `partSeq` (premium readings): the part this reservation is taken for (extendUnlock).
 */
export async function reserveUnlock(
  db: D1Binding,
  input: {
    userId: string;
    productId: string;
    currency: Currency;
    now: number;
    payMode: PayKeyMode | null;
    modes?: readonly string[];
    locale?: "ko" | "en";
    earmarked?: boolean;
    partSeq?: number;
  },
): Promise<ReserveResult> {
  const { userId, productId, currency, now, payMode, earmarked = false, partSeq, locale = "ko" } = input;
  const modes = (input.modes ?? [payMode, "play"]).filter((mode): mode is string => mode !== null);
  const modeMarks = modes.map(() => "?").join(", ");
  if (currency === "free" && productId !== GIFT_PRODUCT) return { ok: false };
  // Premium readings open only from lots bought for them: a lot for any standard reading
  // (product_id NULL) must never open a 7,900원 product.
  const scope = earmarked ? "product_id = ?" : "(product_id IS NULL OR product_id = ?)";
  await sweepUser(db, userId, now);
  for (let attempt = 0; attempt < 2; attempt++) {
    const { results } = await db
      .prepare(
        `SELECT id, units_left, (SELECT COUNT(*) FROM ledger WHERE lot_id = credit_lots.id AND (${marked(LEFT_RESTORE, BEGAN_RESTORE, PART_BEGAN_RESTORE)})) AS began_restores,
           (SELECT p.mode FROM payments p WHERE p.order_id = credit_lots.order_id) AS mode
         FROM credit_lots
         WHERE user_id = ? AND currency = ? AND status = 'active' AND units_left > 0
           AND (expires_at IS NULL OR expires_at > ?) AND ${scope}
           AND (order_id IS NULL OR EXISTS (SELECT 1 FROM payments p WHERE p.order_id = credit_lots.order_id AND p.mode IN (${modeMarks || "NULL"})))
           AND (CASE WHEN order_id IS NULL THEN ? = 'ko' ELSE EXISTS (SELECT 1 FROM orders o WHERE o.id = credit_lots.order_id AND o.locale = ?) END)
           AND (order_id IS NULL OR NOT ${ORDER_HELD_SQL("credit_lots.order_id")})
         ORDER BY product_id IS NULL,
           EXISTS (SELECT 1 FROM orders o WHERE o.id = credit_lots.order_id AND o.product_id IS NOT credit_lots.product_id),
           expires_at IS NULL, expires_at, created_at`,
      )
      .bind(userId, currency, now, productId, ...modes, locale, locale)
      .all<{ id: string; units_left: number; began_restores: number; mode: string | null }>();
    const whole = results.find((lot) => lot.began_restores < MAX_BEGAN_RESTORES);
    if (!whole) return results[0] ? { ok: false, capped: true, lotId: results[0].id } : { ok: false };
    const allocations: Allocation[] = [[whole.id, whole.units_left]];
    const unlockId = `ul_${randomId(12)}`;
    try {
      await db.batch(reserveStatements(db, { unlockId, userId, productId, currency, allocations, now, partSeq }));
      return { ok: true, unlockId, allocations, mode: whole.mode };
    } catch (error) {
      if (!isConstraintError(error)) throw error;
    }
  }
  return { ok: false };
}

interface UnlockRow {
  id: string;
  user_id: string;
  currency: Currency;
  allocations: string;
  status: "reserved" | "delivered" | "released";
  part_seq: number;
  part_written: number;
}

const unlockRow = (db: D1Binding, id: string) =>
  db.prepare("SELECT id, user_id, currency, allocations, status, part_seq, part_written FROM unlocks WHERE id = ?").bind(id).first<UnlockRow>();

const allocationsOf = (row: UnlockRow) => JSON.parse(row.allocations) as Allocation[];

/**
 * Spends a reservation once the reading is saved; `before` (the reading's INSERT) runs in the same
 * batch. "lost" means nothing was spent: the reservation had already been released (it outlived
 * RESERVATION_MS), or the account was deleted. After a release the reading is still saved and the
 * user keeps the lot: a slow generation never costs twice.
 */
export async function deliverUnlock(
  db: D1Binding,
  input: { unlockId: string; readingId: string; now: number; before?: D1Statement[] },
): Promise<"delivered" | "lost"> {
  const unlock = await unlockRow(db, input.unlockId);
  if (!unlock) throw new Error("unknown unlock");
  const results = await db.batch([
    ...(input.before ?? []),
    ...allocationsOf(unlock).map(([lotId, units]) =>
      db
        .prepare(`INSERT INTO ledger ${COLUMNS} SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${RESERVED} AND ${USER_LIVE}`)
        .bind(
          ...values({ userId: unlock.user_id, currency: unlock.currency, kind: "spend", units, lotId, unlockId: unlock.id, idem: `spend:${unlock.id}:${lotId}`, now: input.now }),
          unlock.id,
          unlock.user_id,
        ),
    ),
    db
      .prepare(`UPDATE unlocks SET status = 'delivered', reading_id = ?, settled_at = ? WHERE id = ? AND status = 'reserved' AND ${USER_LIVE}`)
      .bind(input.readingId, input.now, unlock.id, unlock.user_id),
  ]);
  return results[results.length - 1]?.meta?.changes === 1 ? "delivered" : "lost";
}

/**
 * Returns a reservation's units to their lots (failed generation, or a lapsed reservation). Idempotent; false
 * when it was not reserved. Units go back only into a lot that is still active: one that expired,
 * or was revoked because its payment was cancelled, keeps nothing (minor 1). A gift whose last day
 * ended while it was held (opened just before midnight, failed after) keeps the rest of the KST day
 * it comes back on, so a failed reading never costs it.
 * SEC-02: `left`: the client left after the model began answering; the units come back the same way,
 * but the purchase is no longer refundable (LEFT_SQL), and only MAX_RESTORES times per lot: after
 * that the unlock is released and its units stay used. A server failure or a lapsed reservation (the
 * sweep) never counts toward MAX_RESTORES, and gives the units back unless L-1 below. L-2: a premium reservation that had
 * written a part gives its units back as PART_RESTORE: no longer refundable.
 * L-1: `began`: the server failed after the model began writing (its cost was recorded). The units come
 * back all the same, as BEGAN_RESTORE (PART_BEGAN_RESTORE after a premium part); reserveUnlock counts
 * them and opens the lot no more past MAX_BEGAN_RESTORES.
 */
export async function releaseUnlock(db: D1Binding, input: { unlockId: string; now: number; left?: boolean; began?: boolean }): Promise<boolean> {
  const unlock = await unlockRow(db, input.unlockId);
  if (!unlock || unlock.status !== "reserved") return false;
  const caps = input.left ? [`(SELECT COUNT(*) FROM ledger WHERE lot_id = ? AND ${marked(LEFT_RESTORE)}) < ${MAX_RESTORES}`] : [];
  const restorable = [RESERVED, ...caps].join(" AND ");
  const restorableArgs = (lotId: string) => [unlock.id, ...caps.map(() => lotId)];
  const part = unlock.part_written || unlock.part_seq > 1;
  const marker = input.left ? LEFT_RESTORE : input.began ? (part ? PART_BEGAN_RESTORE : BEGAN_RESTORE) : part ? PART_RESTORE : "restore:";
  const allocations = allocationsOf(unlock);
  const results = await db.batch([
    ...allocations.flatMap(([lotId, units]) => [
      db
        .prepare(`UPDATE credit_lots SET expires_at = ? WHERE id = ? AND currency = 'free' AND status = 'active' AND expires_at <= ? AND ${restorable}`)
        .bind(giftExpiry(input.now, 0), lotId, input.now, ...restorableArgs(lotId)),
      db.prepare(`UPDATE credit_lots SET units_left = units_left + ? WHERE id = ? AND status = 'active' AND ${restorable}`).bind(units, lotId, ...restorableArgs(lotId)),
      db
        .prepare(`INSERT INTO ledger ${COLUMNS} SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${restorable} AND EXISTS (SELECT 1 FROM credit_lots WHERE id = ? AND status = 'active')`)
        .bind(
          ...values({ userId: unlock.user_id, currency: unlock.currency, kind: "restore", units, lotId, unlockId: unlock.id, idem: `${marker}${unlock.id}:${lotId}`, now: input.now }),
          ...restorableArgs(lotId),
          lotId,
        ),
    ]),
    db.prepare("UPDATE unlocks SET status = 'released', settled_at = ? WHERE id = ? AND status = 'reserved'").bind(input.now, unlock.id),
  ]);
  const released = results[results.length - 1]?.meta?.changes === 1;
  // Released, but a lot still active got nothing back: the left cap (SEC-02) kept it used.
  if (released && input.left) {
    for (const [i, [lotId]] of allocations.entries()) {
      if (results[i * 3 + 1]?.meta?.changes === 1) continue;
      const lot = await db.prepare("SELECT status FROM credit_lots WHERE id = ?").bind(lotId).first<{ status: string }>();
      if (lot?.status === "active") console.warn(JSON.stringify({ evt: "ledger.restore_capped", unlockId: unlock.id, lotId, left: Boolean(input.left) }));
    }
  }
  return released;
}

/** The payments.mode of the lot a reservation holds (null for the signup gift or an unknown id): R10's verdict on a resumed reading. */
export async function unlockLotMode(db: D1Binding, unlockId: string): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT p.mode FROM unlocks u JOIN credit_lots l ON l.id = json_extract(u.allocations, '$[0][0]') JOIN payments p ON p.order_id = l.order_id
       WHERE u.id = ?`,
    )
    .bind(unlockId)
    .first<{ mode: string }>();
  return row?.mode ?? null;
}

/**
 * Pushes a live reservation's expiry to now + RESERVATION_MS, for a reading written over several
 * requests (P5 parts). Only this user's reservation, only while it is still reserved and not yet
 * expired (an expired one may already be swept back). False otherwise: the caller reserves again.
 * With `parts` (a resume token's part count) it also claims the next part, in the same UPDATE: only
 * while part_seq equals `parts`, which it then bumps, so one token runs its next part once (SEC-02).
 * Either way a part of the reading was written (after a part, or a token holding one), so it marks
 * part_written: giving the reservation back from then on keeps the purchase from being refunded (L-2).
 */
export async function extendUnlock(db: D1Binding, input: { unlockId: string; userId: string; now: number; parts?: number }): Promise<boolean> {
  const claim = input.parts !== undefined;
  const result = await db
    .prepare(
      `UPDATE unlocks SET reserved_until = ?, part_written = 1${claim ? ", part_seq = part_seq + 1" : ""}
       WHERE id = ? AND user_id = ? AND status = 'reserved' AND reserved_until > ?${claim ? " AND part_seq = ?" : ""}`,
    )
    .bind(input.now + RESERVATION_MS, input.unlockId, input.userId, input.now, ...(claim ? [input.parts] : []))
    .run();
  return result.meta?.changes === 1;
}

// ---- sweeps, expiry, forfeits ----

/** Takes what is left in a lot out of use (expiry, account deletion), with its ledger row, only if the lot did not change meanwhile. */
export function forfeitStatements(db: D1Binding, lot: Lot, status: "expired" | "revoked", now: number): D1Statement[] {
  return [
    db
      .prepare(
        `INSERT INTO ledger ${COLUMNS} SELECT ?, ?, 'expire', ?, ?, NULL, ?, ?, ?
         WHERE EXISTS (SELECT 1 FROM credit_lots WHERE id = ? AND units_left = ?)`,
      )
      .bind(lot.user_id, lot.currency, lot.units_left, lot.id, lot.order_id, `expire:${lot.id}:${now}:${lot.units_left}`, now, lot.id, lot.units_left),
    db.prepare("UPDATE credit_lots SET units_left = 0, status = ? WHERE id = ? AND units_left = ?").bind(status, lot.id, lot.units_left),
  ];
}

const EXPIRED_LOTS = "status = 'active' AND expires_at IS NOT NULL AND expires_at <= ? AND units_left > 0";

/** Releases this user's reservations older than RESERVATION_MS and expires their lots past expiry. */
export async function sweepUser(db: D1Binding, userId: string, now: number): Promise<void> {
  const stale = await db.prepare("SELECT id FROM unlocks WHERE user_id = ? AND status = 'reserved' AND reserved_until < ?").bind(userId, now).all<{ id: string }>();
  for (const { id } of stale.results) await releaseUnlock(db, { unlockId: id, now });
  const expired = await db.prepare(`SELECT * FROM credit_lots WHERE user_id = ? AND ${EXPIRED_LOTS}`).bind(userId, now).all<Lot>();
  for (const lot of expired.results) await db.batch(forfeitStatements(db, lot, "expired", now));
}

/** The same sweep over every account, at most `limit` of each per run (the Cron Trigger, Task 13). */
export async function sweepStale(db: D1Binding, now: number, limit = 100): Promise<{ released: number; expired: number }> {
  const stale = await db.prepare("SELECT id FROM unlocks WHERE status = 'reserved' AND reserved_until < ? ORDER BY reserved_until LIMIT ?").bind(now, limit).all<{ id: string }>();
  let released = 0;
  for (const { id } of stale.results) if (await releaseUnlock(db, { unlockId: id, now })) released++;
  const lots = await db.prepare(`SELECT * FROM credit_lots WHERE ${EXPIRED_LOTS} ORDER BY expires_at LIMIT ?`).bind(now, limit).all<Lot>();
  for (const lot of lots.results) await db.batch(forfeitStatements(db, lot, "expired", now));
  return { released, expired: lots.results.length };
}

// ---- refunds ----

/** A refund lock: the lots taken out of use for it (every untouched lot of the order) and what to cancel, in 원. */
export interface RefundLock {
  lots: Lot[];
  amount: number;
}

/**
 * The readings an order keeps: its lots neither untouched nor refunded (opened, being opened, given back after a cut-off).
 * Its untouched lots and what it keeps change only together (a lot moves between the two), so the lock's count of untouched
 * lots also pins what it keeps.
 */
const KEPT_WHERE = (order: string) => `k.order_id = ${order} AND k.status NOT IN ('refunding', 'refunded') AND NOT ${LOT_UNTOUCHED_SQL("k")}`;

/**
 * Marks a paid order `refunding` and takes its untouched lots out of use, in one batch (M1), and says what to cancel: the
 * order's price less the single price of each reading it keeps and less what was refunded before (catalog refundAmount;
 * owner 2026-11-10: a set with one reading opened refunds the other's part, 4,000 or 11,000원). The batch locks only while
 * the order is paid, exactly the lots read here are its untouched ones, and nothing was refunded meanwhile, so the amount
 * always matches the lots locked: a reading opened, opening or given back in between leaves everything as it was. Each
 * statement checks the other's condition, so nobody can open a locked reading while its payment is being cancelled; a
 * reading kept stays in use. Then every lot expected must have been locked, or the lock is put back (logged). Null when the
 * order is not paid or holds nothing refundable.
 */
export async function lockPaidLotForRefund(db: D1Binding, orderId: string, now: number): Promise<RefundLock | null> {
  const order = await db
    .prepare("SELECT o.amount_krw, o.currency_code, COALESCE(p.canceled_amount, 0) AS refunded FROM orders o LEFT JOIN payments p ON p.order_id = o.id WHERE o.id = ? AND o.status = 'paid'")
    .bind(orderId)
    .first<{ amount_krw: number; currency_code: string; refunded: number }>();
  if (!order) return null;
  const { results: untouched } = await db.prepare(`SELECT id FROM credit_lots c WHERE c.order_id = ? AND ${LOT_UNTOUCHED_SQL("c")}`).bind(orderId).all<{ id: string }>();
  const { results: kept } = await db
    .prepare(`SELECT COALESCE(k.product_id, '') AS product_id FROM credit_lots k WHERE ${KEPT_WHERE("?")}`)
    .bind(orderId)
    .all<{ product_id: string }>();
  const ids = untouched.map((lot) => lot.id);
  const amount = refundAmount(order.amount_krw, kept.map((lot) => lot.product_id), order.refunded, unitIn(order.currency_code));
  if (ids.length === 0 || amount <= 0) return null;
  const marks = ids.map(() => "?").join(", ");
  const [locking, locked] = await db.batch([
    db
      .prepare(
        `UPDATE orders SET status = 'refunding', updated_at = ? WHERE id = ? AND status = 'paid'
           AND (SELECT COUNT(*) FROM credit_lots c WHERE c.order_id = orders.id AND ${LOT_UNTOUCHED_SQL("c")}) = ?
           AND (SELECT COUNT(*) FROM credit_lots c WHERE c.order_id = orders.id AND c.id IN (${marks}) AND ${LOT_UNTOUCHED_SQL("c")}) = ?
           AND COALESCE((SELECT p.canceled_amount FROM payments p WHERE p.order_id = orders.id), 0) = ?`,
      )
      .bind(now, orderId, ids.length, ...ids, ids.length, order.refunded),
    db
      .prepare(
        `UPDATE credit_lots SET units_left = 0, status = 'refunding'
         WHERE order_id = ? AND id IN (${marks}) AND ${LOT_UNTOUCHED_SQL("credit_lots")}
           AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'refunding' AND updated_at = ?)
         RETURNING *`,
      )
      .bind(orderId, ...ids, orderId, now),
  ]);
  const lots = (locked?.results ?? []) as unknown as Lot[];
  const changes: [number, number] = [locking?.meta?.changes ?? 0, lots.length];
  if (changes[0] === 1 && changes[1] === ids.length) return { lots, amount };
  if (changes[0] === 1 || changes[1] !== 0) {
    // The order was marked but not every lot read as untouched was locked (or the reverse): never cancel an amount for a
    // reading still in use. Put the lock back; the buyer tries again.
    console.error(JSON.stringify({ evt: "pay.refund_lock_mismatch", orderId, expected: ids.length, changes }));
    if (changes[0] === 1) await revertRefund(db, orderId, now, { nextKey: false });
  }
  return null;
}

/**
 * Puts a `refunding` order and its lot back in use, in one batch: Toss still shows the payment DONE.
 * `nextKey`: the order moves to its next cancel attempt, so the next refund sends a new Idempotency-Key (Toss replays an old
 * key's first answer for 15 days). Only after Toss refused the cancel: when its answer was lost (or nothing was sent) the key
 * stays, so a retry that meets the first request still at Toss is answered once, never cancelled twice. An order without a
 * lot (a deleted account's payment, Task 7) is never put back. False when nothing changed.
 */
export async function revertRefund(db: D1Binding, orderId: string, now: number, { nextKey }: { nextKey: boolean }): Promise<boolean> {
  const [, order] = await db.batch([
    db
      .prepare(
        `UPDATE credit_lots SET units_left = units_total, status = 'active'
         WHERE order_id = ? AND status = 'refunding' AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'refunding')`,
      )
      .bind(orderId, orderId),
    db
      .prepare(
        `UPDATE orders SET status = 'paid', cancel_attempt = cancel_attempt + ?, updated_at = ?
         WHERE id = ? AND status = 'refunding' AND EXISTS (SELECT 1 FROM credit_lots WHERE order_id = ? AND status = 'active')`,
      )
      .bind(nextKey ? 1 : 0, now, orderId, orderId),
  ]);
  return order?.meta?.changes === 1;
}

export function refundingLot(db: D1Binding, orderId: string): Promise<Lot | null> {
  return db.prepare("SELECT * FROM credit_lots WHERE order_id = ? AND status = 'refunding'").bind(orderId).first<Lot>();
}

/**
 * What Toss holds cancelled in all for this order once the refund in flight lands: its price less the single price of each
 * reading it keeps (catalog refundAmount). While the order is `refunding`, every lot not locked for the refund (nor refunded
 * before) is kept, whatever happens to it meanwhile (a reading being opened that fails and comes back is still kept for this
 * refund), and no lot can be locked or refunded (a lock needs a paid order). So it never moves during a refund, does not
 * depend on what was cancelled before, and the buyer's call, a retry, the webhook and the cron all expect the same.
 */
export async function refundTarget(db: D1Binding, order: { id: string; amount_krw: number; currency_code?: string }): Promise<number> {
  const { results } = await db
    .prepare("SELECT COALESCE(product_id, '') AS product_id FROM credit_lots WHERE order_id = ? AND status NOT IN ('refunding', 'refunded')")
    .bind(order.id)
    .all<{ product_id: string }>();
  return refundAmount(order.amount_krw, results.map((lot) => lot.product_id), 0, unitIn(order.currency_code));
}

/**
 * The final state of an order's lot locked for its refund, and its ledger row (the whole grant leaves
 * as a refund). Both read the lot as it is in D1, so applying a cancellation twice (the webhook and the
 * buyer's own refund) books it once, and a lot locked after the caller read the order is still booked.
 */
export function refundedLotStatements(db: D1Binding, orderId: string, now: number): D1Statement[] {
  return [
    db
      .prepare(
        `INSERT INTO ledger ${COLUMNS}
         SELECT user_id, currency, 'refund', units_total, id, NULL, order_id, 'refund:' || id, ? FROM credit_lots
         WHERE order_id = ? AND status = 'refunding'`,
      )
      .bind(now, orderId),
    db.prepare("UPDATE credit_lots SET status = 'refunded' WHERE order_id = ? AND status = 'refunding'").bind(orderId),
  ];
}

/** A payment cancelled while its reading was open or opening (the Toss dashboard): the lot leaves use for good. */
export function revokeLotStatement(db: D1Binding, orderId: string): D1Statement {
  return db.prepare("UPDATE credit_lots SET status = 'revoked' WHERE order_id = ? AND status = 'active'").bind(orderId);
}

// ---- summary ----

/** A reading being opened right now: reserved, not yet delivered or released. A paid one names its order. */
export interface Opening {
  productId: string;
  currency: "paid" | "gift";
  orderId: string | null;
}

/**
 * The signup gift: `unused` while it can open a reading, until `expiresAt` (ms; null without a last
 * day); `used` once spent or being spent; null when there is none (never given, expired, taken out).
 */
export type GiftState = { status: "unused"; expiresAt: number | null } | { status: "used" } | null;

/**
 * Why a purchase that can be opened refunds nothing now: `left` (given back after its client left, or after a part of its
 * premium reading was written: LEFT_SQL), `refunding` (its order is being refunded: a set's other part in flight),
 * `refunded` (unopened, but what Toss cancelled of the payment already covers it), `other` (anything else).
 */
export type NoRefund = "left" | "refunding" | "refunded" | "other";

/**
 * A Dodo dashboard refund of part of the order the operator chose to keep (runbook 13.2): Dodo returned it already, so
 * 환불받기 sends only the rest (dodoRefunds.ts) and shows that rest (Stage 4 review N9). Only Dodo orders have such rows
 * (provider_refunds): 0 for every Korean order.
 */
export const DODO_KEPT_REFUNDS_SQL = (orderId: string) =>
  `COALESCE((SELECT SUM(kr.amount) FROM provider_refunds kr WHERE kr.order_id = ${orderId} AND kr.origin = 'provider' AND kr.needs_review = 0 AND kr.status IN ('succeeded', 'pending', 'review')), 0)`;

/** What a user holds to open readings with. */
export interface Entitlements {
  gift: GiftState;
  /**
   * paid readings bought and not opened yet (a reading being opened is in `opening` instead);
   * `paidAt`: when the payment was recorded (its lot's created_at), where the refund window starts;
   * `refundable`: what 환불받기 on its order returns now, in the order's currency (원, or cents for a dollar order; catalog
   * refundAmount, the window aside): a set's whole
   * price while neither reading was opened, the unopened one's part once the other was opened or is being opened (owner
   * 2026-11-10). 0 once it was given back after its client left, or after a part of its premium reading was written
   * (LEFT_SQL), or while its order is being refunded: it can be opened but not refunded, by 환불받기 or by account deletion;
   * `noRefund` (only with 0): why. `otherRefunded`: one reading of a set whose other reading was refunded (not opened).
   * `currencyCode`: what `refundable` counts in, only on a purchase made in another language than Korean (an English order
   * is dollars through Dodo or won through Toss, plan 2026-12-07 task 10.1); a Korean one is always 원 and carries none
   */
  unused: Array<{ orderId: string; productId: string; paidAt: number; refundable: number; noRefund?: NoRefund; set?: true; otherRefunded?: true; currencyCode?: CurrencyCode }>;
  /** readings being opened, oldest first */
  opening: Opening[];
}

/**
 * `locale` (plan 2026-12-07 task 2.9): only what was bought in that language (a lot or opening without an order, the signup
 * gift, is Korean); `all` for every language (account deletion). Korean callers pass nothing.
 */
export async function entitlements(db: D1Binding, userId: string, now: number, locale: LocaleScope = "ko"): Promise<Entitlements> {
  const inScope = (orderLocale: string | null) => locale === "all" || (orderLocale ?? "ko") === locale;
  await sweepUser(db, userId, now);
  // A paid reservation holds one whole lot (reserveUnlock), so its lot has nothing left for `unused`.
  const reservations = await db
    .prepare(
      `SELECT u.product_id, u.currency,
         CASE WHEN u.currency = 'paid' THEN (SELECT l.order_id FROM credit_lots l WHERE l.id = json_extract(u.allocations, '$[0][0]')) END AS order_id,
         CASE WHEN u.currency = 'paid' THEN (SELECT o.locale FROM credit_lots l JOIN orders o ON o.id = l.order_id WHERE l.id = json_extract(u.allocations, '$[0][0]')) END AS order_locale
       FROM unlocks u WHERE u.user_id = ? AND u.status = 'reserved'
       ORDER BY u.created_at, u.rowid`,
    )
    .bind(userId)
    .all<{ product_id: string; currency: Currency; order_id: string | null; order_locale: string | null }>();
  // Every lot that can still open something, and every gift lot (a spent one says the gift was used).
  const { results: every } = await db
    .prepare(
      `SELECT l.currency, l.order_id, l.product_id, l.units_left, l.expires_at, l.created_at,
         (o.status = 'paid' AND ${LOT_UNTOUCHED_SQL("l")}) AS untouched, o.product_id AS order_product, o.amount_krw AS order_krw,
         o.currency_code AS order_currency, o.locale AS order_locale,
         o.status AS order_status, ${LEFT_SQL("l")} AS cut_off,
         EXISTS (SELECT 1 FROM credit_lots r WHERE r.order_id = l.order_id AND r.id <> l.id AND r.status = 'refunded') AS other_refunded,
         COALESCE(p.canceled_amount, 0) + ${DODO_KEPT_REFUNDS_SQL("l.order_id")} AS refunded,
         (SELECT GROUP_CONCAT(COALESCE(k.product_id, ''), ' ') FROM credit_lots k WHERE ${KEPT_WHERE("l.order_id")}) AS kept
       FROM credit_lots l LEFT JOIN orders o ON o.id = l.order_id LEFT JOIN payments p ON p.order_id = l.order_id
       WHERE l.user_id = ? AND l.status = 'active' AND (l.currency = 'free' OR (l.units_left > 0 AND (l.expires_at IS NULL OR l.expires_at > ?)))
       ORDER BY l.created_at`,
    )
    .bind(userId, now)
    .all<
      Pick<Lot, "currency" | "order_id" | "product_id" | "units_left" | "expires_at" | "created_at"> & {
        untouched: number | null; order_product: string | null; order_krw: number | null; order_currency: string | null; order_locale: string | null; order_status: string | null; cut_off: number;
        other_refunded: number; refunded: number; kept: string | null;
      }
    >();
  const results = every.filter((lot) => inScope(lot.order_locale));
  const refundable = (lot: (typeof results)[number]) =>
    lot.untouched && lot.order_krw !== null ? refundAmount(lot.order_krw, lot.kept ? lot.kept.split(" ") : [], lot.refunded, unitIn(lot.order_currency)) : 0;
  const noRefund = (lot: (typeof results)[number]): NoRefund =>
    lot.cut_off ? "left" : lot.order_status === "refunding" ? "refunding" : lot.untouched && lot.refunded > 0 ? "refunded" : "other";
  const usable = (lot: (typeof results)[number]) => lot.units_left > 0 && (lot.expires_at === null || lot.expires_at > now);
  const gifts = results.filter((lot) => lot.currency === "free");
  const left = gifts.filter(usable);
  const expiries = left.map((lot) => lot.expires_at).filter((at): at is number => at !== null);
  const gift: GiftState =
    left.length > 0
      ? { status: "unused", expiresAt: expiries.length ? Math.min(...expiries) : null }
      : gifts.some((lot) => lot.units_left === 0)
        ? { status: "used" }
        : null;
  return {
    gift,
    unused: results
      .filter((lot) => usable(lot) && lot.currency === "paid" && lot.order_id !== null && lot.product_id !== null)
      .map((lot) => {
        const amount = refundable(lot);
        const set = lot.order_product === SET_PRODUCT_ID;
        return {
          orderId: lot.order_id!, productId: lot.product_id!, paidAt: lot.created_at, refundable: amount,
          ...(amount > 0 ? {} : { noRefund: noRefund(lot) }),
          // one reading of a set: refunded whole with the other while neither is opened, else its own part
          ...(set ? { set: true as const } : {}),
          ...(set && lot.other_refunded ? { otherRefunded: true as const } : {}),
          ...(lot.order_locale !== null && lot.order_locale !== "ko" && (lot.order_currency === "KRW" || lot.order_currency === "USD") ? { currencyCode: lot.order_currency } : {}),
        };
      }),
    opening: reservations.results.filter((row) => inScope(row.order_locale)).map((row) => ({
      productId: row.product_id,
      currency: row.currency === "paid" ? "paid" : "gift",
      orderId: row.currency === "paid" ? (row.order_id ?? null) : null,
    })),
  };
}
