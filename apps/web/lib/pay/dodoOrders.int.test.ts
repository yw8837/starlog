import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { seedUser } from "@/lib/testing/sales";
import { productById } from "./catalog";
import { DODO_CLAIM_STALE_MS, settleDodoOrder } from "./dodoOrders";
import { reserveUnlock } from "./ledger";
import { RECONCILE_AFTER_MS, createOrder, markPaid, orderById, type OrderRow } from "./orders";
import type { PaidRecord, PaymentProvider } from "./providers/types";

/**
 * Paying a Dodo order (plan 2026-12-07 task 3.6; design 5.3, B13): the claim, what the provider says, and each outcome.
 * The provider is a fake here: nothing is sent anywhere.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");

type Answer = PaidRecord | "pending" | "failed" | Error;

/** Answers `first`, then each of `rest` in turn, then the last one again. */
function fakeProvider(first: Answer, ...rest: Answer[]): PaymentProvider & { asked: Array<string | null> } {
  const asked: Array<string | null> = [];
  const answers = [first, ...rest];
  return {
    id: "dodo",
    mode: "dodo_test",
    asked,
    async fetchPaid(_order, ref) {
      asked.push(ref);
      const answer = (answers.length > 1 ? answers.shift() : answers[0]) ?? first;
      if (answer instanceof Error) throw answer;
      return answer;
    },
    refunded: async () => null,
    refund: async () => ({ failed: "NOT_IN_THIS_TEST" }),
  };
}

const paid = (over: Partial<PaidRecord> = {}): PaidRecord => ({
  provider: "dodo", paymentRef: "pay_fake_1", amount: INTL_USD_CENTS.tarot, currencyCode: "USD", mode: "dodo_test",
  approvedAt: "2026-12-09T03:00:00Z", status: "succeeded", method: "card", receiptUrl: null, ...over,
});

async function dodoOrder(db: D1Binding, userId = "u_1"): Promise<OrderRow> {
  const order = await createOrder(db, {
    userId, product: productById("tarot")!, returnTo: "/en", now: NOW,
    sale: { amount: INTL_USD_CENTS.tarot, currencyCode: "USD", provider: "dodo", market: "intl", locale: "en" },
  });
  await db.prepare("UPDATE orders SET provider_ref = 'cks_fake_1' WHERE id = ?").bind(order.id).run();
  return (await orderById(db, order.id))!;
}

async function setup(): Promise<{ db: D1Binding; order: OrderRow }> {
  const db = migratedTestD1();
  await seedUser(db);
  return { db, order: await dodoOrder(db) };
}

