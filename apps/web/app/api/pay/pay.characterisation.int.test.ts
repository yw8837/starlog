import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as deleteIntent } from "@/app/api/account/delete-intent/route";
import { GET as kakaoCallback } from "@/app/api/auth/kakao/callback/route";
import { GET as kakaoStart } from "@/app/api/auth/kakao/start/route";
import { POST as cron } from "@/app/api/internal/maintenance/route";
import { POST as matchReading } from "@/app/api/premium/match/reading/route";
import { POST as yearReading } from "@/app/api/premium/newyear-2027/reading/route";
import { POST as deepReading } from "@/app/api/premium/tarot-deep/reading/route";
import { POST as draw } from "@/app/api/tarot/draw/route";
import { POST as tarotReading } from "@/app/api/tarot/reading/route";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { resetSpendState } from "@/lib/api/spend";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { PlayError, mockPlay } from "@/lib/pay/play";
import { mockToss } from "@/lib/pay/tossMock";
import { TossError } from "@/lib/pay/tossTypes";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, me, useTestDb, type Browser, type Handler } from "@/lib/testing/p4";
import { POST as confirm } from "./confirm/route";
import { GET as ordersGet, POST as ordersPost } from "./orders/route";
import { POST as verify } from "./play/verify/route";
import { POST as refund } from "./refund/route";

/**
 * Characterisation of today's Korean payment behaviour at the points Stages 2–4 of the English paid plan edit
 * (docs/superpowers/plans/2026-12-07-starlog-english-paid.md, task 2.1): the rows markPaid and applyCancel write, the set's
 * refund amounts, the lot a payment mode opens, the two "production test keys count as free" verdicts, the order GET's
 * reconcile, the cron's abandon/confirming/refunding steps and account deletion with an order in flight or a Play order.
 * Every case goes through a route and asserts rows, responses and calls to the mock Toss and Play clients only, so a
 * refactor of the functions behind them changes nothing here. This file must pass untouched after every task of Stages 2–4.
 *
 * Task 2.1's items that are not in this file are already pinned elsewhere, and those tests must pass untouched too:
 * - the webhook's partial cancellation: app/api/pay/refund.test.ts:331;
 * - a payment that arrives for a deleted account (orphan): app/api/pay/refund.test.ts:150 and :238, app/api/pay/pay.test.ts:343;
 * - account deletion when a refund is refused (REFUND_FAILED, `?delete=refund-failed`): app/api/account/deletion.test.ts:114;
 * - a Play purchase Google voided: lib/pay/playOrders.test.ts:640, app/api/internal/maintenance/maintenance.test.ts:333.
 * A Play order in `confirming` is not pinned: the Play path never writes that state; the only writer is Toss's confirm
 * claim (lib/pay/orders.ts:172).
 */

const T0 = Date.parse("2026-10-01T03:00:00Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const CRON_SECRET = "cron-secret-for-characterisation-0123456789";
const APP_UA = "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 StarlogApp/1.0.0";
const BIRTH = { calendar: "solar", year: 1990, month: 1, day: 1, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "seoul" };
const PARTNER = { ...BIRTH, year: 1992, month: 2, day: 26 };
const MONEY_INPUT = {
  topicId: "money", whoId: "me", whenId: "week",
  question: "이번 주, 나의 재물 흐름은 어떨까",
  conditions: [{ label: "지금 상황", value: "수입이 들쭉날쭉" }, { label: "관심 방향", value: "지출 줄이기" }],
  note: "이번 달 카드값이 많이 나왔어요",
};
const DEEP_INPUT = {
  topicId: "money", whoId: "me", whenId: "month", question: "",
  conditions: [{ label: "지금 상황", value: "수입이 들쭉날쭉" }], note: "이번 달 카드값이 많이 나왔어요",
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_PLAY: "mock", STARLOG_CRON_SECRET: CRON_SECRET,
    STARLOG_AI: "mock", ANTHROPIC_API_KEY: "", KRW_PER_USD: "1400",
  })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  resetDailyStore();
  resetSpendState();
  mockToss.reset();
  mockPlay.reset();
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
async function loggedIn(name = "alice"): Promise<Browser> {
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  await loginAs(b, name);
  return b;
}

