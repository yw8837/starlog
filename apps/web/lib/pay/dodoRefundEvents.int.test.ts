import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as webhookPost } from "@/app/api/pay/dodo/webhook/route";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { dodoSale, testDodo } from "@/lib/testing/dodoSales";
import { fakeWebhookSecret, signedWebhookHeaders } from "@/lib/testing/dodoWebhook";
import { useTestDb } from "@/lib/testing/p4";
import { seedUser } from "@/lib/testing/sales";
import { DODO_REFUND_REASON, driveDodoRefund } from "./dodoRefunds";
import { lockPaidLotForRefund, reserveUnlock } from "./ledger";
import { orderById } from "./orders";
import { mockDodo } from "./providers/dodoMock";

/**
 * Refund events and refunds made in Dodo's dashboard (plan 2026-12-07 task 4.3; design 5.6) through the webhook route, over
 * the in-memory Dodo (STARLOG_PAY=mock, payments recorded `mock`). The event is a hint: the refunds are read from Dodo.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");
const NY = "newyear-2027";
const MATCH = "match";
let secret = "";
let db: D1Binding;
const dodo = testDodo("mock");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  secret = fakeWebhookSecret();
  for (const [name, value] of Object.entries({ STARLOG_PAYMENTS: "on", STARLOG_PAY: "mock", DODO_PAYMENTS_WEBHOOK_KEY: secret })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  mockDodo.reset();
  db = useTestDb();
  await seedUser(db);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const refundEvent = (type: string, refundId: string, paymentId: string) =>
  JSON.stringify({ business_id: "bus_fake", type, timestamp: new Date(T0).toISOString(), data: { payload_type: "Refund", refund_id: refundId, payment_id: paymentId } });

async function deliver(body: string, id: string): Promise<Response> {
  const headers = { ...(await signedWebhookHeaders(secret, id, Date.now(), body)), "content-type": "application/json", "cf-connecting-ip": "203.0.113.51" };
  return webhookPost(new Request("http://localhost/api/pay/dodo/webhook", { method: "POST", headers, body }));
}

const order = (id: string) => orderById(db, id);
const lots = (orderId: string) =>
  db.prepare("SELECT product_id, status, units_left FROM credit_lots WHERE order_id = ? ORDER BY product_id").bind(orderId).all().then((r) => r.results);
const handledAt = (id: string) => db.prepare("SELECT handled_at FROM provider_events WHERE event_id = ?").bind(id).first<{ handled_at: number | null }>().then((r) => r?.handled_at);
const refundRows = (orderId: string) =>
  db.prepare("SELECT refund_ref, amount, status, origin, needs_review FROM provider_refunds WHERE order_id = ? ORDER BY created_at, id").bind(orderId).all().then((r) => r.results);

/** An order with a refund of ours sent and still pending at Dodo; returns its refund id. */
async function sentPending(productId: "tarot" | "set-2027", opened: string[] = []) {
  const sale = await dodoSale(db, dodo, { productId, now: T0, opened });
  expect(await lockPaidLotForRefund(db, sale.order.id, T0 + 5)).not.toBeNull();
  mockDodo.refundsStartAs("pending");
  expect(await driveDodoRefund(db, dodo, sale.order.id, T0 + 6, DODO_REFUND_REASON.buyer)).toEqual({ state: "pending" });
  const { refund_ref } = (await db.prepare("SELECT refund_ref FROM provider_refunds WHERE order_id = ?").bind(sale.order.id).first<{ refund_ref: string }>())!;
  return { ...sale, refundId: refund_ref };
}

