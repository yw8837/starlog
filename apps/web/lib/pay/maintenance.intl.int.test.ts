import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { dodoSale, testDodo } from "@/lib/testing/dodoSales";
import { seedUser } from "@/lib/testing/sales";
import { productById } from "./catalog";
import { DISPUTE_REMIND_AFTER_MS } from "./disputes";
import { DODO_REFUND_REASON, driveDodoRefund } from "./dodoRefunds";
import { lockPaidLotForRefund } from "./ledger";
import {
  ABANDON_AFTER_MS, DODO_ABANDON_AFTER_MS, DODO_CALLS_PER_RUN, DODO_DEADLINE_MS, DODO_EVENT_GIVE_UP_MS, DODO_EVENT_RETRY_AFTER_MS, PROVIDER_EVENT_KEEP_MS,
  RECORD_KEEP_MS, TOSS_CALLS_PER_RUN, runMaintenance,
} from "./maintenance";
import { createOrder, orderById } from "./orders";
import { MOCK_DODO_PRODUCT_IDS, mockDodo } from "./providers/dodoMock";
import { mockToss } from "./tossMock";

/**
 * The cron's Dodo steps (plan 2026-12-07 task 4.6) with a fake clock and counting clients (the in-memory Toss and Dodo,
 * their calls spied on): one case per step, the 25-hour abandon, the shared call budget (Dodo at most DODO_CALLS_PER_RUN,
 * Toss and Dodo together at most TOSS_CALLS_PER_RUN), Toss's count unchanged without Dodo work, and the purge of a deleted
 * account's refund and dispute rows after the record period.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
let db: D1Binding;
const dodo = testDodo("mock");

beforeEach(async () => {
  mockToss.reset();
  mockDodo.reset();
  db = migratedTestD1();
  await seedUser(db);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Every call the run makes to Dodo and to Toss, counted. */
function counters() {
  const dodoCalls = [vi.spyOn(mockDodo, "getCheckout"), vi.spyOn(mockDodo, "getPayment"), vi.spyOn(mockDodo, "createRefund"), vi.spyOn(mockDodo, "getDispute")];
  const tossCalls = [vi.spyOn(mockToss, "getPaymentByOrder"), vi.spyOn(mockToss, "getPayment"), vi.spyOn(mockToss, "confirm"), vi.spyOn(mockToss, "cancel")];
  const sum = (spies: ReturnType<typeof vi.spyOn>[]) => spies.reduce((n, spy) => n + spy.mock.calls.length, 0);
  return { dodo: () => sum(dodoCalls), toss: () => sum(tossCalls), tossLookUps: tossCalls[0]! };
}

/** A Dodo order in `status`, last moved at `at`; `paid`: the buyer paid at Dodo (its checkout holds the payment). */
async function dodoOrder(status: string, at: number, options: { paid?: boolean; createdAt?: number } = {}): Promise<string> {
  const order = await createOrder(db, {
    userId: "u_1", product: productById("tarot")!, returnTo: "/en", now: options.createdAt ?? at,
    sale: { amount: INTL_USD_CENTS.tarot, currencyCode: "USD", provider: "dodo", market: "intl", locale: "en" },
  });
  const { session_id } = await mockDodo.createCheckout({ productId: MOCK_DODO_PRODUCT_IDS.tarot!, orderId: order.id, returnUrl: "http://localhost/en/pay/success", cancelUrl: "http://localhost/en/pay/fail" });
  if (options.paid) mockDodo.pay(session_id);
  await db.prepare("UPDATE orders SET status = ?, provider_ref = ?, updated_at = ? WHERE id = ?").bind(status, session_id, at, order.id).run();
  return order.id;
}

/** A Korean order in `status`, last moved at `at` (Toss knows nothing of it: a look-up answers 404). */
async function tossOrder(status: string, at: number): Promise<string> {
  const order = await createOrder(db, { userId: "u_1", product: productById("tarot")!, returnTo: "/", now: at });
  await db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").bind(status, at, order.id).run();
  return order.id;
}

const statusOf = async (id: string) => (await orderById(db, id))!.status;
const event = (id: string, type: string, receivedAt: number, paymentRef: string | null = null, objectId: string | null = null) =>
  db
    .prepare("INSERT INTO provider_events (provider, event_id, type, payment_ref, object_id, received_at) VALUES ('dodo', ?, ?, ?, ?, ?)")
    .bind(id, type, paymentRef, objectId, receivedAt)
    .run();
