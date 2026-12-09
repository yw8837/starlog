import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { DODO_CLAIM_STALE_MS } from "@/lib/pay/dodoOrders";
import { DodoError } from "@/lib/pay/providers/dodoClient";
import { mockDodo } from "@/lib/pay/providers/dodoMock";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { OWNER_COOKIE, ownerCookie } from "@/lib/security/owner";
import { fakeWebhookSecret, signedWebhookHeaders } from "@/lib/testing/dodoWebhook";
import { browser, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { POST as ordersPost } from "../orders/route";
import { POST as confirmPost } from "./confirm/route";
import { POST as webhookPost } from "./webhook/route";

/**
 * Dodo's confirm route and webhook (plan 2026-12-07 task 3.7) over the in-memory Dodo (STARLOG_PAY=mock): the signature,
 * the event record, a delivery handled once, a failed handling handled again, the buyer's return racing the webhook. The
 * webhook secret is made up per test; nothing is sent anywhere.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");
const SIGNING = "signing-secret-for-dodo-routes-0123456789";
const OWNER_CODE = "owner-code-for-dodo-routes-0123456789";
let secret = "";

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
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

let ipSeq = 0;
async function buyer(name = "alice"): Promise<Browser> {
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  await loginAs(b, name);
  b.jar.set(OWNER_COOKIE, await ownerCookie(SIGNING, T0, OWNER_CODE));
  return b;
}

/** An English tarot order through the order route, and the mock's checkout session for it. */
async function placeOrder(b: Browser): Promise<{ orderId: string; sessionId: string }> {
  const res = await b.send(ordersPost, "/api/pay/orders", { body: { productId: "tarot", returnTo: "/en/tarot/result", ack: true, locale: "en" }, origin: true });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { orderId: string; redirectUrl: string };
  return { orderId: body.orderId, sessionId: new URL(body.redirectUrl).searchParams.get("session")! };
}

const paymentEvent = (type: string, data: Record<string, unknown>) =>
  JSON.stringify({ business_id: "bus_fake", type, timestamp: new Date(T0).toISOString(), data: { payload_type: "Payment", ...data } });

async function deliver(body: string, id: string, options: { secret?: string } = {}): Promise<Response> {
  const headers = { ...(await signedWebhookHeaders(options.secret ?? secret, id, Date.now(), body)), "content-type": "application/json", "cf-connecting-ip": "203.0.113.50" };
  return webhookPost(new Request("http://localhost/api/pay/dodo/webhook", { method: "POST", headers, body }));
}

const confirm = (b: Browser, orderId: string) => b.send(confirmPost, "/api/pay/dodo/confirm", { body: { orderId }, origin: true });
const count = async (db: D1Binding, sql: string) => ((await db.prepare(sql).first<{ n: number }>())?.n ?? 0);
const eventRow = (db: D1Binding, id: string) =>
  db.prepare("SELECT provider, type, payment_ref, object_id, received_at, handled_at FROM provider_events WHERE event_id = ?").bind(id).first();
const statusOf = (db: D1Binding, id: string) => db.prepare("SELECT status FROM orders WHERE id = ?").bind(id).first<{ status: string }>().then((r) => r?.status);

describe("POST /api/pay/dodo/webhook", () => {
  it("a bad signature → 401 and no event row", async () => {
    const db = useTestDb();
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId);
    const body = paymentEvent("payment.succeeded", { payment_id: paymentId, checkout_session_id: sessionId, metadata: { order_id: orderId } });
    expect((await deliver(body, "msg_bad", { secret: fakeWebhookSecret() })).status).toBe(401);
    expect(await count(db, "SELECT COUNT(*) AS n FROM provider_events")).toBe(0);
    expect(await statusOf(db, orderId)).toBe("created");
  });

  it("a valid payment.succeeded → the order is paid once, the event recorded and handled; the same delivery again does nothing", async () => {
    const db = useTestDb();
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId);
    const body = paymentEvent("payment.succeeded", { payment_id: paymentId, checkout_session_id: sessionId, metadata: { order_id: orderId } });
    expect((await deliver(body, "msg_1")).status).toBe(200);
    expect(await statusOf(db, orderId)).toBe("paid");
    expect(await db.prepare("SELECT payment_key, mode, currency_code FROM payments").all()).toMatchObject({ results: [{ payment_key: paymentId, mode: "mock", currency_code: "USD" }] });
    expect(await eventRow(db, "msg_1")).toEqual({ provider: "dodo", type: "payment.succeeded", payment_ref: paymentId, object_id: null, received_at: T0, handled_at: T0 });
    expect((await deliver(body, "msg_1")).status).toBe(200);
    expect(await count(db, "SELECT COUNT(*) AS n FROM payments")).toBe(1);
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots")).toBe(1);
    expect(await count(db, "SELECT COUNT(*) AS n FROM provider_events")).toBe(1);
  });

  it("an event whose first handling threw is handled when Dodo delivers it again", async () => {
    const db = useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId);
    const body = paymentEvent("payment.succeeded", { payment_id: paymentId, metadata: { order_id: orderId } });
    mockDodo.failNext("getPayment", new DodoError(0, "NETWORK", "no response"));
    expect((await deliver(body, "msg_2")).status).toBe(500);
    expect(await eventRow(db, "msg_2")).toMatchObject({ handled_at: null });
    expect(await statusOf(db, orderId)).toBe("created");
    expect((await deliver(body, "msg_2")).status).toBe(200);
    expect(await statusOf(db, orderId)).toBe("paid");
    expect(await eventRow(db, "msg_2")).toMatchObject({ handled_at: T0 });
  });

  it("payment.failed → the order is failed", async () => {
    const db = useTestDb();
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId, { status: "failed" });
    expect((await deliver(paymentEvent("payment.failed", { payment_id: paymentId, checkout_session_id: sessionId }), "msg_3")).status).toBe(200);
    expect(await statusOf(db, orderId)).toBe("failed");
  });

  it("an order found neither from the event nor from Dodo's payment → 200, recorded but left unhandled, an alert", async () => {
    const db = useTestDb();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const body = paymentEvent("payment.succeeded", { payment_id: "pay_unknown", metadata: { order_id: "ord_unknown_0000000000" } });
    expect((await deliver(body, "msg_4")).status).toBe(200);
    expect(await eventRow(db, "msg_4")).toMatchObject({ type: "payment.succeeded", payment_ref: "pay_unknown", handled_at: null });
    expect(await count(db, "SELECT COUNT(*) AS n FROM payments")).toBe(0);
    expect(alert.mock.calls.map(([line]) => JSON.parse(String(line)))).toContainEqual({ evt: "pay.dodo_webhook_no_order", eventId: "msg_4", type: "payment.succeeded" });
  });

  it("an event with only the payment id (as Dodo's payment.failed example) finds the order through Dodo's payment", async () => {
    const db = useTestDb();
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId, { status: "failed" });
    expect((await deliver(paymentEvent("payment.failed", { payment_id: paymentId, status: "failed" }), "msg_8")).status).toBe(200);
    expect(await statusOf(db, orderId)).toBe("failed");
    expect(await eventRow(db, "msg_8")).toMatchObject({ handled_at: T0 });
  });

  it("Dodo cannot be asked while finding the order → non-2xx and unhandled, so Dodo delivers it again", async () => {
    const db = useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId);
    mockDodo.failNext("getPayment", new DodoError(0, "NETWORK", "no response"));
    expect((await deliver(paymentEvent("payment.succeeded", { payment_id: paymentId }), "msg_9")).status).toBeGreaterThanOrEqual(500);
    expect(await eventRow(db, "msg_9")).toMatchObject({ handled_at: null });
    expect((await deliver(paymentEvent("payment.succeeded", { payment_id: paymentId }), "msg_9")).status).toBe(200);
    expect(await statusOf(db, orderId)).toBe("paid");
  });

  it("another call holds the claim (busy) → 409 and unhandled; the redelivery after the claim goes stale pays it", async () => {
    const db = useTestDb();
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId);
    await db.prepare("UPDATE orders SET status = 'confirming', updated_at = ? WHERE id = ?").bind(T0, orderId).run();
    const body = paymentEvent("payment.succeeded", { payment_id: paymentId, metadata: { order_id: orderId } });
    expect((await deliver(body, "msg_10")).status).toBe(409);
    expect(await eventRow(db, "msg_10")).toMatchObject({ handled_at: null });
    vi.setSystemTime(T0 + DODO_CLAIM_STALE_MS);
    expect((await deliver(body, "msg_10")).status).toBe(200);
    expect(await statusOf(db, orderId)).toBe("paid");
    expect(await eventRow(db, "msg_10")).toMatchObject({ handled_at: T0 + DODO_CLAIM_STALE_MS });
  });

  it("payment.succeeded while Dodo still says processing → 409 and unhandled; the redelivery once it succeeded pays it", async () => {
    const db = useTestDb();
    const { orderId, sessionId } = await placeOrder(await buyer());
    const paymentId = mockDodo.pay(sessionId, { status: "processing" });
    const body = paymentEvent("payment.succeeded", { payment_id: paymentId, metadata: { order_id: orderId } });
    expect((await deliver(body, "msg_11")).status).toBe(409);
    expect(await eventRow(db, "msg_11")).toMatchObject({ handled_at: null });
    expect(await statusOf(db, orderId)).toBe("created");
    mockDodo.setStatus(paymentId, "succeeded");
    expect((await deliver(body, "msg_11")).status).toBe(200);
    expect(await statusOf(db, orderId)).toBe("paid");
  });

  it("B13 through the webhook: paid 4.50 for a 3.99 order → refunding, no payment row, one refund row of what was paid", async () => {
    const db = useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const b = await buyer();
    const { orderId, sessionId } = await placeOrder(b);
    const paymentId = mockDodo.pay(sessionId, { amount: 450 });
    expect((await deliver(paymentEvent("payment.succeeded", { payment_id: paymentId, metadata: { order_id: orderId } }), "msg_12")).status).toBe(200);
    expect(await db.prepare("SELECT status, fail_code FROM orders WHERE id = ?").bind(orderId).first()).toEqual({ status: "refunding", fail_code: "AMOUNT_MISMATCH" });
    expect(await count(db, "SELECT COUNT(*) AS n FROM payments")).toBe(0);
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots")).toBe(0);
    expect(await db.prepare("SELECT payment_ref, amount, currency_code, basis, status FROM provider_refunds").all()).toMatchObject({
      results: [{ payment_ref: paymentId, amount: 450, currency_code: "USD", basis: "payment", status: "sending" }],
    });
    const res = await confirm(b, orderId);
    expect(res.status).toBe(402);
    const answer = (await res.json()) as Record<string, unknown>;
    expect(answer).toMatchObject({ code: "PAY_FAILED", status: "refunding" });
    expect(answer.message).not.toBe("결제를 마치지 못했어요. 청구된 금액은 없어요.");
  });

  it("a signed body that cannot be read → 200, recorded as unreadable and left unhandled", async () => {
    const db = useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await deliver("{not json", "msg_13")).status).toBe(200);
    expect(await eventRow(db, "msg_13")).toMatchObject({ provider: "dodo", type: "unreadable", payment_ref: null, handled_at: null });
  });

  it("a body over the size cap → 413 before it is checked, nothing written", async () => {
    const db = useTestDb();
    const huge = paymentEvent("payment.succeeded", { payment_id: "pay_fake_1", padding: "x".repeat(300_000) });
    expect((await deliver(huge, "msg_14")).status).toBe(413);
    expect(await count(db, "SELECT COUNT(*) AS n FROM provider_events")).toBe(0);
  });

  it("refund and dispute events of no order of ours (Dodo knows neither) are recorded with their ids, an alert, left unhandled", async () => {
    const db = useTestDb();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const refund = JSON.stringify({ business_id: "bus_fake", type: "refund.succeeded", timestamp: new Date(T0).toISOString(), data: { payload_type: "Refund", refund_id: "ref_fake_1", payment_id: "pay_fake_1" } });
    const dispute = JSON.stringify({ business_id: "bus_fake", type: "dispute.opened", timestamp: new Date(T0).toISOString(), data: { payload_type: "Dispute", dispute_id: "dsp_fake_1", payment_id: "pay_fake_1" } });
    expect((await deliver(refund, "msg_5")).status).toBe(200);
    expect((await deliver(dispute, "msg_6")).status).toBe(200);
    expect(await eventRow(db, "msg_5")).toMatchObject({ type: "refund.succeeded", payment_ref: "pay_fake_1", object_id: "ref_fake_1", handled_at: null });
    expect(await eventRow(db, "msg_6")).toMatchObject({ type: "dispute.opened", payment_ref: "pay_fake_1", object_id: "dsp_fake_1", handled_at: null });
    // Stage 4 handles both kinds (lib/pay/dodoEvents.ts); these name nothing Dodo or we know. Handled ones: dodoRefundEvents
    // and disputes int tests.
    expect(alert.mock.calls.map(([line]) => JSON.parse(String(line))).filter((line) => line.evt.startsWith("pay."))).toEqual([
      { evt: "pay.dodo_webhook_no_order", eventId: "msg_5", type: "refund.succeeded" },
      { evt: "pay.dodo_webhook_no_order", eventId: "msg_6", type: "dispute.opened" },
    ]);
  });
});