const count = async (db: D1Binding, sql: string, ...binds: unknown[]) => ((await db.prepare(sql).bind(...binds).first<{ n: number }>())?.n ?? 0);
const refundRows = (db: D1Binding) =>
  db.prepare("SELECT provider, order_id, payment_ref, amount, currency_code, basis, status, origin, refund_ref, needs_review FROM provider_refunds").all().then((r) => r.results);

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("settleDodoOrder", () => {
  it("paid, same amount and currency: the order is paid, the payment recorded with its Dodo mode, the lot granted", async () => {
    const { db, order } = await setup();
    const provider = fakeProvider(paid());
    expect(await settleDodoOrder(db, provider, order, "pay_fake_1", NOW + 1)).toMatchObject({ outcome: "paid", order: { status: "paid", payment_key: "pay_fake_1" } });
    expect(provider.asked).toEqual(["pay_fake_1"]);
    expect(await db.prepare("SELECT payment_key, total_amount, currency_code, mode FROM payments WHERE order_id = ?").bind(order.id).first()).toEqual({
      payment_key: "pay_fake_1", total_amount: 399, currency_code: "USD", mode: "dodo_test",
    });
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots WHERE order_id = ?", order.id)).toBe(1);
    expect(await refundRows(db)).toEqual([]);
  });

  it("the paid order opens an English reading and never a Korean one (2.9)", async () => {
    const { db, order } = await setup();
    await settleDodoOrder(db, fakeProvider(paid()), order, null, NOW + 1);
    const reserve = (locale: "ko" | "en") =>
      reserveUnlock(db, { userId: "u_1", productId: "tarot", currency: "paid", now: NOW + 2, payMode: "live", modes: ["live", "play", "dodo_test"], locale });
    expect(await reserve("ko")).toEqual({ ok: false });
    expect(await reserve("en")).toMatchObject({ ok: true, allocations: [[`lot_${order.id}`, 1]], mode: "dodo_test" });
  });

  it("B13: paid 450 for a 399 order → no lot, no payment row, refunding AMOUNT_MISMATCH, a refund row of what was paid, an ops alert", async () => {
    const { db, order } = await setup();
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await settleDodoOrder(db, fakeProvider(paid({ amount: 450 })), order, "pay_fake_1", NOW + 1)).toMatchObject({
      outcome: "mismatch", order: { status: "refunding", fail_code: "AMOUNT_MISMATCH", payment_key: "pay_fake_1" },
    });
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots WHERE order_id = ?", order.id)).toBe(0);
    expect(await count(db, "SELECT COUNT(*) AS n FROM payments")).toBe(0);
    expect(await refundRows(db)).toEqual([
      { provider: "dodo", order_id: order.id, payment_ref: "pay_fake_1", amount: 450, currency_code: "USD", basis: "payment", status: "sending", origin: "ours", refund_ref: null, needs_review: 0 },
    ]);
    const alerted = alert.mock.calls.map(([line]) => JSON.parse(String(line)));
    expect(alerted).toContainEqual({ evt: "pay.dodo_amount_mismatch", orderId: order.id, order: { amount: 399, currency: "USD" }, paid: { amount: 450, currency: "USD" } });
  });

  it("B13: paid in EUR → the refund row is in EUR, the amount as paid", async () => {
    const { db, order } = await setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await settleDodoOrder(db, fakeProvider(paid({ amount: 375, currencyCode: "EUR" })), order, "pay_fake_1", NOW + 1)).toMatchObject({ outcome: "mismatch" });
    expect(await refundRows(db)).toMatchObject([{ amount: 375, currency_code: "EUR", basis: "payment" }]);
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots")).toBe(0);
  });

  it("a mismatch settled twice writes one refund row", async () => {
    const { db, order } = await setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await settleDodoOrder(db, fakeProvider(paid({ amount: 450 })), order, "pay_fake_1", NOW + 1);
    expect(await settleDodoOrder(db, fakeProvider(paid({ amount: 450 })), order, "pay_fake_1", NOW + 2)).toMatchObject({ outcome: "closed" });
    expect(await refundRows(db)).toHaveLength(1);
  });

  it("paid for an account deleted meanwhile → refunding ACCOUNT_DELETED, nothing granted, the same basis-payment row", async () => {
    const { db, order } = await setup();
    await db.prepare("UPDATE users SET deleted_at = ? WHERE id = 'u_1'").bind(NOW).run();
    expect(await settleDodoOrder(db, fakeProvider(paid()), order, "pay_fake_1", NOW + 1)).toMatchObject({
      outcome: "orphaned", order: { status: "refunding", fail_code: "ACCOUNT_DELETED" },
    });
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots")).toBe(0);
    expect(await refundRows(db)).toEqual([
      { provider: "dodo", order_id: order.id, payment_ref: "pay_fake_1", amount: 399, currency_code: "USD", basis: "payment", status: "sending", origin: "ours", refund_ref: null, needs_review: 0 },
    ]);
  });

  it("failed → the order is failed; a later payment on it is still accepted (as Play)", async () => {
    const { db, order } = await setup();
    expect(await settleDodoOrder(db, fakeProvider("failed"), order, "pay_fake_0", NOW + 1)).toMatchObject({ outcome: "failed", order: { status: "failed", fail_code: "PAYMENT_FAILED" } });
    const failed = (await orderById(db, order.id))!;
    expect(await settleDodoOrder(db, fakeProvider(paid()), failed, "pay_fake_1", NOW + 2)).toMatchObject({ outcome: "paid", order: { status: "paid", fail_code: null } });
  });

  it("pending → the order stays unpaid (created again, so the next call may settle it)", async () => {
    const { db, order } = await setup();
    expect(await settleDodoOrder(db, fakeProvider("pending"), order, null, NOW + 1)).toMatchObject({ outcome: "pending", order: { status: "created" } });
    expect(await settleDodoOrder(db, fakeProvider(paid()), order, "pay_fake_1", NOW + 2)).toMatchObject({ outcome: "paid" });
  });

  it("the look-up throws → the claim is released (created) and the error passed on", async () => {
    const { db, order } = await setup();
    await expect(settleDodoOrder(db, fakeProvider(new Error("no answer")), order, null, NOW + 1)).rejects.toThrow("no answer");
    expect(await orderById(db, order.id)).toMatchObject({ status: "created" });
  });

  it("two concurrent calls → one payment, one lot; the other call is told it is busy", async () => {
    const { db, order } = await setup();
    const outcomes = await Promise.all([
      settleDodoOrder(db, fakeProvider(paid()), order, "pay_fake_1", NOW + 1),
      settleDodoOrder(db, fakeProvider(paid()), order, "pay_fake_1", NOW + 1),
    ]);
    expect(outcomes.map((o) => o.outcome).sort()).toEqual(["busy", "paid"]);
    expect(await count(db, "SELECT COUNT(*) AS n FROM payments")).toBe(1);
    expect(await count(db, "SELECT COUNT(*) AS n FROM credit_lots")).toBe(1);
  });

  it("a claim left `confirming` by a crash is taken again after DODO_CLAIM_STALE_MS (longer than two 30 s calls), not before", async () => {
    const { db, order } = await setup();
    await db.prepare("UPDATE orders SET status = 'confirming', updated_at = ? WHERE id = ?").bind(NOW, order.id).run();
    const provider = fakeProvider(paid());
    expect(await settleDodoOrder(db, provider, order, "pay_fake_1", NOW + 1)).toMatchObject({ outcome: "busy" });
    expect(provider.asked).toEqual([]);
    expect(DODO_CLAIM_STALE_MS).toBeGreaterThan(2 * 30_000);
    expect(DODO_CLAIM_STALE_MS).toBeGreaterThan(RECONCILE_AFTER_MS);
    expect(await settleDodoOrder(db, provider, order, "pay_fake_1", NOW + DODO_CLAIM_STALE_MS - 1)).toMatchObject({ outcome: "busy" });
    expect(provider.asked).toEqual([]);
    expect(await settleDodoOrder(db, provider, order, "pay_fake_1", NOW + DODO_CLAIM_STALE_MS)).toMatchObject({ outcome: "paid" });
  });

  it("a paid order is left alone and the provider is not asked", async () => {
    const { db, order } = await setup();
    await settleDodoOrder(db, fakeProvider(paid()), order, "pay_fake_1", NOW + 1);
    const provider = fakeProvider(paid());
    expect(await settleDodoOrder(db, provider, order, "pay_fake_1", NOW + 2)).toMatchObject({ outcome: "closed", order: { status: "paid" } });
    expect(provider.asked).toEqual([]);
  });

  it("refuses an order that is not Dodo's (a Toss order is never settled here)", async () => {
    const db = migratedTestD1();
    await seedUser(db);
    const toss = await createOrder(db, { userId: "u_1", product: productById("tarot")!, returnTo: "/", now: NOW });
    const provider = fakeProvider(paid());
    await expect(settleDodoOrder(db, provider, toss, "pay_fake_1", NOW + 1)).rejects.toThrow(/not a Dodo order/);
    expect(provider.asked).toEqual([]);
    expect(await orderById(db, toss.id)).toMatchObject({ status: "created" });
  });

  it("a slow caller whose claim was taken over never undoes the new claim (pending or failed)", async () => {
    for (const late of ["pending", "failed"] as const) {
      const { db, order } = await setup();
      const first = deferred();
      const second = deferred();
      const slowA = slowProvider(first.promise);
      const slowB = slowProvider(second.promise);
      const a = settleDodoOrder(db, slowA, order, null, NOW + 1);
      await vi.waitFor(() => expect(slowA.calls).toBe(1));
      const takeover = NOW + 1 + DODO_CLAIM_STALE_MS;
      const b = settleDodoOrder(db, slowB, order, null, takeover);
      await vi.waitFor(() => expect(slowB.calls).toBe(1));
      first.resolve(late);
      expect(await a, late).toMatchObject({ outcome: "busy", order: { status: "confirming", updated_at: takeover, fail_code: null } });
      second.resolve(paid());
      expect(await b, late).toMatchObject({ outcome: "paid", order: { status: "paid" } });
    }
  });

  it("an orphaned payment whose refund row was never written (a crash) gets it on the next call, once", async () => {
    const { db, order } = await setup();
    await db.prepare("UPDATE users SET deleted_at = ? WHERE id = 'u_1'").bind(NOW).run();
    expect(await markPaid(db, order, paid(), NOW + 1)).toBe("orphaned");
    expect(await refundRows(db)).toEqual([]);
    const provider = fakeProvider(paid());
    expect(await settleDodoOrder(db, provider, order, "pay_fake_1", NOW + 2)).toMatchObject({ outcome: "closed", order: { status: "refunding", fail_code: "ACCOUNT_DELETED" } });
    expect(provider.asked).toEqual([]);
    expect(await refundRows(db)).toEqual([
      { provider: "dodo", order_id: order.id, payment_ref: "pay_fake_1", amount: 399, currency_code: "USD", basis: "payment", status: "sending", origin: "ours", refund_ref: null, needs_review: 0 },
    ]);
    await db.prepare("UPDATE provider_refunds SET status = 'succeeded'").run();
    await settleDodoOrder(db, provider, order, "pay_fake_1", NOW + 3);
    expect(await refundRows(db)).toHaveLength(1);
  });
});

function deferred(): { promise: Promise<Answer>; resolve: (answer: Answer) => void } {
  let resolve: (answer: Answer) => void = () => {};
  const promise = new Promise<Answer>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

/** A provider whose one answer arrives when `answer` settles (a slow Dodo). */
function slowProvider(answer: Promise<Answer>): PaymentProvider & { calls: number } {
  const slow: PaymentProvider & { calls: number } = {
    id: "dodo",
    mode: "dodo_test",
    calls: 0,
    async fetchPaid() {
      slow.calls += 1;
      const result = await answer;
      if (result instanceof Error) throw result;
      return result;
    },
    refunded: async () => null,
    refund: async () => ({ failed: "NOT_IN_THIS_TEST" }),
  };
  return slow;
}