const one = (db: D1Binding, sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).first();
const orderOf = (db: D1Binding, orderId: string) => one(db, "SELECT status, fail_code, cancel_attempt FROM orders WHERE id = ?", orderId);
const paymentOf = (db: D1Binding, orderId: string) => one(db, "SELECT status, mode, total_amount, canceled_amount FROM payments WHERE order_id = ?", orderId);
const lotsOf = async (db: D1Binding, orderId: string) =>
  (await db.prepare("SELECT product_id, currency, status, units_left FROM credit_lots WHERE order_id = ? ORDER BY product_id").bind(orderId).all()).results;
const unitsLeft = async (db: D1Binding, orderId: string) =>
  (await db.prepare("SELECT units_left FROM credit_lots WHERE order_id = ?").bind(orderId).first<{ units_left: number }>())!.units_left;
const ledgerCount = async (db: D1Binding, orderId: string, kind: string) =>
  (await db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE order_id = ? AND kind = ?").bind(orderId, kind).first<{ n: number }>())!.n;
const warned = (evt: string) => vi.mocked(console.warn).mock.calls.some(([line]) => String(line).includes(`"evt":"${evt}"`));
/** Every call the routes could make to Toss. */
const tossCalls = () => [vi.spyOn(mockToss, "confirm"), vi.spyOn(mockToss, "cancel"), vi.spyOn(mockToss, "getPayment"), vi.spyOn(mockToss, "getPaymentByOrder")];

const newOrder = async (b: Browser, productId = "tarot") => {
  const res = await b.send(ordersPost, "/api/pay/orders", { body: { productId, returnTo: "/tarot/result", ack: true }, origin: true });
  expect(res.status).toBe(200);
  return ((await res.json()) as { orderId: string }).orderId;
};
const confirmAs = (b: Browser, orderId: string, paymentKey: string, amount = 2900) =>
  b.send(confirm, "/api/pay/confirm", { body: { paymentKey, orderId, amount }, origin: true });
let keySeq = 0;
/** An order, then its Toss confirm: the order id. */
async function paid(b: Browser, productId = "tarot", amount = 2900): Promise<string> {
  const orderId = await newOrder(b, productId);
  expect((await confirmAs(b, orderId, `mock_char_${++keySeq}`, amount)).status).toBe(200);
  return orderId;
}
const refundOf = (b: Browser, orderId: string, amount?: number) =>
  b.send(refund, "/api/pay/refund", { body: { orderId, ...(amount === undefined ? {} : { amount }) }, origin: true });
const statusOf = async (b: Browser, orderId: string) => ((await (await b.send(ordersGet, `/api/pay/orders?id=${orderId}`)).json()) as { status: string }).status;
const runCron = async () =>
  (await (await cron(new Request("http://localhost/api/internal/maintenance", { method: "POST", headers: { authorization: `Bearer ${CRON_SECRET}` } }))).json()) as Record<string, number>;

/** The whole deletion as 내 정보 drives it (the Kakao re-check as `name`): the final redirect. */
async function deleteAs(b: Browser, name = "alice"): Promise<string> {
  const { url } = (await (await b.send(deleteIntent, "/api/account/delete-intent", { method: "POST", origin: true })).json()) as { url: string };
  const started = await b.send(kakaoStart, `${url}&mockUser=${name}`);
  const location = started.headers.get("location")!;
  if (!location.includes("/api/auth/kakao/callback")) return location;
  return (await b.send(kakaoCallback, location)).headers.get("location")!;
}

/** A purchase from the Android app's WebView, verified with Google: the order id. */
async function playPurchase(b: Browser, token: string): Promise<string> {
  const headers: Record<string, string> = { "cf-connecting-ip": "203.0.113.9", "user-agent": APP_UA, origin: "http://localhost", "content-type": "application/json" };
  headers.cookie = [...b.jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const res = await ordersPost(new Request("http://localhost/api/pay/orders", { method: "POST", headers, body: JSON.stringify({ productId: "tarot", returnTo: "/tarot/result", ack: true }) }));
  const order = (await res.json()) as { orderId: string; play: { productId: string; accountTag: string } };
  mockPlay.addPurchase({ token, playProductId: order.play.productId, accountTag: order.play.accountTag, profileId: order.orderId });
  expect((await b.send(verify, "/api/pay/play/verify", { body: { purchaseToken: token, productId: "tarot" }, origin: true })).status).toBe(200);
  return order.orderId;
}

/** A Play purchase whose refund Google left unanswered: the order is `refunding`. */
async function playRefundInFlight(b: Browser, db: D1Binding, token: string): Promise<string> {
  const orderId = await playPurchase(b, token);
  vi.spyOn(mockPlay, "refund").mockRejectedValueOnce(new PlayError(503, "UNAVAILABLE"));
  expect((await refundOf(b, orderId)).status).toBe(409);
  expect(await orderOf(db, orderId)).toEqual({ status: "refunding", fail_code: null, cancel_attempt: 1 });
  return orderId;
}

async function openTarot(b: Browser): Promise<Response> {
  const { drawToken } = (await (await b.send(draw, "/api/tarot/draw", { body: { templateId: "self-flow", picks: [3, 30, 60] } })).json()) as { drawToken: string };
  return b.send(tarotReading, "/api/tarot/reading", { body: { drawToken, input: MONEY_INPUT, unlock: { method: "paid" } } });
}

/** Writes every part of a premium reading with a purchase: the last answer. */
async function finishPremium(b: Browser, handler: Handler, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  let res = (await (await b.send(handler, "/r", { body })).json()) as Record<string, unknown>;
  while (res.status === "continue") res = (await (await b.send(handler, "/r", { body: { ...body, resume: res.resume } })).json()) as Record<string, unknown>;
  return res;
}

describe("the rows a Toss payment and its cancellation write (markPaid, applyCancel)", () => {
  it("a confirmed Toss payment: the order paid, one DONE payment under this deploy's mode, one paid lot and one grant; a repeated confirm writes nothing more", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await newOrder(b);
    expect((await confirmAs(b, orderId, "mock_char_paid")).status).toBe(200);
    expect((await confirmAs(b, orderId, "mock_char_paid")).status).toBe(200);
    expect((await confirmAs(b, orderId, "mock_char_other")).status).toBe(200);
    expect(await one(db, "SELECT status, payment_key, amount_krw, fail_code, cancel_attempt FROM orders WHERE id = ?", orderId)).toEqual({
      status: "paid", payment_key: "mock_char_paid", amount_krw: 2900, fail_code: null, cancel_attempt: 1,
    });
    expect(await one(db, "SELECT payment_key, method, total_amount, status, mode, canceled_amount, canceled_at FROM payments WHERE order_id = ?", orderId)).toEqual({
      payment_key: "mock_char_paid", method: "카드", total_amount: 2900, status: "DONE", mode: "mock", canceled_amount: 0, canceled_at: null,
    });
    expect(await lotsOf(db, orderId)).toEqual([{ product_id: "tarot", currency: "paid", status: "active", units_left: 1 }]);
    expect(await ledgerCount(db, orderId, "grant")).toBe(1);
    expect(await one(db, "SELECT COUNT(*) AS n FROM payments")).toEqual({ n: 1 });
  });

  it("a whole refund: one cancel under the order's first key; the order refunded, the payment CANCELED in full, the lot refunded once", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await paid(b);
    const cancel = vi.spyOn(mockToss, "cancel");
    expect(await (await refundOf(b, orderId)).json()).toEqual({ ok: true, status: "refunded", amount: 2900 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel.mock.calls[0]![1]).toMatchObject({ idempotencyKey: `cancel-${orderId}-1` });
    expect(cancel.mock.calls[0]![1]).not.toHaveProperty("amount");
    expect(await orderOf(db, orderId)).toEqual({ status: "refunded", fail_code: null, cancel_attempt: 1 });
    expect(await paymentOf(db, orderId)).toEqual({ status: "CANCELED", mode: "mock", total_amount: 2900, canceled_amount: 2900 });
    expect(await one(db, "SELECT canceled_at IS NOT NULL AS stamped FROM payments WHERE order_id = ?", orderId)).toEqual({ stamped: 1 });
    expect(await lotsOf(db, orderId)).toEqual([{ product_id: "tarot", currency: "paid", status: "refunded", units_left: 0 }]);
    expect(await ledgerCount(db, orderId, "refund")).toBe(1);
  });
});

describe("the 2027 set's refund amount in both directions (refundAmount) and the rows of its partial cancel (applyCancel)", () => {
  const OPENS = Date.parse("2026-12-01T00:00:00+09:00");

  async function setBuyer() {
    vi.setSystemTime(OPENS + 12 * HOUR);
    vi.stubEnv("STARLOG_PREMIUM", "on");
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await paid(b, "set-2027", 18900);
    return { db, b, orderId };
  }

  it("the 신년운세 opened: 4,000원 (the 궁합's part) shown and refunded as a partial cancel under the first key; the order stays paid under its next key", async () => {
    const { db, b, orderId } = await setBuyer();
    expect(await finishPremium(b, yearReading, { birth: BIRTH, unlock: { method: "paid" } })).toMatchObject({ status: "done" });
    expect((await me(b)).user?.unused).toMatchObject([{ orderId, productId: "match", refundAmount: 4000 }]);
    const cancel = vi.spyOn(mockToss, "cancel");
    expect(await (await refundOf(b, orderId, 4000)).json()).toEqual({ ok: true, status: "refunded", amount: 4000 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel.mock.calls[0]![1]).toMatchObject({ amount: 4000, idempotencyKey: `cancel-${orderId}-1` });
    expect(await orderOf(db, orderId)).toEqual({ status: "paid", fail_code: null, cancel_attempt: 2 });
    expect(await paymentOf(db, orderId)).toEqual({ status: "PARTIAL_CANCELED", mode: "mock", total_amount: 18900, canceled_amount: 4000 });
    expect(await lotsOf(db, orderId)).toEqual([
      { product_id: "match", currency: "paid", status: "refunded", units_left: 0 },
      { product_id: "newyear-2027", currency: "paid", status: "active", units_left: 0 },
    ]);
    expect(await ledgerCount(db, orderId, "refund")).toBe(1);
  });

  it("the 궁합 opened: 11,000원 (the 신년운세's part) shown and refunded", async () => {
    const { db, b, orderId } = await setBuyer();
    const done = await finishPremium(b, matchReading, { me: { birth: BIRTH }, partner: { birth: PARTNER }, relation: "friend", ack: true, unlock: { method: "paid" } });
    expect(done).toMatchObject({ status: "done" });
    expect((await me(b)).user?.unused).toMatchObject([{ orderId, productId: "newyear-2027", refundAmount: 11000 }]);
    expect(await (await refundOf(b, orderId, 11000)).json()).toEqual({ ok: true, status: "refunded", amount: 11000 });
    expect(await paymentOf(db, orderId)).toEqual({ status: "PARTIAL_CANCELED", mode: "mock", total_amount: 18900, canceled_amount: 11000 });
    expect(await lotsOf(db, orderId)).toEqual([
      { product_id: "match", currency: "paid", status: "active", units_left: 0 },
      { product_id: "newyear-2027", currency: "paid", status: "refunded", units_left: 0 },
    ]);
  });
});

describe("the lot an opening takes, by the mode of its payment (reserveUnlock)", () => {
  it("takes a lot paid under this deploy's mode or through Google Play, never one paid under other keys", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const other = await paid(b);
    await db.prepare("UPDATE payments SET mode = 'test' WHERE order_id = ?").bind(other).run();
    const refused = await openTarot(b);
    expect(refused.status).toBe(402);
    expect(await refused.json()).toMatchObject({ code: "NO_CREDIT" });
    expect(await unitsLeft(db, other)).toBe(1);
    const play = await playPurchase(b, "t_char_lot");
    expect((await openTarot(b)).status).toBe(200);
    expect(await unitsLeft(db, play)).toBe(0);
    expect(await unitsLeft(db, other)).toBe(1);
    await db.prepare("UPDATE payments SET mode = 'mock' WHERE order_id = ?").bind(other).run();
    expect((await openTarot(b)).status).toBe(200);
    expect(await unitsLeft(db, other)).toBe(0);
  });
});

describe("a paid opening on a production deploy's Toss test keys is held to the free day's budget", () => {
  /** Bought on the mock and recorded as a test-key payment; then the deploy runs production on test keys (same session). */
  async function heldOnTestKeys(productId: string): Promise<{ db: D1Binding; b: Browser }> {
    vi.stubEnv("STARLOG_SIGNING_SECRET", "signing-secret-for-characterisation-0123456789");
    vi.stubEnv("STARLOG_ACCOUNT_SECRET", "account-secret-for-characterisation-0123456789");
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await paid(b, productId, productId === "tarot" ? 2900 : 7900);
    await db.prepare("UPDATE payments SET mode = 'test' WHERE order_id = ?").bind(orderId).run();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STARLOG_PAY", "");
    vi.stubEnv("NEXT_PUBLIC_TOSS_CLIENT_KEY", "test_gck_characterisation_0000");
    vi.stubEnv("TOSS_SECRET_KEY", "test_gsk_characterisation_0000");
    b.jar.set("__Host-sl_sid", b.jar.get("sl_sid")!);
    vi.stubEnv("BETA_DAILY_BUDGET_KRW", "0");
    return { db, b };
  }

  it("a standard reading (lib/api/unlock.ts): refused for the budget before anything is reserved", async () => {
    const { db, b } = await heldOnTestKeys("tarot");
    const res = await openTarot(b);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: "budget" });
    expect(await one(db, "SELECT COUNT(*) AS n FROM unlocks")).toEqual({ n: 0 });
  });

  it("a premium reading (lib/premium/unlock.ts): refused for the budget before anything is reserved", async () => {
    vi.setSystemTime(Date.parse("2026-10-25T03:00:00Z"));
    vi.stubEnv("STARLOG_PREMIUM", "on");
    const { db, b } = await heldOnTestKeys("tarot-deep");
    const picks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const { drawToken } = (await (await b.send(draw, "/api/tarot/draw", { body: { templateId: "deep-tarot", picks } })).json()) as { drawToken: string };
    const res = await b.send(deepReading, "/r", { body: { drawToken, input: DEEP_INPUT, unlock: { method: "paid" } } });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: "budget" });
    expect(await one(db, "SELECT COUNT(*) AS n FROM unlocks")).toEqual({ n: 0 });
  });
});

