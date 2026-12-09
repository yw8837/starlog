import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cron } from "@/app/api/internal/maintenance/route";
import { POST as confirmPost } from "@/app/api/pay/confirm/route";
import { GET as ordersGet } from "@/app/api/pay/orders/route";
import { POST as webhook } from "@/app/api/pay/webhook/route";
import { deleteAccount } from "@/lib/account/deletion";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { productById } from "./catalog";
import { createOrder, confirmOrder, markPaid, orderById, reconcileConfirming, type OrderStatus } from "./orders";
import { reconcileRefunding, syncOrderWithToss } from "./refunds";
import type { TossPayment } from "./tossTypes";
import { mockToss } from "./tossMock";

/**
 * R11 (plan 2026-12-07 task 2.11): Toss is asked only about Toss orders. A Dodo order left `confirming` or `refunding`, or held
 * by an account being deleted, never reaches the Toss client (here one that fails the test when called): the cron's two
 * reconcile queries, the deletion's reconcile and the order GET (one order, and the history's reconcile) all keep to
 * `provider = 'toss'`. Stages 3 and 4 give a Dodo order its own path (task 4.5, 4.6: settled with Dodo, here the in-memory
 * one, STARLOG_PAY=mock). The Toss and Play cases stay pinned in app/api/pay/pay.characterisation.int.test.ts.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");
const HOUR = 60 * 60_000;
const CRON_SECRET = "cron-secret-for-toss-only-0123456789";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({ STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_CRON_SECRET: CRON_SECRET })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  resetDailyStore();
  mockToss.reset();
  // A Toss client that fails the test when called.
  for (const method of ["confirm", "cancel", "getPayment", "getPaymentByOrder"] as const) {
    vi.spyOn(mockToss, method).mockImplementation(() => {
      throw new Error(`Toss ${method} called for a non-Toss order`);
    });
  }
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function expectTossUntouched(): void {
  for (const method of ["confirm", "cancel", "getPayment", "getPaymentByOrder"] as const) {
    expect(vi.mocked(mockToss[method]), method).not.toHaveBeenCalled();
  }
}

/** A Dodo order of `userId` in `status`, last moved an hour ago (past every reconcile wait); with a Dodo payment when refunding. */
async function dodoOrder(db: D1Binding, userId: string, status: OrderStatus): Promise<string> {
  const product = productById("tarot")!;
  const order = await createOrder(db, {
    userId, product, returnTo: "/en", now: T0 - HOUR,
    sale: { amount: 399, currencyCode: "USD", provider: "dodo", market: "intl", locale: "en" },
  });
  await db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").bind(status, T0 - HOUR, order.id).run();
  if (status === "refunding") {
    await db
      .prepare("INSERT INTO payments (payment_key, order_id, total_amount, status, mode, currency_code, updated_at) VALUES (?, ?, 399, 'succeeded', 'dodo_test', 'USD', ?)")
      .bind(`pay_${order.id}`, order.id, T0 - HOUR)
      .run();
  }
  return order.id;
}

async function member(db: D1Binding): Promise<{ b: Browser; userId: string }> {
  const b = browser("198.51.100.120");
  await loginAs(b, "toss-only");
  const { id } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
  return { b, userId: id };
}
const statusOf = async (db: D1Binding, id: string) => (await db.prepare("SELECT status FROM orders WHERE id = ?").bind(id).first<{ status: string }>())!.status;
const runCron = () => cron(new Request("http://localhost/api/internal/maintenance", { method: "POST", headers: { authorization: `Bearer ${CRON_SECRET}` } }));