const handledAt = async (id: string) => (await db.prepare("SELECT handled_at FROM provider_events WHERE event_id = ?").bind(id).first<{ handled_at: number | null }>())?.handled_at;
const alerts = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map(([line]) => JSON.parse(String(line)) as { evt: string; reason?: string });

describe("the cron's Dodo steps", () => {
  it("abandons a Dodo `created` order only after 25 hours (its checkout stays open a day); a Toss one after an hour, as before", async () => {
    const dodoYoung = await dodoOrder("created", NOW - 2 * HOUR);
    const dodoOld = await dodoOrder("created", NOW - 26 * HOUR);
    const tossYoung = await tossOrder("created", NOW - 2 * HOUR);
    expect(DODO_ABANDON_AFTER_MS).toBe(25 * HOUR);
    expect(ABANDON_AFTER_MS).toBe(HOUR);
    expect(await runMaintenance(db, mockToss, NOW, { dodo })).toMatchObject({ abandoned: 2 });
    expect([await statusOf(dodoYoung), await statusOf(dodoOld), await statusOf(tossYoung)]).toEqual(["created", "failed", "failed"]);
  });

  it("settles a Dodo order left `confirming` with Dodo, never with Toss", async () => {
    const id = await dodoOrder("confirming", NOW - 10 * MIN, { paid: true });
    const count = counters();
    expect(await runMaintenance(db, mockToss, NOW, { dodo })).toMatchObject({ dodoConfirming: 1, confirming: 0, failed: 0 });
    expect(await statusOf(id)).toBe("paid");
    expect(count.dodo()).toBe(2);
    expect(count.toss()).toBe(0);
  });

  it("drives a Dodo refund on: one Dodo finished since is applied", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW - HOUR });
    await lockPaidLotForRefund(db, order.id, NOW - HOUR + 1);
    mockDodo.refundsStartAs("pending");
    expect(await driveDodoRefund(db, dodo, order.id, NOW - HOUR + 2, DODO_REFUND_REASON.buyer)).toEqual({ state: "pending" });
    const { payment_key } = (await orderById(db, order.id))!;
    mockDodo.setRefundStatus((await mockDodo.getPayment(payment_key!)).refunds[0]!.refund_id, "succeeded");
    expect(await runMaintenance(db, mockToss, NOW, { dodo })).toMatchObject({ dodoRefunding: 1, failed: 0 });
    expect(await statusOf(order.id)).toBe("refunded");
  });

  it("sends the refund of a mismatched payment (B13: its row written by the settle, never claimed)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW - HOUR, amount: 450 });
    const send = vi.spyOn(mockDodo, "createRefund");
    expect(await runMaintenance(db, mockToss, NOW, { dodo })).toMatchObject({ dodoRefunding: 1 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(await statusOf(order.id)).toBe("refunded");
    expect(await db.prepare("SELECT amount, basis, status FROM provider_refunds WHERE order_id = ?").bind(order.id).first()).toEqual({ amount: 450, basis: "payment", status: "succeeded" });
  });

  it("handles an event left unhandled again; gives up (an alert, marked handled) on an unreadable one, one of no order of ours, one past 3 days; leaves a fresh one", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await dodoOrder("created", NOW - HOUR, { paid: true });
    const paymentId = (await mockDodo.getCheckout((await orderById(db, id))!.provider_ref!)).payment_id!;
    const old = NOW - DODO_EVENT_RETRY_AFTER_MS - 1;
    await event("ev_pay", "payment.succeeded", old, paymentId);
    await event("ev_unreadable", "unreadable", old);
    await event("ev_nobody", "refund.succeeded", old, "pay_unknown", "ref_unknown");
    await event("ev_ancient", "payment.succeeded", NOW - DODO_EVENT_GIVE_UP_MS - 1, "pay_unknown");
    await event("ev_fresh", "payment.succeeded", NOW - MIN, paymentId);
    expect(await runMaintenance(db, mockToss, NOW, { dodo })).toMatchObject({ dodoEvents: 1, dodoEventsGivenUp: 3 });
    expect(await statusOf(id)).toBe("paid");
    expect(await handledAt("ev_pay")).toBe(NOW);
    expect([await handledAt("ev_unreadable"), await handledAt("ev_nobody"), await handledAt("ev_ancient")]).toEqual([NOW, NOW, NOW]);
    expect(await handledAt("ev_fresh")).toBeNull();
    expect(alerts(alert).filter((line) => line.evt === "pay.dodo_event_given_up").map((line) => line.reason).sort()).toEqual(["no_order", "too_old", "unreadable"]);
    // Given up once: the next run does not try them again.
    const count = counters();
    await runMaintenance(db, mockToss, NOW + DODO_EVENT_RETRY_AFTER_MS, { dodo });
    expect(await handledAt("ev_fresh")).toBe(NOW + DODO_EVENT_RETRY_AFTER_MS);
    expect(count.dodo()).toBeLessThanOrEqual(2);
  });

  it("alerts two days before Dodo's respond_by, even for a dispute whose webhook came 8 days late (review S8); one Dodo does not answer for, from day 8 after opened_at; not a younger one", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { order, paymentId } = await dodoSale(db, dodo, { productId: "tarot", now: NOW - 9 * DAY });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW - 9 * DAY);
    const late = mockDodo.dispute(paymentId, "opened"); // respond_by: NOW + 1 day
    vi.useRealTimers();
    const dispute = (id: string, openedAt: number) =>
      db.prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, status, opened_at) VALUES (?, 'dodo', ?, 'pay_x', 'opened', ?)").bind(id, order.id, openedAt).run();
    await dispute(late, NOW - DAY);
    await dispute("dsp_old", NOW - DISPUTE_REMIND_AFTER_MS - 1);
    await dispute("dsp_young", NOW - 2 * DAY);
    const count = counters();
    expect(await runMaintenance(db, mockToss, NOW, { dodo })).toMatchObject({ disputeReminders: 2 });
    const listed = (alerts(alert).find((line) => line.evt === "pay.dodo_dispute_deadline") as unknown as { disputes: { disputeId: string; orderId: string }[] }).disputes;
    expect(listed.map((row) => row.disputeId).sort()).toEqual(["dsp_old", late].sort());
    expect(listed.every((row) => row.orderId === order.id)).toBe(true);
    expect(count.dodo()).toBe(3);
  });

  it("without Dodo, the reminder counts from opened_at (no Dodo call)", async () => {
    const alert = vi.spyOn(console, "error").mockImplementation(() => {});
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW - 9 * DAY });
    await db.prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, status, opened_at) VALUES ('dsp_old', 'dodo', ?, 'pay_x', 'opened', ?)").bind(order.id, NOW - DISPUTE_REMIND_AFTER_MS - 1).run();
    const count = counters();
    expect(await runMaintenance(db, mockToss, NOW)).toMatchObject({ disputeReminders: 1 });
    expect(alerts(alert).find((line) => line.evt === "pay.dodo_dispute_deadline")).toMatchObject({ disputes: [{ disputeId: "dsp_old", orderId: order.id }] });
    expect(count.dodo()).toBe(0);
  });

  it("deletes provider_events older than 90 days, keeps younger ones", async () => {
    await event("ev_90", "payment.succeeded", NOW - PROVIDER_EVENT_KEEP_MS - 1);
    await db.prepare("UPDATE provider_events SET handled_at = 1").run();
    await event("ev_89", "unreadable", NOW - PROVIDER_EVENT_KEEP_MS + DAY);
    await db.prepare("UPDATE provider_events SET handled_at = 1 WHERE event_id = 'ev_89'").run();
    expect(await runMaintenance(db, mockToss, NOW, { dodo })).toMatchObject({ providerEvents: 1 });
    expect((await db.prepare("SELECT event_id FROM provider_events").all()).results).toEqual([{ event_id: "ev_89" }]);
  });
});

