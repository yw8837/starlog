import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as followup } from "@/app/api/followup/route";
import { POST as deepReading } from "@/app/api/premium/tarot-deep/reading/route";
import { POST as deepTeaser } from "@/app/api/premium/tarot-deep/teaser/route";
import { POST as draw } from "@/app/api/tarot/draw/route";
import { POST as tarotReading } from "@/app/api/tarot/reading/route";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { resetSpendState } from "@/lib/api/spend";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { openChapter } from "@/lib/security/chapterToken";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, useTestDb, type Browser, type Handler } from "@/lib/testing/p4";
import type { ProductId } from "./catalog";
import type { PayMode } from "./providers/types";
import { paidSale } from "@/lib/testing/sales";

/**
 * R10 (plan 2026-12-07 task 2.10): the paid verdict follows the payment of the lot a reading opens with. A production deploy
 * on Toss live keys and Dodo test keys: a lot paid in Dodo test mode charged nobody, so its readings are held to the free
 * limits like a test-key purchase (standard reading, premium reading, buyer preview); a Toss live lot is paid, as today.
 * Korean routes take Korean lots only (task 2.9), so the Dodo test lot is seeded on a Korean order: the verdict reads the
 * lot's payments.mode alone.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");
const SIGNING = "signing-secret-for-unbacked-by-lot-0123456789";
const MONEY_INPUT = { topicId: "money", whoId: "me", whenId: "week", question: "", conditions: [], note: "" };
const DEEP_INPUT = {
  topicId: "money", whoId: "me", whenId: "month", question: "",
  conditions: [{ label: "지금 상황", value: "수입이 들쭉날쭉" }], note: "이번 달 카드값이 많이 나왔어요",
};
const DEEP_PICKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_AI: "mock", ANTHROPIC_API_KEY: "", STARLOG_PREMIUM: "on",
    STARLOG_SIGNING_SECRET: SIGNING, STARLOG_ACCOUNT_SECRET: "account-secret-for-unbacked-by-lot-0123456789", KRW_PER_USD: "1400",
  })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  resetDailyStore();
  resetSpendState();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

let ipSeq = 0;

/** A member holding one purchase of `productId` paid in `mode`; then the deploy runs production on Toss live + Dodo test keys. */
async function holding(productId: ProductId, mode: PayMode): Promise<{ db: D1Binding; b: Browser; orderId: string }> {
  const db = useTestDb();
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  await loginAs(b, `lot-${ipSeq}`);
  const { id } = (await db.prepare("SELECT id FROM users ORDER BY created_at DESC LIMIT 1").first<{ id: string }>())!;
  const order = await paidSale(db, { productId, locale: "ko", mode, now: NOW, userId: id });
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("STARLOG_PAY", "");
  vi.stubEnv("NEXT_PUBLIC_TOSS_CLIENT_KEY", "live_gck_unbacked_by_lot_0000");
  vi.stubEnv("TOSS_SECRET_KEY", "live_gsk_unbacked_by_lot_0000");
  vi.stubEnv("DODO_PAYMENTS_API_KEY", "dodo-test-key-for-unbacked-by-lot");
  vi.stubEnv("DODO_ENV", "test_mode");
  b.jar.set("__Host-sl_sid", b.jar.get("sl_sid")!);
  return { db, b, orderId: order.id };
}
const noBudget = () => vi.stubEnv("BETA_DAILY_BUDGET_KRW", "0");

const one = (db: D1Binding, sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).first();
const lotOf = (db: D1Binding, orderId: string) => one(db, "SELECT status, units_left FROM credit_lots WHERE order_id = ?", orderId);

async function openTarot(b: Browser): Promise<Response> {
  const { drawToken } = (await (await b.send(draw, "/api/tarot/draw", { body: { templateId: "self-flow", picks: [3, 30, 60] } })).json()) as { drawToken: string };
  return b.send(tarotReading, "/api/tarot/reading", { body: { drawToken, input: MONEY_INPUT, unlock: { method: "paid" } } });
}
const deepDraw = async (b: Browser) =>
  ((await (await b.send(draw, "/api/tarot/draw", { body: { templateId: "deep-tarot", picks: DEEP_PICKS } })).json()) as { drawToken: string }).drawToken;

/** Writes every part of a premium reading with the purchase: the last answer. */
async function finishPremium(b: Browser, handler: Handler, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  let res = (await (await b.send(handler, "/r", { body })).json()) as Record<string, unknown>;
  while (res.status === "continue") res = (await (await b.send(handler, "/r", { body: { ...body, resume: res.resume } })).json()) as Record<string, unknown>;
  return res;
}