describe("Toss is asked about Toss orders only (R11)", () => {
  it("the cron never sends a Dodo order in `confirming` or `refunding` to Toss (Dodo settles it: task 4.6)", async () => {
    const db = useTestDb();
    const { userId } = await member(db);
    const confirming = await dodoOrder(db, userId, "confirming");
    const refunding = await dodoOrder(db, userId, "refunding");
    const res = await runCron();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ confirming: 0, refunding: 0 });
    expectTossUntouched();
    // Dodo's own path: the confirming order has no checkout at Dodo yet, so it goes back to `created` (task 4.6); the
    // refunding one was paid under other Dodo keys (dodo_test, this deploy runs the mock) and is left to the operator.
    expect([await statusOf(db, confirming), await statusOf(db, refunding)]).toEqual(["created", "refunding"]);
  });

  it("account deletion never sends a Dodo order in flight to Toss", async () => {
    const db = useTestDb();
    const { userId } = await member(db);
    const confirming = await dodoOrder(db, userId, "confirming");
    await deleteAccount(db, mockToss, { userId, now: T0 }, null);
    expectTossUntouched();
    // Settled with Dodo first (Stage 2 review S4, task 4.5): no checkout at Dodo, so it went back to `created`, and the
    // deletion then closed it with the account (ACCOUNT_DELETED), instead of holding the deletion up for good.
    expect(await db.prepare("SELECT status, fail_code FROM orders WHERE id = ?").bind(confirming).first()).toEqual({ status: "failed", fail_code: "ACCOUNT_DELETED" });
  });

  it("the order GET (one order, and the history's reconcile) never asks Toss about a Dodo order", async () => {
    const db = useTestDb();
    const { b, userId } = await member(db);
    const confirming = await dodoOrder(db, userId, "confirming");
    const refunding = await dodoOrder(db, userId, "refunding");
    for (const id of [confirming, refunding]) {
      const res = await b.send(ordersGet, `/api/pay/orders?id=${id}`);
      expect(res.status).toBe(200);
    }
    expect((await b.send(ordersGet, "/api/pay/orders")).status).toBe(200);
    expectTossUntouched();
  });
});

describe("confirm and webhook keep to Toss orders; a payment is recorded only in its order's currency (B1)", () => {
  it("POST /api/pay/confirm refuses a Dodo order without sending Toss a confirm", async () => {
    const db = useTestDb();
    const { b, userId } = await member(db);
    const id = await dodoOrder(db, userId, "created");
    const res = await b.send(confirmPost, "/api/pay/confirm", { body: { paymentKey: "pk_not_toss", orderId: id, amount: 399 }, origin: true });
    expect(res.status).toBe(400);
    expectTossUntouched();
    expect(await statusOf(db, id)).toBe("created");
  });

  it("the Toss webhook ignores a Dodo order: Toss is not asked and nothing changes", async () => {
    const db = useTestDb();
    const { userId } = await member(db);
    const id = await dodoOrder(db, userId, "confirming");
    const res = await browser("203.0.113.200").send(webhook, "/api/pay/webhook", { body: { eventType: "PAYMENT_STATUS_CHANGED", data: { paymentKey: "pk_not_toss", orderId: id, status: "DONE" } } });
    expect(res.status).toBe(200);
    expectTossUntouched();
    expect(await statusOf(db, id)).toBe("confirming");
  });

  it("confirmOrder, syncOrderWithToss and the reconciles leave a Dodo order alone", async () => {
    const db = useTestDb();
    const { userId } = await member(db);
    const created = await dodoOrder(db, userId, "created");
    const confirming = await dodoOrder(db, userId, "confirming");
    const refunding = await dodoOrder(db, userId, "refunding");
    const outcome = await confirmOrder(db, mockToss, { order: (await orderById(db, created))!, paymentKey: "pk_not_toss", amount: 399, now: T0 });
    expect(outcome).toMatchObject({ ok: false, code: "BAD_REQUEST" });
    const done = { paymentKey: "pk_not_toss", orderId: created, status: "DONE", totalAmount: 399 } as TossPayment;
    await syncOrderWithToss(db, mockToss, (await orderById(db, created))!, done, T0);
    await reconcileConfirming(db, mockToss, (await orderById(db, confirming))!, T0, { force: true });
    await reconcileRefunding(db, mockToss, (await orderById(db, refunding))!, T0);
    expectTossUntouched();
    expect([await statusOf(db, created), await statusOf(db, confirming), await statusOf(db, refunding)]).toEqual(["created", "confirming", "refunding"]);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM payments WHERE order_id = ?").bind(created).first<{ n: number }>()).toEqual({ n: 0 });
  });

  it("markPaid refuses a payment in another currency than the order's: nothing is recorded or granted", async () => {
    const db = useTestDb();
    const { userId } = await member(db);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const order = await createOrder(db, { userId, product: productById("tarot")!, returnTo: "/tarot/result", now: T0 });
    const usd = { provider: "dodo", paymentRef: "pay_usd", amount: order.amount_krw, currencyCode: "USD", mode: "dodo_test", approvedAt: null, status: "succeeded", method: null, receiptUrl: null } as const;
    await expect(markPaid(db, order, usd, T0)).rejects.toThrow(/currency/);
    expect(await statusOf(db, order.id)).toBe("created");
    expect(await db.prepare("SELECT COUNT(*) AS n FROM payments WHERE order_id = ?").bind(order.id).first<{ n: number }>()).toEqual({ n: 0 });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM credit_lots WHERE order_id = ?").bind(order.id).first<{ n: number }>()).toEqual({ n: 0 });
  });
});