describe("the shared call budget", () => {
  it("with 20 Dodo orders waiting: at most DODO_CALLS_PER_RUN Dodo calls, Toss and Dodo together never over TOSS_CALLS_PER_RUN", async () => {
    for (let n = 0; n < 20; n++) await dodoOrder("confirming", NOW - 10 * MIN - n, { paid: true });
    for (let n = 0; n < 35; n++) await tossOrder("confirming", NOW - HOUR + n);
    const count = counters();
    const report = await runMaintenance(db, mockToss, NOW, { dodo });
    expect(count.dodo()).toBe(DODO_CALLS_PER_RUN);
    expect(report.dodoConfirming).toBe(DODO_CALLS_PER_RUN / 2);
    expect(count.dodo() + count.toss()).toBeLessThanOrEqual(TOSS_CALLS_PER_RUN);
    expect(count.toss()).toBeGreaterThan(0);
  });

  it("on time: Dodo stops at its own DODO_DEADLINE_MS, and Toss still gets its whole TOSS_DEADLINE_MS after it (review S2)", async () => {
    for (let n = 0; n < 20; n++) await dodoOrder("confirming", NOW - 10 * MIN - n, { paid: true });
    for (let n = 0; n < 5; n++) await tossOrder("confirming", NOW - HOUR + n);
    // Every Dodo and Toss call takes CRON_TOSS_TIMEOUT_MS (8 s) on the run's clock.
    let t = 0;
    const getCheckout = mockDodo.getCheckout.bind(mockDodo);
    vi.spyOn(mockDodo, "getCheckout").mockImplementation(async (...args) => {
      t += 8_000;
      return getCheckout(...args);
    });
    const getPayment = mockDodo.getPayment.bind(mockDodo);
    vi.spyOn(mockDodo, "getPayment").mockImplementation(async (...args) => {
      t += 8_000;
      return getPayment(...args);
    });
    const byOrder = mockToss.getPaymentByOrder.bind(mockToss);
    vi.spyOn(mockToss, "getPaymentByOrder").mockImplementation(async (...args) => {
      t += 8_000;
      return byOrder(...args);
    });
    const report = await runMaintenance(db, mockToss, NOW, { dodo, clock: () => t });
    expect(DODO_DEADLINE_MS).toBe(30_000);
    // Dodo: orders started at 0 s and 16 s; none at 32 s.
    expect(report.dodoConfirming).toBe(2);
    // Toss: all five, from 32 s on (its 75 s count from there).
    expect(report.confirming).toBe(5);
  });

  it("with no Dodo work, Toss makes as many calls as without the Dodo steps", async () => {
    const seed = async () => {
      for (let n = 0; n < 35; n++) await tossOrder("confirming", NOW - HOUR + n);
    };
    await seed();
    const withDodo = counters();
    await runMaintenance(db, mockToss, NOW, { dodo });
    const tossWithDodo = withDodo.toss();
    const dodoCalls = withDodo.dodo();
    vi.restoreAllMocks();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mockToss.reset();
    db = migratedTestD1();
    await seedUser(db);
    await seed();
    const withoutDodo = counters();
    await runMaintenance(db, mockToss, NOW);
    expect(tossWithDodo).toBe(withoutDodo.toss());
    expect(dodoCalls).toBe(0);
  });
});

