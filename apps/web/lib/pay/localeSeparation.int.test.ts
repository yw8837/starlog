import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as draw } from "@/app/api/tarot/draw/route";
import { POST as tarotReading } from "@/app/api/tarot/reading/route";
import { deleteAccount } from "@/lib/account/deletion";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { resetSpendState } from "@/lib/api/spend";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, useTestDb } from "@/lib/testing/p4";
import { productById } from "./catalog";
import { entitlements, grantSignupGift, reserveUnlock } from "./ledger";
import { createOrder, markPaid, orderHistory, type OrderRow } from "./orders";
import { tossPaidRecord } from "./providers/toss";
import { paidSale, seedUser } from "@/lib/testing/sales";
import { mockToss } from "./tossMock";

/**
 * Korean and English purchases never mix (plan 2026-12-07 task 2.9, design 5.11): a lot opens readings, and an order is
 * listed, in its own language only; a lot without an order (the signup gift) is Korean. Account deletion sees both.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");
const MODES = ["live", "play", "dodo_live"];

async function bothLanguages(): Promise<{ db: D1Binding; ko: OrderRow; en: OrderRow }> {
  const db = migratedTestD1();
  await seedUser(db);
  const ko = await paidSale(db, { productId: "tarot", locale: "ko", mode: "live", now: NOW });
  const en = await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_live", now: NOW + 1 });
  return { db, ko, en };
}

const reserve = (db: D1Binding, locale: "ko" | "en" | undefined, now: number) =>
  reserveUnlock(db, { userId: "u_1", productId: "tarot", currency: "paid", now, payMode: "live", modes: MODES, ...(locale ? { locale } : {}) });

describe("lots by locale", () => {
  it("a Korean request spends the Korean lot and never the English one", async () => {
    const { db, ko } = await bothLanguages();
    expect(await reserve(db, undefined, NOW + 2)).toMatchObject({ ok: true, allocations: [[`lot_${ko.id}`, 1]], mode: "live" });
    expect(await reserve(db, "ko", NOW + 3)).toEqual({ ok: false });
  });

  it("an English request spends the English lot and never the Korean one", async () => {
    const { db, en } = await bothLanguages();
    expect(await reserve(db, "en", NOW + 2)).toMatchObject({ ok: true, allocations: [[`lot_${en.id}`, 1]], mode: "dodo_live" });
    expect(await reserve(db, "en", NOW + 3)).toEqual({ ok: false });
  });

  it("the signup gift opens Korean readings only", async () => {
    const db = migratedTestD1();
    await seedUser(db);
    expect(await grantSignupGift(db, { userId: "u_1", kakaoKey: "k_u_1", now: NOW })).toBe(true);
    const gift = (locale: "ko" | "en") => reserveUnlock(db, { userId: "u_1", productId: "tarot", currency: "free", now: NOW + 1, payMode: "live", locale });
    expect(await gift("en")).toEqual({ ok: false });
    expect(await gift("ko")).toMatchObject({ ok: true, mode: null });
  });
});

describe("orderHistory and entitlements by locale", () => {
  it("Korean lists the KRW order only, English the USD order only, `all` both", async () => {
    const { db, ko, en } = await bothLanguages();
    expect((await orderHistory(db, "u_1")).map((row) => row.orderId)).toEqual([ko.id]);
    expect((await orderHistory(db, "u_1", 50, "ko")).map((row) => row.orderId)).toEqual([ko.id]);
    expect((await orderHistory(db, "u_1", 50, "en")).map((row) => [row.orderId, row.amount, row.currencyCode])).toEqual([[en.id, 399, "USD"]]);
    expect((await orderHistory(db, "u_1", 50, "all")).map((row) => row.orderId)).toEqual([en.id, ko.id]);
    // A Korean row carries no currencyCode: its shape is today's.
    expect(Object.keys((await orderHistory(db, "u_1"))[0]!)).not.toContain("currencyCode");

    expect((await entitlements(db, "u_1", NOW + 2)).unused.map((item) => item.orderId)).toEqual([ko.id]);
    expect((await entitlements(db, "u_1", NOW + 2, "en")).unused.map((item) => [item.orderId, item.refundable])).toEqual([[en.id, 399]]);
    expect((await entitlements(db, "u_1", NOW + 2, "all")).unused.map((item) => item.orderId).sort()).toEqual([en.id, ko.id].sort());
  });

  it("a reading being opened is listed in its own language only", async () => {
    const { db, en } = await bothLanguages();
    expect((await reserve(db, "en", NOW + 2)).ok).toBe(true);
    expect((await entitlements(db, "u_1", NOW + 3)).opening).toEqual([]);
    expect((await entitlements(db, "u_1", NOW + 3, "en")).opening).toEqual([{ productId: "tarot", currency: "paid", orderId: en.id }]);
  });
});

describe("through the Korean reading route", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    for (const [name, value] of Object.entries({
      STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_AI: "mock", ANTHROPIC_API_KEY: "",
      DODO_PAYMENTS_API_KEY: "dodo-key-for-locale-tests", DODO_ENV: "live_mode",
    })) vi.stubEnv(name, value);
    resetMemoryLimiter();
    resetDailyStore();
    resetSpendState();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    setTestDb(null);
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("with only an English purchase, a Korean paid reading answers NO_CREDIT and holds nothing", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.90");
    await loginAs(b, "only-english");
    const { id } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
    await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_live", now: NOW, userId: id });
    const { drawToken } = (await (await b.send(draw, "/api/tarot/draw", { body: { templateId: "self-flow", picks: [3, 30, 60] } })).json()) as { drawToken: string };
    const input = { topicId: "money", whoId: "me", whenId: "week", question: "", conditions: [], note: "" };
    const res = await b.send(tarotReading, "/api/tarot/reading", { body: { drawToken, input, unlock: { method: "paid" } } });
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ code: "NO_CREDIT" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM unlocks").first()).toEqual({ n: 0 });
  });
});

describe("account deletion sees every language", () => {
  beforeEach(() => mockToss.reset());

  /** An order paid through the mock Toss and recorded as the confirm records it: Korean, or English through Toss (the alternate). */
  async function paidOnToss(db: D1Binding, locale: "ko" | "en", now: number): Promise<OrderRow> {
    const product = productById("tarot")!;
    const order = await createOrder(db, {
      userId: "u_1", product, returnTo: locale === "ko" ? "/" : "/en", now,
      sale: { amount: product.krw, currencyCode: "KRW", provider: "toss", market: locale === "ko" ? "kr" : "intl", locale },
    });
    const payment = await mockToss.confirm({ paymentKey: `pk_${order.id}`, orderId: order.id, amount: product.krw });
    expect(await markPaid(db, order, tossPaidRecord(payment, "mock"), now)).toBe("paid");
    return order;
  }
  const statusOf = async (db: D1Binding, id: string) => (await db.prepare("SELECT status FROM orders WHERE id = ?").bind(id).first<{ status: string }>())!.status;

  it("refunds the Korean and the English purchase", async () => {
    const db = migratedTestD1();
    await seedUser(db);
    const ko = await paidOnToss(db, "ko", NOW);
    const en = await paidOnToss(db, "en", NOW + 1);
    expect(await deleteAccount(db, mockToss, { userId: "u_1", now: NOW + 2 }, null)).toEqual({ ok: true, refunded: 2 });
    expect([await statusOf(db, ko.id), await statusOf(db, en.id)]).toEqual(["refunded", "refunded"]);
  });

  it("refunds an English-only account too, never erasing it unrefunded", async () => {
    const db = migratedTestD1();
    await seedUser(db);
    const en = await paidOnToss(db, "en", NOW);
    expect(await deleteAccount(db, mockToss, { userId: "u_1", now: NOW + 1 }, null)).toEqual({ ok: true, refunded: 1 });
    expect(await statusOf(db, en.id)).toBe("refunded");
  });

  it("waits (PENDING) on an unrefunded live Dodo purchase: nothing is refunded, set aside or erased", async () => {
    const db = migratedTestD1();
    await seedUser(db);
    const ko = await paidOnToss(db, "ko", NOW);
    const en = await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_live", now: NOW + 1 });
    expect(await deleteAccount(db, mockToss, { userId: "u_1", now: NOW + 2 }, null)).toEqual({ ok: false, code: "PENDING" });
    expect([await statusOf(db, ko.id), await statusOf(db, en.id)]).toEqual(["paid", "paid"]);
    expect(await db.prepare("SELECT status FROM credit_lots WHERE order_id = ?").bind(en.id).first()).toEqual({ status: "active" });
    expect(await db.prepare("SELECT deleted_at FROM users WHERE id = 'u_1'").first()).toEqual({ deleted_at: null });
  });

  it("still sets a Dodo test purchase aside for the operator and deletes the account", async () => {
    const db = migratedTestD1();
    await seedUser(db);
    await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_test", now: NOW });
    expect(await deleteAccount(db, mockToss, { userId: "u_1", now: NOW + 1 }, null)).toEqual({ ok: true, refunded: 0 });
  });
});