describe("GET /api/pay/orders reconciles a Toss order with Toss, never a Play order", () => {
  it("settles a lost confirm from Toss once the wait is over", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await newOrder(b);
    mockToss.failNext("confirm", new TossError(500, "FAILED_INTERNAL_SYSTEM_PROCESSING", ""), { applied: true });
    expect((await confirmAs(b, orderId, "mock_char_get")).status).toBe(409);
    expect(await statusOf(b, orderId)).toBe("confirming");
    vi.setSystemTime(T0 + 31_000);
    expect(await statusOf(b, orderId)).toBe("paid");
    expect(await lotsOf(db, orderId)).toEqual([{ product_id: "tarot", currency: "paid", status: "active", units_left: 1 }]);
  });

  it("leaves a Play refund in flight to Google: no Toss call and no other-keys warning, from the order's status or the history", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await playRefundInFlight(b, db, "t_char_get");
    const calls = tossCalls();
    vi.setSystemTime(T0 + 11 * MIN);
    expect(await statusOf(b, orderId)).toBe("refunding");
    expect((await b.send(ordersGet, "/api/pay/orders")).status).toBe(200);
    for (const call of calls) expect(call).not.toHaveBeenCalled();
    expect(warned("pay.other_keys")).toBe(false);
  });
});

describe("the Cron Trigger", () => {
  it("closes an order still `created` once an hour has passed, and not before", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const stale = await newOrder(b);
    vi.setSystemTime(T0 + 30 * MIN);
    const fresh = await newOrder(b);
    vi.setSystemTime(T0 + HOUR);
    expect(await runCron()).toMatchObject({ abandoned: 0 });
    vi.setSystemTime(T0 + HOUR + 1);
    expect(await runCron()).toMatchObject({ abandoned: 1 });
    expect(await orderOf(db, stale)).toEqual({ status: "failed", fail_code: "ABANDONED", cancel_attempt: 1 });
    expect(await orderOf(db, fresh)).toEqual({ status: "created", fail_code: null, cancel_attempt: 1 });
  });

  it("settles a Toss order left `confirming` whose payment Toss approved: paid, with its lot", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await newOrder(b);
    mockToss.failNext("confirm", new TossError(500, "FAILED_INTERNAL_SYSTEM_PROCESSING", ""), { applied: true });
    expect((await confirmAs(b, orderId, "mock_char_cron")).status).toBe(409);
    vi.setSystemTime(T0 + 31_000);
    expect(await runCron()).toMatchObject({ confirming: 1 });
    expect(await orderOf(db, orderId)).toEqual({ status: "paid", fail_code: null, cancel_attempt: 1 });
    expect(await lotsOf(db, orderId)).toEqual([{ product_id: "tarot", currency: "paid", status: "active", units_left: 1 }]);
  });

  it("settles Toss refunds left `refunding` after 10 minutes: back in use when Toss never cancelled, refunded when it did", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const never = await paid(b);
    mockToss.failNext("cancel", new TossError(409, "IDEMPOTENT_REQUEST_PROCESSING", ""));
    expect((await refundOf(b, never)).status).toBe(409);
    const landed = await paid(b);
    mockToss.failNext("cancel", new TossError(0, "NETWORK", "no response from Toss"), { applied: true });
    expect((await refundOf(b, landed)).status).toBe(409);
    vi.setSystemTime(T0 + 10 * MIN);
    expect(await runCron()).toMatchObject({ refunding: 0 });
    vi.setSystemTime(T0 + 10 * MIN + 1);
    expect(await runCron()).toMatchObject({ refunding: 2 });
    expect(await orderOf(db, never)).toEqual({ status: "paid", fail_code: null, cancel_attempt: 1 });
    expect(await lotsOf(db, never)).toEqual([{ product_id: "tarot", currency: "paid", status: "active", units_left: 1 }]);
    expect(await orderOf(db, landed)).toEqual({ status: "refunded", fail_code: null, cancel_attempt: 1 });
    expect(await lotsOf(db, landed)).toEqual([{ product_id: "tarot", currency: "paid", status: "refunded", units_left: 0 }]);
  });

  it("leaves a Play refund in flight to Google's step: Toss is never asked, and the reading comes back once Google still holds it", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await playRefundInFlight(b, db, "t_char_cron");
    const calls = tossCalls();
    vi.setSystemTime(T0 + 12 * MIN);
    // A deploy without the Play client runs only the Toss steps: the Play refund is not theirs.
    vi.stubEnv("STARLOG_PLAY", "");
    expect(await runCron()).toMatchObject({ refunding: 0, playRefunds: 0 });
    expect(await orderOf(db, orderId)).toEqual({ status: "refunding", fail_code: null, cancel_attempt: 1 });
    vi.stubEnv("STARLOG_PLAY", "mock");
    expect(await runCron()).toMatchObject({ refunding: 0, playRefunds: 1 });
    expect(await orderOf(db, orderId)).toEqual({ status: "paid", fail_code: null, cancel_attempt: 1 });
    for (const call of calls) expect(call).not.toHaveBeenCalled();
    expect(warned("pay.other_keys")).toBe(false);
  });
});