describe("the purge of a deleted account (Stage 3 review N6)", () => {
  async function erasedWithDodoRows(userId: string, orderAt: number): Promise<string> {
    await seedUser(db, userId);
    await db.prepare("UPDATE users SET deleted_at = ?, erased_at = ? WHERE id = ?").bind(orderAt, orderAt, userId).run();
    const orderId = `ord_${userId}_000000000000`;
    await db
      .prepare(
        `INSERT INTO orders (id, user_id, product_id, amount_krw, order_name, status, return_to, withdrawal_ack_at, created_at, updated_at, currency_code, provider, market, locale)
         VALUES (?, ?, 'tarot', 399, 'Tarot', 'refunded', '/en', 0, ?, ?, 'USD', 'dodo', 'intl', 'en')`,
      )
      .bind(orderId, userId, orderAt, orderAt)
      .run();
    await db
      .prepare(
        `INSERT INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review, created_at, updated_at)
         VALUES (?, ?, 'dodo', ?, 'pay_x', 399, 'USD', 'order', 'succeeded', 'ours', 0, ?, ?)`,
      )
      .bind(`pr_${userId}`, `ref_${userId}`, orderId, orderAt, orderAt)
      .run();
    await db.prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, status, opened_at, closed_at) VALUES (?, 'dodo', ?, 'pay_x', 'lost', ?, ?)").bind(`dsp_${userId}`, orderId, orderAt, orderAt).run();
    return orderId;
  }
  const rowsOf = async (orderId: string) => [
    (await db.prepare("SELECT COUNT(*) AS n FROM provider_refunds WHERE order_id = ?").bind(orderId).first<{ n: number }>())!.n,
    (await db.prepare("SELECT COUNT(*) AS n FROM disputes WHERE order_id = ?").bind(orderId).first<{ n: number }>())!.n,
  ];

  it("removes its refund and dispute rows after the record period, not before", async () => {
    const old = await erasedWithDodoRows("u_old", NOW - RECORD_KEEP_MS - 1);
    const recent = await erasedWithDodoRows("u_recent", NOW - RECORD_KEEP_MS + DAY);
    expect(await runMaintenance(db, null, NOW)).toMatchObject({ purgedAccounts: 1, failed: 0 });
    expect(await rowsOf(old)).toEqual([0, 0]);
    expect(await rowsOf(recent)).toEqual([1, 1]);
  });
});
