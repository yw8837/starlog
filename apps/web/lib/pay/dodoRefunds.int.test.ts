import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { dodoSale, testDodo } from "@/lib/testing/dodoSales";
import { seedUser } from "@/lib/testing/sales";
import { DODO_REFUND_REASON, DODO_RETRY_ALERT_EVERY_MS, DODO_SENDING_STALE_MS, dodoOrderHeld, driveDodoRefund, refundUnusedDodoOrder } from "./dodoRefunds";
import { entitlements, lockPaidLotForRefund } from "./ledger";
import { orderById } from "./orders";
import { DodoError } from "./providers/dodoClient";
import { mockDodo } from "./providers/dodoMock";

/**
 * Dodo refunds: claim, look, then send (plan 2026-12-07 task 4.2; design 5.6 rules 1–8, R5) over the in-memory Dodo
 * (nothing sent anywhere). The mock's createRefund is spied on, so every refund Dodo was asked for is counted.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");
const NY = "newyear-2027";
const MATCH = "match";

let db: D1Binding;
const dodo = testDodo("dodo_test");

beforeEach(async () => {
  mockDodo.reset();
  db = migratedTestD1();
  await seedUser(db);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const sends = () => vi.spyOn(mockDodo, "createRefund");
const rows = (orderId: string) =>
  db
    .prepare("SELECT refund_ref, amount, currency_code, basis, status, origin, needs_review FROM provider_refunds WHERE order_id = ? ORDER BY created_at, id")
    .bind(orderId)
    .all()
    .then((r) => r.results);
const statusOf = async (orderId: string) => (await orderById(db, orderId))!.status;
const lotStatuses = (orderId: string) =>
  db.prepare("SELECT status FROM credit_lots WHERE order_id = ? ORDER BY product_id").bind(orderId).all<{ status: string }>().then((r) => r.results.map((l) => l.status));
const alerts = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map(([line]) => JSON.parse(String(line)).evt as string);
const refundOf = (orderId: string, now: number, expected?: number) =>
  orderById(db, orderId).then((order) => refundUnusedDodoOrder(db, dodo, { order: order!, reason: DODO_REFUND_REASON.buyer, now, ...(expected === undefined ? {} : { expected }) }));

describe("refundUnusedDodoOrder", () => {
  it("USD single 399: sends the whole payment once, the order refunded, its lot refunded", async () => {
    const { order, paymentId } = await dodoSale(db, dodo, { productId: "tarot", now: NOW });
    const spy = sends();
    expect(await refundOf(order.id, NOW + 10, 399)).toEqual({ ok: true, amount: 399, state: "refunded" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toMatchObject({ paymentId, part: undefined });
    expect(await statusOf(order.id)).toBe("refunded");
    expect(await lotStatuses(order.id)).toEqual(["refunded"]);
    expect(await rows(order.id)).toEqual([{ refund_ref: expect.any(String), amount: 399, currency_code: "USD", basis: "order", status: "succeeded", origin: "ours", needs_review: 0 }]);
    expect(await db.prepare("SELECT status, canceled_amount FROM payments WHERE order_id = ?").bind(order.id).first()).toEqual({ status: "CANCELED", canceled_amount: 399 });
  });

  it("set 700 (신년 opened) and set 1000 (궁합 opened): the unopened part, in cents, the order paid again for the kept reading", async () => {
    for (const [opened, part] of [[NY, 700], [MATCH, 1000]] as const) {
      const { order } = await dodoSale(db, dodo, { productId: "set-2027", now: NOW, opened: [opened] });
      const spy = sends();
      expect(await refundOf(order.id, NOW + 10, part)).toEqual({ ok: true, amount: part, state: "refunded" });
      expect(spy.mock.calls.at(-1)![0]).toMatchObject({ part: { amount: part, currency: "USD" } });
      expect(await orderById(db, order.id)).toMatchObject({ status: "paid", cancel_attempt: 2 });
      expect(await db.prepare("SELECT canceled_amount FROM payments WHERE order_id = ?").bind(order.id).first()).toEqual({ canceled_amount: part });
      spy.mockRestore();
    }
  });

  it("a retry after a successful 700-cent part sends no second 700", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "set-2027", now: NOW, opened: [NY] });
    expect(await refundOf(order.id, NOW + 10, 700)).toMatchObject({ ok: true, state: "refunded" });
    const spy = sends();
    expect(await refundOf(order.id, NOW + 20, 700)).toEqual({ ok: false, code: "NOT_REFUNDABLE" });
    expect(await driveDodoRefund(db, dodo, order.id, NOW + 30, DODO_REFUND_REASON.buyer)).toEqual({ state: "held", reason: "NOT_REFUNDING" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("another amount than the buyer confirmed: nothing sent, the lock put back (REFUND_AMOUNT_CHANGED)", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "set-2027", now: NOW, opened: [NY] });
    const spy = sends();
    expect(await refundOf(order.id, NOW + 10, 1999)).toEqual({ ok: false, code: "REFUND_AMOUNT_CHANGED" });
    expect(spy).not.toHaveBeenCalled();
    expect(await statusOf(order.id)).toBe("paid");
  });

  it("after the operator kept a dashboard partial of 100: the preview and the answer say 299, only 299 is sent; the old 399 is refused (review N9)", async () => {
    const { order, paymentId } = await dodoSale(db, dodo, { productId: "tarot", now: NOW });
    const ref = mockDodo.dashboardRefund(paymentId, 100);
    await db
      .prepare(
        `INSERT INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review, created_at, updated_at)
         VALUES ('pr_kept', ?, 'dodo', ?, ?, 100, 'USD', 'order', 'succeeded', 'provider', 0, ?, ?)`,
      )
      .bind(ref, order.id, paymentId, NOW + 1, NOW + 1)
      .run();
    // The buyer's screen is told 299 before confirming (GET /api/me → entitlements `refundable`), as the answer says.
    expect((await entitlements(db, "u_1", NOW + 5, "en")).unused).toEqual([expect.objectContaining({ orderId: order.id, refundable: 299 })]);
    const spy = sends();
    expect(await refundOf(order.id, NOW + 6, 399)).toEqual({ ok: false, code: "REFUND_AMOUNT_CHANGED" });
    expect(spy).not.toHaveBeenCalled();
    expect(await statusOf(order.id)).toBe("paid");
    expect(await refundOf(order.id, NOW + 10, 299)).toEqual({ ok: true, amount: 299, state: "refunded" });
    expect(spy.mock.calls[0]![0]).toMatchObject({ part: { amount: 299, currency: "USD" } });
    expect(await statusOf(order.id)).toBe("refunded");
  });

  it("a payment under other Dodo keys is never sent to Dodo", async () => {
    const { order } = await dodoSale(db, testDodo("dodo_live"), { productId: "tarot", now: NOW });
    const spy = sends();
    expect(await refundOf(order.id, NOW + 10)).toEqual({ ok: false, code: "NOT_REFUNDABLE" });
    expect(spy).not.toHaveBeenCalled();
    expect(await statusOf(order.id)).toBe("paid");
  });
});

describe("driveDodoRefund (design 5.6)", () => {
  async function locked(productId: "tarot" | "set-2027" = "tarot", opened: string[] = []) {
    const sale = await dodoSale(db, dodo, { productId, now: NOW, opened });
    expect(await lockPaidLotForRefund(db, sale.order.id, NOW + 5)).not.toBeNull();
    return sale;
  }
  const drive = (orderId: string, now = NOW + 10) => driveDodoRefund(db, dodo, orderId, now, DODO_REFUND_REASON.buyer);

  it("two calls at once send once (rule 2)", async () => {
    const { order } = await locked();
    const spy = sends();
    await Promise.all([drive(order.id), drive(order.id)]);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await statusOf(order.id)).toBe("refunded");
    expect(await rows(order.id)).toEqual([expect.objectContaining({ origin: "ours", status: "succeeded" })]);
  });

  it("nothing refunded yet → sends the amount; the row `pending` with Dodo's refund id (rule 5)", async () => {
    const { order } = await locked();
    mockDodo.refundsStartAs("pending");
    expect(await drive(order.id)).toEqual({ state: "pending" });
    expect(await rows(order.id)).toEqual([{ refund_ref: expect.stringMatching(/^ref_mock_/), amount: 399, currency_code: "USD", basis: "order", status: "pending", origin: "ours", needs_review: 0 }]);
    expect(await statusOf(order.id)).toBe("refunding");
  });

  it("the target already refunded at Dodo → sends nothing, our claim removed, the ledger applied (rule 4)", async () => {
    const { order, paymentId } = await locked();
    mockDodo.dashboardRefund(paymentId);
    const spy = sends();
    expect(await drive(order.id)).toEqual({ state: "refunded" });
    expect(spy).not.toHaveBeenCalled();
    expect(await rows(order.id)).toEqual([expect.objectContaining({ origin: "provider", status: "succeeded", amount: 399 })]);
    expect(await statusOf(order.id)).toBe("refunded");
    expect(await lotStatuses(order.id)).toEqual(["refunded"]);
  });

  it("one in flight at Dodo → sends nothing, waits (rule 4)", async () => {
    const { order, paymentId } = await locked();
    mockDodo.dashboardRefund(paymentId, undefined, "pending");
    const spy = sends();
    expect(await drive(order.id)).toEqual({ state: "pending" });
    expect(spy).not.toHaveBeenCalled();
    expect(await statusOf(order.id)).toBe("refunding");
  });

  it("more than the target at Dodo → sends nothing, the claim removed, an alert (rule 6)", async () => {
    const { order, paymentId } = await locked("set-2027", [NY]);
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.dashboardRefund(paymentId, 1000);
    const spy = sends();
    expect(await drive(order.id)).toEqual({ state: "held", reason: "OVER_TARGET" });
    expect(spy).not.toHaveBeenCalled();
    expect(alerts(alert)).toContain("pay.dodo_refund_over_target");
    expect((await rows(order.id)).filter((row) => (row as { origin: string }).origin === "ours")).toEqual([]);
  });

  it("the look fails → sends nothing, the claim removed, the order left `refunding` (rule 7)", async () => {
    const { order } = await locked();
    mockDodo.failNext("getPayment", new DodoError(0, "NETWORK", "no response"));
    const spy = sends();
    expect(await drive(order.id)).toEqual({ state: "held", reason: "LOOKUP_FAILED" });
    expect(spy).not.toHaveBeenCalled();
    expect(await rows(order.id)).toEqual([]);
    expect(await statusOf(order.id)).toBe("refunding");
  });

  it("the answer to a send is lost → the row stays `sending`; once stale, the next run looks, adopts the refund and sends nothing (rule 8)", async () => {
    const { order } = await locked();
    mockDodo.failNext("refundAnswer", new DodoError(0, "NETWORK", "no response"));
    const spy = sends();
    expect(await drive(order.id)).toEqual({ state: "pending" });
    expect(await rows(order.id)).toEqual([expect.objectContaining({ status: "sending", refund_ref: null })]);
    expect(await drive(order.id, NOW + 11)).toEqual({ state: "busy" });
    // The row was claimed at NOW + 10 (held from NOW + 11): stale once DODO_SENDING_STALE_MS has passed since.
    expect(await drive(order.id, NOW + 11 + DODO_SENDING_STALE_MS)).toEqual({ state: "refunded" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await rows(order.id)).toEqual([expect.objectContaining({ status: "succeeded", refund_ref: expect.stringMatching(/^ref_mock_/), origin: "ours" })]);
    expect(await statusOf(order.id)).toBe("refunded");
  });

  it("the answer is lost and Dodo shows no refund → an alert, sends nothing, the row under review and never claimed again (rule 8)", async () => {
    const { order } = await locked();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(0, "NETWORK", "no response"));
    const spy = sends();
    expect(await drive(order.id)).toEqual({ state: "pending" });
    expect(await drive(order.id, NOW + 11 + DODO_SENDING_STALE_MS)).toEqual({ state: "held", reason: "SEND_UNKNOWN" });
    expect(alerts(alert)).toContain("pay.dodo_refund_send_unknown");
    expect(await rows(order.id)).toEqual([expect.objectContaining({ status: "sending", needs_review: 1 })]);
    expect(await drive(order.id, NOW + 11 + 3 * DODO_SENDING_STALE_MS)).toEqual({ state: "pending" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await statusOf(order.id)).toBe("refunding");
  });

  it("REFUND_WINDOW_EXPIRED (no retry lifts it) → the row kept `failed` under review, the order held; the next drive sends nothing and asks Dodo nothing (review S3)", async () => {
    const { order } = await locked();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(422, "REFUND_WINDOW_EXPIRED", "refused"));
    expect(await drive(order.id)).toEqual({ state: "held", reason: "REFUND_WINDOW_EXPIRED" });
    expect(alerts(alert)).toContain("pay.dodo_refund_refused");
    expect(await rows(order.id)).toEqual([expect.objectContaining({ basis: "order", status: "failed", needs_review: 1 })]);
    expect(await dodoOrderHeld(db, order.id)).toBe(true);
    const spy = sends();
    const looks = vi.spyOn(mockDodo, "getPayment");
    expect(await drive(order.id, NOW + 20)).toEqual({ state: "held", reason: "REFUSED_FOR_REVIEW" });
    expect(spy).not.toHaveBeenCalled();
    expect(looks).not.toHaveBeenCalled();
    expect(await statusOf(order.id)).toBe("refunding");
  });

  it("a payment's refund refused (PAYMENT_NOT_SUCCEEDED) → its row `failed` under review, never sent again by the next drive (review S3)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW, amount: 450 });
    mockDodo.failNext("refund", new DodoError(422, "PAYMENT_NOT_SUCCEEDED", "refused"));
    expect(await drive(order.id)).toEqual({ state: "held", reason: "PAYMENT_NOT_SUCCEEDED" });
    expect(await rows(order.id)).toEqual([expect.objectContaining({ basis: "payment", status: "failed", needs_review: 1 })]);
    const spy = sends();
    expect(await drive(order.id, NOW + 20)).toEqual({ state: "held", reason: "REFUSED_FOR_REVIEW" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("EXISTING_REFUND_REQUEST_PROCESSING (a definite answer) → the claim freed at once, the next try under a new key (review N7)", async () => {
    const { order } = await locked();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(422, "EXISTING_REFUND_REQUEST_PROCESSING", "pending"));
    expect(await drive(order.id)).toEqual({ state: "pending" });
    expect(await rows(order.id)).toEqual([]);
    expect(await orderById(db, order.id)).toMatchObject({ status: "refunding", cancel_attempt: 2 });
    const spy = sends();
    expect(await drive(order.id, NOW + 20)).toEqual({ state: "refunded" });
    expect(spy.mock.calls[0]![0].idempotencyKey).toMatch(/-2$/);
  });

  it.each(["opened", "lost"])("an order left `refunding` whose dispute is %s meanwhile → nothing sent, the claim released (review S1)", async (status) => {
    const { order, paymentId } = await locked();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(422, "INSUFFICIENT_WALLET_FUNDS", "refused"));
    expect(await drive(order.id)).toEqual({ state: "held", reason: "INSUFFICIENT_WALLET_FUNDS" });
    await db.prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, status, opened_at) VALUES ('dsp_x', 'dodo', ?, ?, ?, ?)").bind(order.id, paymentId, status, NOW + 15).run();
    const spy = sends();
    expect(await drive(order.id, NOW + 20)).toEqual({ state: "held", reason: "DISPUTED" });
    expect(spy).not.toHaveBeenCalled();
    expect(await rows(order.id)).toEqual([expect.objectContaining({ status: "failed", needs_review: 0 })]);
    expect(await statusOf(order.id)).toBe("refunding");
  });

  it.each(["PARTIAL_REFUND_NOT_ALLOWED", "INSUFFICIENT_WALLET_FUNDS"])("%s → left `refunding` with an alert, the next try under a new key", async (code) => {
    const { order } = await locked();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(422, code, "refused"));
    expect(await drive(order.id)).toEqual({ state: "held", reason: code });
    expect(alerts(alert)).toContain("pay.dodo_refund_refused");
    expect(await orderById(db, order.id)).toMatchObject({ status: "refunding", cancel_attempt: 2 });
    // One row across the retries: kept `failed` (not under review) for the next claim.
    expect(await rows(order.id)).toEqual([expect.objectContaining({ basis: "order", status: "failed", needs_review: 0 })]);
    const spy = sends();
    expect(await drive(order.id, NOW + 20)).toEqual({ state: "refunded" });
    expect(spy.mock.calls[0]![0].idempotencyKey).toMatch(/-2$/);
    expect(await rows(order.id)).toEqual([expect.objectContaining({ status: "succeeded" })]);
  });

  it("INSUFFICIENT_WALLET_FUNDS every run: tried every time, no cap, but alerted at most once a day per refund row (coordinator 2026-12-09)", async () => {
    const { order } = await locked();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = () => mockDodo.failNext("refund", new DodoError(422, "INSUFFICIENT_WALLET_FUNDS", "Insufficient funds in wallet"));
    const send = sends();
    const at = [NOW + 10, NOW + 10 + 10 * 60_000, NOW + 10 + 20 * 60_000, NOW + 10 + DODO_RETRY_ALERT_EVERY_MS, NOW + 10 + DODO_RETRY_ALERT_EVERY_MS + 10 * 60_000];
    for (const now of at) {
      refused();
      expect(await drive(order.id, now)).toEqual({ state: "held", reason: "INSUFFICIENT_WALLET_FUNDS" });
    }
    expect(send).toHaveBeenCalledTimes(at.length);
    // Alerted on the first refusal and again once a day had passed since: 2 of 5.
    expect(alerts(alert).filter((evt) => evt === "pay.dodo_refund_refused")).toHaveLength(2);
    expect(await rows(order.id)).toEqual([expect.objectContaining({ status: "failed", needs_review: 0 })]);
    expect(await orderById(db, order.id)).toMatchObject({ status: "refunding", cancel_attempt: 1 + at.length });
    // Re-review R2: the last alert is kept in alerted_at; created_at keeps its meaning (when the last claim took the row).
    expect(await db.prepare("SELECT created_at, alerted_at FROM provider_refunds WHERE order_id = ?").bind(order.id).first()).toEqual({
      created_at: at[4],
      alerted_at: at[3],
    });
  });

  it("any other refusal → the reading comes back (order paid, lot active), an alert", async () => {
    const { order } = await locked();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(422, "PAYMENT_NOT_SUCCEEDED", "refused"));
    expect(await drive(order.id)).toEqual({ state: "refused", reason: "PAYMENT_NOT_SUCCEEDED" });
    expect(alerts(alert)).toContain("pay.dodo_refund_refused");
    expect(await statusOf(order.id)).toBe("paid");
    expect(await lotStatuses(order.id)).toEqual(["active"]);
  });

  it("a `payment` row (B13: paid 450 for 399) refunds what was paid, in the paid currency, from its own row", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { order, paymentId } = await dodoSale(db, dodo, { productId: "tarot", now: NOW, amount: 450 });
    const spy = sends();
    expect(await drive(order.id)).toEqual({ state: "refunded" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toMatchObject({ paymentId, part: undefined });
    expect(await rows(order.id)).toEqual([{ refund_ref: expect.any(String), amount: 450, currency_code: "USD", basis: "payment", status: "succeeded", origin: "ours", needs_review: 0 }]);
    expect(await statusOf(order.id)).toBe("refunded");
  });

  it("a `payment` row whose look failed is taken again (the same row: dodoOrders.ts allows one) and sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW, amount: 450 });
    mockDodo.failNext("getPayment", new DodoError(0, "NETWORK", "no response"));
    expect(await drive(order.id)).toEqual({ state: "held", reason: "LOOKUP_FAILED" });
    expect(await rows(order.id)).toEqual([expect.objectContaining({ basis: "payment", status: "failed" })]);
    // Re-review R2: releasing the claim never rewrites created_at (written when the payment was settled), nor marks an alert.
    expect(await db.prepare("SELECT created_at, alerted_at FROM provider_refunds WHERE order_id = ?").bind(order.id).first()).toEqual({
      created_at: NOW,
      alerted_at: null,
    });
    expect(await drive(order.id, NOW + 20)).toEqual({ state: "refunded" });
    expect(await rows(order.id)).toEqual([expect.objectContaining({ basis: "payment", status: "succeeded", amount: 450 })]);
  });
});