describe("account deletion", () => {
  it("settles a Toss order still `confirming` with Toss first, then refunds it and deletes the account", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await newOrder(b);
    mockToss.failNext("confirm", new TossError(500, "FAILED_INTERNAL_SYSTEM_PROCESSING", ""), { applied: true });
    expect((await confirmAs(b, orderId, "mock_char_delete")).status).toBe(409);
    vi.setSystemTime(T0 + MIN);
    expect(await deleteAs(b)).toBe("http://localhost/me?account=deleted");
    expect(await orderOf(db, orderId)).toEqual({ status: "refunded", fail_code: null, cancel_attempt: 1 });
    expect((await mockToss.getPaymentByOrder(orderId)).status).toBe("CANCELED");
    expect(await one(db, "SELECT deleted_at FROM users")).toEqual({ deleted_at: T0 + MIN });
  });

  it("settles a Toss refund still `refunding` with Toss first (it landed), then deletes the account", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await paid(b);
    mockToss.failNext("cancel", new TossError(0, "NETWORK", "no response from Toss"), { applied: true });
    expect((await refundOf(b, orderId)).status).toBe(409);
    vi.setSystemTime(T0 + 11 * MIN);
    expect(await deleteAs(b)).toBe("http://localhost/me?account=deleted");
    expect(await orderOf(db, orderId)).toEqual({ status: "refunded", fail_code: null, cancel_attempt: 1 });
    expect(await lotsOf(db, orderId)).toEqual([{ product_id: "tarot", currency: "paid", status: "refunded", units_left: 0 }]);
  });

  it("sets an unopened Play purchase aside when Google refuses its refund, and still deletes; Toss is never asked", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await playPurchase(b, "t_char_aside");
    vi.spyOn(mockPlay, "refund").mockRejectedValueOnce(new PlayError(400, "FAILED_PRECONDITION"));
    const calls = tossCalls();
    vi.setSystemTime(T0 + MIN);
    expect(await deleteAs(b)).toBe("http://localhost/me?account=deleted");
    expect(await orderOf(db, orderId)).toEqual({ status: "paid", fail_code: null, cancel_attempt: 1 });
    expect(await lotsOf(db, orderId)).toEqual([{ product_id: "tarot", currency: "paid", status: "revoked", units_left: 0 }]);
    expect(warned("account.delete_play_set_aside")).toBe(true);
    for (const call of calls) expect(call).not.toHaveBeenCalled();
  });

  it("waits on a Play refund in flight without sending it to Toss, past the 10 minutes a Toss refund waits", async () => {
    const db = useTestDb();
    const b = await loggedIn();
    const orderId = await playRefundInFlight(b, db, "t_char_wait");
    const calls = tossCalls();
    vi.setSystemTime(T0 + 11 * MIN);
    expect(await deleteAs(b)).toBe("http://localhost/me?delete=pending");
    expect(await one(db, "SELECT deleted_at FROM users")).toEqual({ deleted_at: null });
    expect(await orderOf(db, orderId)).toEqual({ status: "refunding", fail_code: null, cancel_attempt: 1 });
    for (const call of calls) expect(call).not.toHaveBeenCalled();
    expect(warned("pay.other_keys")).toBe(false);
  });
});