const paidOf = async (opened: { chapterToken: string; reading: unknown }) =>
  (await openChapter(opened.chapterToken, opened.reading, SIGNING, Date.now()))?.ctx.paid;

describe("Toss live keys + a Dodo test-mode lot: held like a free reading", () => {
  it("a standard reading: the free day's budget refuses it and the lot is left unspent and unreserved", async () => {
    const { db, b, orderId } = await holding("tarot", "dodo_test");
    noBudget();
    const res = await openTarot(b);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: "budget" });
    expect(await lotOf(db, orderId)).toEqual({ status: "active", units_left: 1 });
    expect(await one(db, "SELECT COUNT(*) AS n FROM unlocks WHERE status = 'reserved'")).toEqual({ n: 0 });
  });

  it("a standard reading within the budget opens, unpaid (its follow-ups are booked like a free one's)", async () => {
    const { b } = await holding("tarot", "dodo_test");
    const res = await openTarot(b);
    expect(res.status).toBe(200);
    expect(await paidOf((await res.json()) as { chapterToken: string; reading: unknown })).not.toBe(true);
  });

  it("a premium reading: the budget refuses it and the lot is left unspent and unreserved", async () => {
    const { db, b, orderId } = await holding("tarot-deep", "dodo_test");
    noBudget();
    const res = await b.send(deepReading, "/r", { body: { drawToken: await deepDraw(b), input: DEEP_INPUT, unlock: { method: "paid" } } });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: "budget" });
    expect(await lotOf(db, orderId)).toEqual({ status: "active", units_left: 1 });
    expect(await one(db, "SELECT COUNT(*) AS n FROM unlocks WHERE status = 'reserved'")).toEqual({ n: 0 });
  });

  it("a premium reading within the budget signs `paid: false`, and its follow-up is booked like a free one, never the old-token fallback", async () => {
    const { b } = await holding("tarot-deep", "dodo_test");
    const done = await finishPremium(b, deepReading, { drawToken: await deepDraw(b), input: DEEP_INPUT, unlock: { method: "paid" } });
    expect(done.status).toBe("done");
    expect(await paidOf(done as { chapterToken: string; reading: unknown })).toBe(false);
    // With the free day closed, a free follow-up is refused; the fallback for an unsigned premium token (Toss live keys:
    // paid) would have let it through.
    noBudget();
    const res = await b.send(followup, "/api/followup", { body: { chapterToken: done.chapterToken, reading: done.reading, question: "이번 주에 무엇부터 해 볼까요?", readingId: done.readingId } });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: "budget" });
  });

  it("the buyer preview: no buyer's pass, so the free day's budget closes it", async () => {
    const { b } = await holding("tarot-deep", "dodo_test");
    noBudget();
    const res = await b.send(deepTeaser, "/api/premium/tarot-deep/teaser", { body: { drawToken: await deepDraw(b), input: DEEP_INPUT } });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: "budget" });
  });
});

describe("Toss live keys + a Toss live lot: paid, as today", () => {
  it("a standard reading opens past the free budget and signs `paid`", async () => {
    const { db, b, orderId } = await holding("tarot", "live");
    noBudget();
    const res = await openTarot(b);
    expect(res.status).toBe(200);
    expect(await paidOf((await res.json()) as { chapterToken: string; reading: unknown })).toBe(true);
    expect(await lotOf(db, orderId)).toEqual({ status: "active", units_left: 0 });
  });

  it("a premium reading opens past the free budget and signs `paid: true`; its follow-up passes the budget", async () => {
    const { b } = await holding("tarot-deep", "live");
    noBudget();
    const done = await finishPremium(b, deepReading, { drawToken: await deepDraw(b), input: DEEP_INPUT, unlock: { method: "paid" } });
    expect(done.status).toBe("done");
    expect(await paidOf(done as { chapterToken: string; reading: unknown })).toBe(true);
    const res = await b.send(followup, "/api/followup", { body: { chapterToken: done.chapterToken, reading: done.reading, question: "이번 주에 무엇부터 해 볼까요?", readingId: done.readingId } });
    expect(res.status).toBe(200);
  });

  it("the buyer preview passes the spent free budget", async () => {
    const { b } = await holding("tarot-deep", "live");
    noBudget();
    const res = await b.send(deepTeaser, "/api/premium/tarot-deep/teaser", { body: { drawToken: await deepDraw(b), input: DEEP_INPUT } });
    expect(res.status).toBe(200);
  });
});