describe("refund events", () => {
  it("refund.succeeded of our whole refund → the order refunded, its lot refunded; the same event again does nothing", async () => {
    const { order: sold, paymentId, refundId } = await sentPending("tarot");
    mockDodo.setRefundStatus(refundId, "succeeded");
    const body = refundEvent("refund.succeeded", refundId, paymentId);
    expect((await deliver(body, "msg_r1")).status).toBe(200);
    expect(await order(sold.id)).toMatchObject({ status: "refunded" });
    expect(await lots(sold.id)).toEqual([{ product_id: "tarot", status: "refunded", units_left: 0 }]);
    expect(await handledAt("msg_r1")).toBe(T0);
    expect((await deliver(body, "msg_r1")).status).toBe(200);
    // Another delivery id of the same news: read again from Dodo, nothing changes.
    expect((await deliver(body, "msg_r1b")).status).toBe(200);
    expect(await order(sold.id)).toMatchObject({ status: "refunded" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'refund' AND order_id = ?").bind(sold.id).first()).toEqual({ n: 1 });
  });

  it("refund.succeeded of our part of a set (신년 opened, 700) → the order paid again with 700 cancelled, the kept reading in use", async () => {
    const { order: sold, paymentId, refundId } = await sentPending("set-2027", [NY]);
    mockDodo.setRefundStatus(refundId, "succeeded");
    expect((await deliver(refundEvent("refund.succeeded", refundId, paymentId), "msg_r2")).status).toBe(200);
    expect(await order(sold.id)).toMatchObject({ status: "paid", cancel_attempt: 2 });
    expect(await db.prepare("SELECT canceled_amount FROM payments WHERE order_id = ?").bind(sold.id).first()).toEqual({ canceled_amount: 700 });
    expect(await lots(sold.id)).toEqual([
      { product_id: MATCH, status: "refunded", units_left: 0 },
      { product_id: NY, status: "active", units_left: 0 },
    ]);
  });

  it("refund.succeeded while Dodo still holds it in flight → 409, unhandled (Dodo delivers it again)", async () => {
    const { order: sold, paymentId, refundId } = await sentPending("tarot");
    expect((await deliver(refundEvent("refund.succeeded", refundId, paymentId), "msg_r3")).status).toBe(409);
    expect(await handledAt("msg_r3")).toBeNull();
    expect(await order(sold.id)).toMatchObject({ status: "refunding" });
  });

  it("refund.failed of ours → the reading comes back (order paid, lot active), the next try under a new key, an alert", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { order: sold, paymentId, refundId } = await sentPending("tarot");
    mockDodo.setRefundStatus(refundId, "failed");
    expect((await deliver(refundEvent("refund.failed", refundId, paymentId), "msg_r4")).status).toBe(200);
    expect(await order(sold.id)).toMatchObject({ status: "paid", cancel_attempt: 2 });
    expect(await lots(sold.id)).toEqual([{ product_id: "tarot", status: "active", units_left: 1 }]);
    expect(await refundRows(sold.id)).toEqual([expect.objectContaining({ refund_ref: refundId, status: "failed", origin: "ours" })]);
    expect(alert.mock.calls.map(([line]) => JSON.parse(String(line)).evt)).toContain("pay.dodo_refund_failed");
    expect(await handledAt("msg_r4")).toBe(T0);
  });
});

describe("refunds made in Dodo's dashboard", () => {
  it("whole → recorded as the provider's, the order refunded, its unused lot gone", async () => {
    const { order: sold, paymentId } = await dodoSale(db, dodo, { productId: "tarot", now: T0 });
    const refundId = mockDodo.dashboardRefund(paymentId);
    expect((await deliver(refundEvent("refund.succeeded", refundId, paymentId), "msg_d1")).status).toBe(200);
    expect(await refundRows(sold.id)).toEqual([{ refund_ref: refundId, amount: 399, status: "succeeded", origin: "provider", needs_review: 0 }]);
    expect(await order(sold.id)).toMatchObject({ status: "refunded" });
    expect(await lots(sold.id)).toEqual([{ product_id: "tarot", status: "refunded", units_left: 0 }]);
  });

  it("partial → needs_review, the unused lot held (not revoked, opens nothing), the order still paid, the opened reading kept", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { order: sold, paymentId } = await dodoSale(db, dodo, { productId: "set-2027", now: T0, opened: [NY] });
    const refundId = mockDodo.dashboardRefund(paymentId, 500);
    expect((await deliver(refundEvent("refund.succeeded", refundId, paymentId), "msg_d2")).status).toBe(200);
    expect(await refundRows(sold.id)).toEqual([{ refund_ref: refundId, amount: 500, status: "succeeded", origin: "provider", needs_review: 1 }]);
    expect(alert.mock.calls.map(([line]) => JSON.parse(String(line)).evt)).toContain("pay.dodo_partial_refund_review");
    expect(await order(sold.id)).toMatchObject({ status: "paid" });
    expect(await lots(sold.id)).toEqual([
      { product_id: MATCH, status: "active", units_left: 1 },
      { product_id: NY, status: "active", units_left: 0 },
    ]);
    expect(await db.prepare("SELECT status FROM unlocks WHERE product_id = ?").bind(NY).first()).toEqual({ status: "delivered" });
    const reserved = await reserveUnlock(db, { userId: "u_1", productId: MATCH, currency: "paid", now: T0 + 10, payMode: null, modes: ["mock"], locale: "en", earmarked: true });
    expect(reserved).toEqual({ ok: false });
    // The same event again changes nothing.
    expect((await deliver(refundEvent("refund.succeeded", refundId, paymentId), "msg_d2b")).status).toBe(200);
    expect(await refundRows(sold.id)).toHaveLength(1);
  });
});
