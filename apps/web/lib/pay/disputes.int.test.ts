import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as webhookPost } from "@/app/api/pay/dodo/webhook/route";
import { POST as ordersPost } from "@/app/api/pay/orders/route";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { OWNER_COOKIE, ownerCookie } from "@/lib/security/owner";
import { dodoSale, testDodo } from "@/lib/testing/dodoSales";
import { fakeWebhookSecret, signedWebhookHeaders } from "@/lib/testing/dodoWebhook";
import { browser, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { disputeBlocksOrders } from "./disputes";
import { DODO_REFUND_REASON, refundUnusedDodoOrder } from "./dodoRefunds";
import { reserveUnlock } from "./ledger";
import { orderById } from "./orders";
import { mockDodo } from "./providers/dodoMock";

/**
 * Disputes (plan 2026-12-07 task 4.4; design 5.7, B7, Q15) through the webhook route over the in-memory Dodo: each of the
 * seven statuses, read from Dodo by the dispute's id (R4); a replay changes nothing; an open dispute holds the order's
 * unused lots (no opening, no refund) without revoking them; a lost one books the order as refunded and keeps what was
 * delivered; a user with a dispute open, lost or accepted places no new English order until the operator clears it.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");
const SIGNING = "signing-secret-for-dodo-disputes-0123456789";
const OWNER_CODE = "owner-code-for-dodo-disputes-0123456789";
const NY = "newyear-2027";
const MATCH = "match";
let secret = "";
let db: D1Binding;
const dodo = testDodo("mock");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  secret = fakeWebhookSecret();
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_SIGNING_SECRET: SIGNING, STARLOG_OWNER_CODE: OWNER_CODE,
    NEXT_PUBLIC_LOCALES_PREVIEW: "en", STARLOG_INTL_PROVIDER: "dodo", STARLOG_INTL_PAY: "owner", DODO_PAYMENTS_WEBHOOK_KEY: secret,
  })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  resetDailyStore();
  mockDodo.reset();
  db = useTestDb();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function buyer(): Promise<{ b: Browser; userId: string }> {
  const b = browser("198.51.100.77");
  await loginAs(b, "disputed");
  b.jar.set(OWNER_COOKIE, await ownerCookie(SIGNING, T0, OWNER_CODE));
  const { id } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
  return { b, userId: id };
}

let seq = 0;
/** Dodo moves the dispute to `status` and tells us (a new delivery id each time). */
async function disputeIs(paymentId: string, status: string, disputeId = "dsp_fake_1"): Promise<Response> {
  mockDodo.dispute(paymentId, status, disputeId);
  const body = JSON.stringify({ business_id: "bus_fake", type: `dispute.${status}`, timestamp: new Date(T0).toISOString(), data: { payload_type: "Dispute", dispute_id: disputeId, payment_id: paymentId } });
  const id = `msg_dsp_${++seq}`;
  const headers = { ...(await signedWebhookHeaders(secret, id, Date.now(), body)), "content-type": "application/json", "cf-connecting-ip": "203.0.113.52" };
  return webhookPost(new Request("http://localhost/api/pay/dodo/webhook", { method: "POST", headers, body }));
}

const disputeRow = () => db.prepare("SELECT order_id, payment_ref, amount, currency_code, status, opened_at, closed_at FROM disputes").all().then((r) => r.results);
const lots = (orderId: string) =>
  db.prepare("SELECT product_id, status, units_left FROM credit_lots WHERE order_id = ? ORDER BY product_id").bind(orderId).all().then((r) => r.results);
const opensMatch = (userId: string, now: number) =>
  reserveUnlock(db, { userId, productId: MATCH, currency: "paid", now, payMode: null, modes: ["mock"], locale: "en", earmarked: true });
const alerts = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map(([line]) => JSON.parse(String(line)) as { evt: string; respondBy?: string });
const placeEnglishOrder = (b: Browser) =>
  b.send(ordersPost, "/api/pay/orders", { body: { productId: "tarot", returnTo: "/en/tarot/result", ack: true, locale: "en" }, origin: true });

/** A set bought in dollars, 신년 opened and delivered, 궁합 unopened. */
async function disputedSet() {
  const { b, userId } = await buyer();
  const sale = await dodoSale(db, dodo, { productId: "set-2027", now: T0, userId, opened: [NY] });
  return { b, userId, ...sale };
}

describe("the seven dispute statuses (design 5.7)", () => {
  it("opened → recorded, an alert with the deadline, the unused lot held: it opens nothing, the button refunds nothing, it is not revoked", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { userId, order, paymentId } = await disputedSet();
    expect((await disputeIs(paymentId, "opened")).status).toBe(200);
    expect(await disputeRow()).toEqual([{ order_id: order.id, payment_ref: paymentId, amount: 1999, currency_code: "USD", status: "opened", opened_at: T0, closed_at: null }]);
    expect(alerts(alert).find((line) => line.evt === "pay.dodo_dispute_opened")).toMatchObject({ respondBy: expect.any(String) });
    expect(await opensMatch(userId, T0 + 10)).toEqual({ ok: false });
    expect(await refundUnusedDodoOrder(db, dodo, { order: (await orderById(db, order.id))!, reason: DODO_REFUND_REASON.buyer, now: T0 + 11 })).toEqual({ ok: false, code: "NOT_REFUNDABLE" });
    expect(await lots(order.id)).toEqual([
      { product_id: MATCH, status: "active", units_left: 1 },
      { product_id: NY, status: "active", units_left: 0 },
    ]);
    // The reading already delivered stays as it was.
    expect(await db.prepare("SELECT status, reading_id FROM unlocks WHERE product_id = ?").bind(NY).first()).toMatchObject({ status: "delivered" });
  });

  it("challenged → the status only, still held; expired → still held, an alert", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { userId, paymentId } = await disputedSet();
    await disputeIs(paymentId, "opened");
    expect((await disputeIs(paymentId, "challenged")).status).toBe(200);
    expect(await disputeRow()).toMatchObject([{ status: "challenged", closed_at: null }]);
    expect(await opensMatch(userId, T0 + 10)).toEqual({ ok: false });
    expect((await disputeIs(paymentId, "expired")).status).toBe(200);
    expect(await disputeRow()).toMatchObject([{ status: "expired", closed_at: null }]);
    expect(await opensMatch(userId, T0 + 11)).toEqual({ ok: false });
    expect(alerts(alert).map((line) => line.evt)).toContain("pay.dodo_dispute_expired");
  });

  it.each(["won", "cancelled"])("%s → closed; the hold lifts: the unused lot opens again", async (status) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { userId, order, paymentId } = await disputedSet();
    await disputeIs(paymentId, "opened");
    vi.setSystemTime(T0 + 1000);
    expect((await disputeIs(paymentId, status)).status).toBe(200);
    expect(await disputeRow()).toMatchObject([{ status, opened_at: T0, closed_at: T0 + 1000 }]);
    expect(await orderById(db, order.id)).toMatchObject({ status: "paid" });
    expect(await opensMatch(userId, T0 + 1001)).toMatchObject({ ok: true });
  });

  it.each(["lost", "accepted"])("%s → the order booked as refunded once (unused lot refunded), the delivered reading kept; a replay books nothing more", async (status) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { order, paymentId } = await disputedSet();
    await disputeIs(paymentId, "opened");
    expect((await disputeIs(paymentId, status)).status).toBe(200);
    expect(await orderById(db, order.id)).toMatchObject({ status: "refunded" });
    expect(await lots(order.id)).toEqual([
      { product_id: MATCH, status: "refunded", units_left: 0 },
      { product_id: NY, status: "revoked", units_left: 0 },
    ]);
    expect(await db.prepare("SELECT status FROM unlocks WHERE product_id = ?").bind(NY).first()).toEqual({ status: "delivered" });
    expect((await disputeIs(paymentId, status)).status).toBe(200);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'refund' AND order_id = ?").bind(order.id).first()).toEqual({ n: 1 });
    expect(await disputeRow()).toHaveLength(1);
  });

  it("lost, and the booking fails after the status was written (a D1 blip → 500): Dodo's retry still books it (review B1)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { order, paymentId } = await disputedSet();
    const prepare = db.prepare;
    const blip = vi.spyOn(db, "prepare").mockImplementation((sql: string) => {
      if (sql.includes("SELECT total_amount FROM payments")) {
        blip.mockRestore();
        throw new Error("D1_ERROR");
      }
      return prepare(sql);
    });
    expect((await disputeIs(paymentId, "lost")).status).toBe(500);
    expect(await disputeRow()).toMatchObject([{ status: "lost" }]);
    expect((await orderById(db, order.id))!.status).not.toBe("refunded");
    expect((await disputeIs(paymentId, "lost")).status).toBe(200);
    expect(await orderById(db, order.id)).toMatchObject({ status: "refunded" });
    expect(await lots(order.id)).toEqual([
      { product_id: MATCH, status: "refunded", units_left: 0 },
      { product_id: NY, status: "revoked", units_left: 0 },
    ]);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'refund' AND order_id = ?").bind(order.id).first()).toEqual({ n: 1 });
  });

  it("lost, then won (Dodo documents no such turn; its dispute_stage has pre_arbitration): an alert for the operator, the booking left as it is", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { order, paymentId } = await disputedSet();
    await disputeIs(paymentId, "lost");
    expect((await disputeIs(paymentId, "won")).status).toBe(200);
    expect(alerts(alert).find((line) => line.evt === "pay.dodo_dispute_reversed")).toMatchObject({ orderId: order.id, from: "lost", to: "won" });
    expect(await orderById(db, order.id)).toMatchObject({ status: "refunded" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'refund' AND order_id = ?").bind(order.id).first()).toEqual({ n: 1 });
  });

  it("the same opened event twice: one row, one alert", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { paymentId } = await disputedSet();
    await disputeIs(paymentId, "opened");
    await disputeIs(paymentId, "opened");
    expect(await disputeRow()).toHaveLength(1);
    expect(alerts(alert).filter((line) => line.evt === "pay.dodo_dispute_opened")).toHaveLength(1);
  });

  it("a dispute Dodo does not know (404) → 200, recorded unhandled, an alert; nothing written", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const body = JSON.stringify({ business_id: "bus_fake", type: "dispute.opened", timestamp: new Date(T0).toISOString(), data: { payload_type: "Dispute", dispute_id: "dsp_unknown", payment_id: "pay_unknown" } });
    const headers = { ...(await signedWebhookHeaders(secret, "msg_dsp_x", Date.now(), body)), "content-type": "application/json", "cf-connecting-ip": "203.0.113.52" };
    expect((await webhookPost(new Request("http://localhost/api/pay/dodo/webhook", { method: "POST", headers, body }))).status).toBe(200);
    expect(await db.prepare("SELECT handled_at FROM provider_events WHERE event_id = 'msg_dsp_x'").first()).toEqual({ handled_at: null });
    expect(await disputeRow()).toEqual([]);
    expect(alerts(alert).map((line) => line.evt)).toContain("pay.dodo_webhook_no_order");
  });
});