describe("POST /api/pay/dodo/confirm", () => {
  it("the buyer's return settles the order through its checkout session: pending before paying, paid after", async () => {
    const db = useTestDb();
    const b = await buyer();
    const { orderId, sessionId } = await placeOrder(b);
    const before = await confirm(b, orderId);
    expect(before.status).toBe(409);
    expect(await before.json()).toMatchObject({ code: "PAY_PENDING" });
    mockDodo.pay(sessionId);
    const after = await confirm(b, orderId);
    expect(after.status).toBe(200);
    expect(await after.json()).toEqual({ status: "paid", orderId, returnTo: "/en/tarot/result" });
    expect(await statusOf(db, orderId)).toBe("paid");
  });

  it("B13 through the confirm: paid 4.50 for a 3.99 order → PAY_FAILED {status: refunding}, not the 'nothing charged' message", async () => {
    const db = useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const b = await buyer();
    const { orderId, sessionId } = await placeOrder(b);
    const paymentId = mockDodo.pay(sessionId, { amount: 450 });
    const res = await confirm(b, orderId);
    expect(res.status).toBe(402);
    const answer = (await res.json()) as Record<string, unknown>;
    expect(answer).toMatchObject({ code: "PAY_FAILED", status: "refunding" });
    expect(answer.message).not.toBe("결제를 마치지 못했어요. 청구된 금액은 없어요.");
    expect(await count(db, "SELECT COUNT(*) AS n FROM payments")).toBe(0);
    expect(await db.prepare("SELECT payment_ref, amount, currency_code, basis FROM provider_refunds").all()).toMatchObject({
      results: [{ payment_ref: paymentId, amount: 450, currency_code: "USD", basis: "payment" }],
    });
  });

  it("a failed payment keeps the 'nothing charged' answer", async () => {
    useTestDb();
    const b = await buyer();
    const { orderId, sessionId } = await placeOrder(b);
    mockDodo.pay(sessionId, { status: "failed" });
    const res = await confirm(b, orderId);
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ code: "PAY_FAILED", message: "결제를 마치지 못했어요. 청구된 금액은 없어요.", status: "failed" });
  });

  it("only the order's owner may confirm it", async () => {
    useTestDb();
    const { orderId, sessionId } = await placeOrder(await buyer("alice"));
    mockDodo.pay(sessionId);
    const res = await confirm(await buyer("bob"), orderId);
    expect(res.status).toBe(400);
  });

  it("the confirm and the webhook racing → one payment, one lot", async () => {
    const db = useTestDb();
    const b = await buyer();
    const { orderId, sessionId } = await placeOrder(b);
    const paymentId = mockDodo.pay(sessionId);
    const body = paymentEvent("payment.succeeded", { payment_id: paymentId, checkout_session_id: sessionId, metadata: { order_id: orderId } });
    const [confirmed, delivered] = await Promise.all([confirm(b, orderId), deliver(body, "msg_7")]);
    // The webhook that finds the confirm holding the claim answers 409 so Dodo delivers it again.
    expect([200, 409]).toContain(delivered.status);
    expect([200, 409]).toContain(confirmed.status);
    expect(await statusOf(db, orderId)).toBe("paid");
    expect(await count(db, "SELECT COUNT(*) AS n FROM payments")).toBe(1);
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots")).toBe(1);
  });
});
