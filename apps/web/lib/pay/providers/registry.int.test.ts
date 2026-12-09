import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as refund } from "@/app/api/pay/refund/route";
import { setTestDb } from "@/lib/db";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { dodoSale, testDodo } from "@/lib/testing/dodoSales";
import { browser, buy, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { OTHER_KEYS_MESSAGE } from "../refunds";
import { mockToss } from "../tossMock";
import { mockDodo } from "./dodoMock";

/**
 * 환불받기 picks the provider from the order (plan 2026-12-07 task 4.1): a Toss order's refund reaches the Toss client with
 * today's cancel key and amount; a Dodo order's never does (it goes to Dodo); a payment under other Toss keys still goes to
 * the operator. The Toss branch is the code as it was (lib/pay/refunds.ts; providers/toss.ts keeps only Toss's records).
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({ STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock" })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  mockToss.reset();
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

async function member(name = "alice"): Promise<Browser> {
  const b = browser();
  await loginAs(b, name);
  return b;
}
const refundOf = (b: Browser, orderId: string, amount?: number) =>
  b.send(refund, "/api/pay/refund", { body: amount === undefined ? { orderId } : { orderId, amount }, origin: true });

describe("refund by the order's provider", () => {
  it("a Toss order reaches the Toss client under today's cancel key and amount; Dodo is never asked", async () => {
    useTestDb();
    const b = await member();
    const orderId = await buy(b);
    const cancel = vi.spyOn(mockToss, "cancel");
    const dodoRefund = vi.spyOn(mockDodo, "createRefund");
    const res = await refundOf(b, orderId);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "refunded", amount: 2900 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel.mock.calls[0]![1]).toMatchObject({ idempotencyKey: `cancel-${orderId}-1` });
    expect(cancel.mock.calls[0]![1]).not.toHaveProperty("amount");
    expect(dodoRefund).not.toHaveBeenCalled();
  });

  it("a Dodo order never reaches the Toss client: it is refunded through Dodo", async () => {
    const db = useTestDb();
    const b = await member();
    const { id: userId } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
    const { order, paymentId } = await dodoSale(db, testDodo("mock"), { productId: "tarot", now: T0, userId });
    const cancel = vi.spyOn(mockToss, "cancel");
    const tossLook = vi.spyOn(mockToss, "getPayment");
    const dodoRefund = vi.spyOn(mockDodo, "createRefund");
    const res = await refundOf(b, order.id, 399);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "refunded", amount: 399 });
    expect(cancel).not.toHaveBeenCalled();
    expect(tossLook).not.toHaveBeenCalled();
    expect(dodoRefund).toHaveBeenCalledTimes(1);
    expect(dodoRefund.mock.calls[0]![0]).toMatchObject({ paymentId });
    expect(await db.prepare("SELECT status FROM orders WHERE id = ?").bind(order.id).first()).toEqual({ status: "refunded" });
  });

  it("a Dodo order without this deploy's Dodo → PAY_UNAVAILABLE, nothing sent anywhere", async () => {
    const db = useTestDb();
    const b = await member();
    const { id: userId } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
    const { order } = await dodoSale(db, testDodo("dodo_test"), { productId: "tarot", now: T0, userId });
    // Neither the mock nor Dodo keys (DODO_PAYMENTS_API_KEY unset): dodoProvider() is null.
    vi.stubEnv("STARLOG_PAY", "toss");
    const cancel = vi.spyOn(mockToss, "cancel");
    const dodoRefund = vi.spyOn(mockDodo, "createRefund");
    const res = await refundOf(b, order.id);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "PAY_UNAVAILABLE" });
    expect(cancel).not.toHaveBeenCalled();
    expect(dodoRefund).not.toHaveBeenCalled();
  });

  it("a payment under other Toss keys still goes to the operator (paidUnderOtherKeys): Toss is not asked", async () => {
    const db = useTestDb();
    const b = await member();
    const orderId = await buy(b);
    await db.prepare("UPDATE payments SET mode = 'test' WHERE order_id = ?").bind(orderId).run();
    const cancel = vi.spyOn(mockToss, "cancel");
    const res = await refundOf(b, orderId);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "NOT_REFUNDABLE", message: OTHER_KEYS_MESSAGE });
    expect(cancel).not.toHaveBeenCalled();
  });
});