describe("Q15: no new order while a dispute is open, lost or accepted", () => {
  it("open → the English order is refused (NOT_AVAILABLE); after the operator clears it (closed_at = 0), it is placed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { b, userId, paymentId } = await disputedSet();
    expect((await placeEnglishOrder(b)).status).toBe(200);
    await disputeIs(paymentId, "opened");
    expect(await disputeBlocksOrders(db, userId)).toBe(true);
    const refused = await placeEnglishOrder(b);
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ code: "NOT_AVAILABLE" });
    await db.prepare("UPDATE disputes SET closed_at = 0").run();
    expect(await disputeBlocksOrders(db, userId)).toBe(false);
    expect((await placeEnglishOrder(b)).status).toBe(200);
  });

  it("cleared by the operator while open, then lost → refused again; cleared after the loss, a replay keeps it cleared (review N3)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { userId, paymentId } = await disputedSet();
    await disputeIs(paymentId, "opened");
    await db.prepare("UPDATE disputes SET closed_at = 0").run();
    expect(await disputeBlocksOrders(db, userId)).toBe(false);
    await disputeIs(paymentId, "lost");
    expect(await disputeBlocksOrders(db, userId)).toBe(true);
    await db.prepare("UPDATE disputes SET closed_at = 0").run();
    await disputeIs(paymentId, "lost");
    expect(await disputeBlocksOrders(db, userId)).toBe(false);
  });

  it("cleared by the operator while open, then accepted → refused again (re-review R1)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { userId, paymentId } = await disputedSet();
    await disputeIs(paymentId, "opened");
    await db.prepare("UPDATE disputes SET closed_at = 0").run();
    expect(await disputeBlocksOrders(db, userId)).toBe(false);
    await disputeIs(paymentId, "accepted");
    expect(await disputeBlocksOrders(db, userId)).toBe(true);
  });

  it("lost → still refused; won → placed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { userId, paymentId } = await disputedSet();
    await disputeIs(paymentId, "lost");
    expect(await disputeBlocksOrders(db, userId)).toBe(true);
    await disputeIs(paymentId, "won", "dsp_fake_1");
    expect(await disputeBlocksOrders(db, userId)).toBe(false);
  });
});
