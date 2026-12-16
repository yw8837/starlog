import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { productById } from "@/lib/pay/catalog";
import { entitlements } from "@/lib/pay/ledger";
import { DodoError } from "@/lib/pay/providers/dodoClient";
import { mockDodo } from "@/lib/pay/providers/dodoMock";
import { mockToss } from "@/lib/pay/tossMock";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { OWNER_COOKIE, ownerCookie } from "@/lib/security/owner";
import { browser, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { POST as review } from "../auth/review/route";
import { GET as meGet } from "../me/route";
import { POST as confirmPost } from "./confirm/route";
import { GET as intlStatus } from "./intl/status/route";
import { GET as ordersGet, POST as ordersPost } from "./orders/route";
import { POST as refundPost } from "./refund/route";

/**
 * The order route takes a locale (plan 2026-12-07 task 2.7, design 5.3): a Korean body writes the row it always wrote (plus
 * the defaults); an English one is sold only while intlSalesOpen says so for the caller, priced in dollars for Dodo, stored
 * with its currency, provider, market and locale, and must come back under /en.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z"); // inside the set's window (from 2026-12-01 KST)
const SIGNING = "signing-secret-for-intl-orders-0123456789";
const OWNER_CODE = "owner-code-for-intl-orders-0123456789";
const REVIEW_ID = "card-review";
const REVIEW_PASSWORD = "correct-horse-battery-staple-77";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_SIGNING_SECRET: SIGNING, STARLOG_OWNER_CODE: OWNER_CODE,
    NEXT_PUBLIC_LOCALES_PREVIEW: "en", STARLOG_INTL_PROVIDER: "dodo", STARLOG_INTL_PAY: "", REVIEW_LOGIN_ID: REVIEW_ID, REVIEW_LOGIN_PASSWORD: REVIEW_PASSWORD,
  })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  resetDailyStore();
  mockToss.reset();
  mockDodo.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

let ipSeq = 0;
async function member(name = "alice"): Promise<Browser> {
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  await loginAs(b, name);
  return b;
}
async function withOwnerPass(b: Browser): Promise<Browser> {
  b.jar.set(OWNER_COOKIE, await ownerCookie(SIGNING, T0, OWNER_CODE));
  return b;
}
async function reviewer(): Promise<Browser> {
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  expect((await b.send(review, "/api/auth/review", { body: { id: REVIEW_ID, password: REVIEW_PASSWORD }, origin: true })).status).toBe(200);
  return b;
}

const order = (b: Browser, body: Record<string, unknown>) =>
  b.send(ordersPost, "/api/pay/orders", { body: { productId: "tarot", returnTo: "/en/tarot/result", ack: true, locale: "en", ...body }, origin: true });
const korean = (b: Browser) => b.send(ordersPost, "/api/pay/orders", { body: { productId: "tarot", returnTo: "/tarot/result", ack: true }, origin: true });
const rowOf = (db: D1Binding, id: string) =>
  db.prepare("SELECT product_id, amount_krw, currency_code, provider, market, locale, return_to, status FROM orders WHERE id = ?").bind(id).first();

describe("POST /api/pay/orders with a locale", () => {
  it("a Korean body (no locale) answers and writes what it always did, plus KRW / toss / kr / ko", async () => {
    const db = useTestDb();
    const res = await korean(await member());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["amount", "failUrl", "orderId", "orderName", "successUrl"]);
    expect(body).toMatchObject({ amount: 2900, successUrl: "http://localhost/pay/success", failUrl: "http://localhost/pay/fail" });
    expect(await rowOf(db, body.orderId as string)).toEqual({
      product_id: "tarot", amount_krw: 2900, currency_code: "KRW", provider: "toss", market: "kr", locale: "ko", return_to: "/tarot/result", status: "created",
    });
  });

  it("en while STARLOG_INTL_PAY is unset: NOT_AVAILABLE, nothing written", async () => {
    const db = useTestDb();
    const res = await order(await withOwnerPass(await member()), {});
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "NOT_AVAILABLE" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("`owner`: refused without the owner pass and not the review account", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    useTestDb();
    const res = await order(await member(), {});
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "NOT_AVAILABLE" });
  });

  it("`owner` with the owner pass: 399 USD through Dodo, market intl, locale en, and the checkout session's URL (task 3.5)", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const db = useTestDb();
    const res = await order(await withOwnerPass(await member()), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({
      orderId: expect.any(String), orderName: expect.any(String), amount: 399, currencyCode: "USD",
      redirectUrl: expect.stringMatching(/^http:\/\/localhost\/en\/pay\/mock\?session=cks_mock_\d+$/),
    });
    expect(await rowOf(db, body.orderId as string)).toEqual({
      product_id: "tarot", amount_krw: 399, currency_code: "USD", provider: "dodo", market: "intl", locale: "en", return_to: "/en/tarot/result", status: "created",
    });
    const sessionId = new URL(body.redirectUrl as string).searchParams.get("session");
    expect(await db.prepare("SELECT provider_ref FROM orders WHERE id = ?").bind(body.orderId).first()).toEqual({ provider_ref: sessionId });
  });

  it("the checkout session fails: the order is closed `failed`, PAY_FAILED, no redirect", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = useTestDb();
    mockDodo.failNext("checkout", new DodoError(500, "UNKNOWN", ""));
    const res = await order(await withOwnerPass(await member()), {});
    expect(res.status).toBe(402);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ code: "PAY_FAILED" });
    expect(body).not.toHaveProperty("redirectUrl");
    expect(await db.prepare("SELECT status, fail_code, provider_ref FROM orders").all()).toMatchObject({ results: [{ status: "failed", fail_code: "CHECKOUT_FAILED", provider_ref: null }] });
    expect(logged.mock.calls.map(([line]) => JSON.parse(String(line)))).toContainEqual({
      evt: "pay.checkout_failed", orderId: expect.any(String), error: "DodoError", status: 500, code: "UNKNOWN",
    });
  });

  it("no Dodo on this deploy (not the mock, no key): PAY_UNAVAILABLE, nothing written", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    vi.stubEnv("STARLOG_PAY", "");
    const res = await order(b, {});
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "PAY_UNAVAILABLE" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("from the Android app (its Google Play is Korean only): PAY_UNAVAILABLE, nothing written", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    const APP_UA = "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 StarlogApp/1.0.0";
    const res = await ordersPost(
      new Request("http://localhost/api/pay/orders", {
        method: "POST",
        headers: { "cf-connecting-ip": "198.51.100.251", "user-agent": APP_UA, origin: "http://localhost", "content-type": "application/json", cookie: [...b.jar].map(([name, value]) => `${name}=${value}`).join("; ") },
        body: JSON.stringify({ productId: "tarot", returnTo: "/en/tarot/result", ack: true, locale: "en" }),
      }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "PAY_UNAVAILABLE" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("`owner` as the review account: the same", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const db = useTestDb();
    const res = await order(await reviewer(), {});
    expect(res.status).toBe(200);
    const { orderId } = (await res.json()) as { orderId: string };
    expect(await rowOf(db, orderId)).toMatchObject({ amount_krw: 399, currency_code: "USD", provider: "dodo", market: "intl", locale: "en" });
  });

  it("`on` with Dodo's live keys on a production deploy: the review account orders like any member, the same row", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "on");
    vi.stubEnv("STARLOG_ACCOUNT_SECRET", "account-secret-for-intl-orders-0123456789");
    const db = useTestDb();
    const [buyer, review] = [await member(), await reviewer()];
    // a production deploy on Dodo's live keys (lib/pay/mode.ts dodoMode: a key and DODO_ENV=live_mode), not the mock: `on`
    // sells to everyone only with them (intlSalesOpen)
    for (const [name, value] of Object.entries({
      NODE_ENV: "production", STARLOG_PAY: "", DODO_PAYMENTS_API_KEY: "dodo_live_made_up_key_for_intl_orders", DODO_ENV: "live_mode",
      DODO_PAYMENTS_WEBHOOK_KEY: "whsec_made_up_for_intl_orders", DODO_PRODUCT_IDS: JSON.stringify({ tarot: "pdt_tarot", saju: "pdt_saju", "tarot-deep": "pdt_deep", match: "pdt_match", "newyear-2027": "pdt_newyear", "set-2027": "pdt_set" }),
    })) vi.stubEnv(name, value);
    for (const b of [buyer, review]) b.jar.set("__Host-sl_sid", b.jar.get("sl_sid")!);
    // Dodo's live API, answered here: one checkout session per order
    let sessions = 0;
    const dodo = vi.fn(async (_url: string, _init?: RequestInit) => {
      sessions += 1;
      return Response.json({ session_id: `cks_live_${sessions}`, checkout_url: `https://checkout.dodopayments.com/session/cks_live_${sessions}` });
    });
    vi.stubGlobal("fetch", dodo);
    const [fromMember, fromReviewer] = [await order(buyer, {}), await order(review, {})];
    expect(fromMember.status).toBe(200);
    expect(fromReviewer.status).toBe(200);
    expect(dodo.mock.calls.map(([url]) => url)).toEqual(["https://live.dodopayments.com/checkouts", "https://live.dodopayments.com/checkouts"]);
    const [a, b] = await Promise.all([fromMember, fromReviewer].map(async (res) => ((await res.json()) as { orderId: string; redirectUrl: string })));
    expect([a!.redirectUrl, b!.redirectUrl]).toEqual(["https://checkout.dodopayments.com/session/cks_live_1", "https://checkout.dodopayments.com/session/cks_live_2"]);
    expect(await rowOf(db, b!.orderId)).toEqual(await rowOf(db, a!.orderId));
    expect(await rowOf(db, a!.orderId)).toMatchObject({ amount_krw: 399, currency_code: "USD", provider: "dodo", locale: "en", status: "created" });
  });

  it("`owner` with the review secrets removed: the account that logged in earlier orders nothing", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const db = useTestDb();
    const b = await reviewer();
    vi.stubEnv("REVIEW_LOGIN_ID", "");
    vi.stubEnv("REVIEW_LOGIN_PASSWORD", "");
    const res = await order(b, {});
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "NOT_AVAILABLE" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("`on` with the review secrets removed: the review account is an ordinary buyer, and on test keys in production it gets NOT_AVAILABLE", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "on");
    vi.stubEnv("STARLOG_ACCOUNT_SECRET", "account-secret-for-intl-orders-0123456789");
    const db = useTestDb();
    const b = await reviewer();
    vi.stubEnv("REVIEW_LOGIN_ID", "");
    vi.stubEnv("REVIEW_LOGIN_PASSWORD", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STARLOG_PAY", "");
    vi.stubEnv("DODO_PAYMENTS_API_KEY", "dodo-test-key-for-intl-orders");
    vi.stubEnv("DODO_ENV", "test_mode");
    b.jar.set("__Host-sl_sid", b.jar.get("sl_sid")!);
    const res = await order(b, {});
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "NOT_AVAILABLE" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("`on` with Dodo test keys on a production deploy: an ordinary account gets NOT_AVAILABLE", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "on");
    vi.stubEnv("STARLOG_ACCOUNT_SECRET", "account-secret-for-intl-orders-0123456789");
    const db = useTestDb();
    const b = await member();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STARLOG_PAY", "");
    vi.stubEnv("DODO_PAYMENTS_API_KEY", "dodo-test-key-for-intl-orders");
    vi.stubEnv("DODO_ENV", "test_mode");
    b.jar.set("__Host-sl_sid", b.jar.get("sl_sid")!);
    const res = await order(b, {});
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "NOT_AVAILABLE" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("en with a Korean return_to: 400, nothing written", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    for (const returnTo of ["/tarot/result", "/", "/english", "https://example.com/en"]) {
      const res = await order(b, { returnTo });
      expect(res.status, returnTo).toBe(400);
    }
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("a locale this build does not route: 400", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    useTestDb();
    expect((await order(await withOwnerPass(await member()), { locale: "ja", returnTo: "/ja" })).status).toBe(400);
  });

  it("the set: 1999 cents", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    vi.stubEnv("STARLOG_PREMIUM", "on");
    const db = useTestDb();
    const res = await order(await withOwnerPass(await member()), { productId: "set-2027" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { orderId: string; amount: number; currencyCode: string; held: number };
    expect(body).toMatchObject({ amount: 1999, currencyCode: "USD", held: 0 });
    expect(await rowOf(db, body.orderId)).toMatchObject({ product_id: "set-2027", amount_krw: 1999, currency_code: "USD", locale: "en" });
  });
});

/**
 * STARLOG_INTL_PROVIDER=toss (plan 2026-12-07 task 10.1, design B6): an English order is the Korean price in won through the
 * Korean Toss path, its locale still en (separation, task 2.9); the amount is the server's, the confirm checks it against the
 * order's own, and its refund goes back through Toss.
 */
describe("POST /api/pay/orders in English with Toss as the provider", () => {
  const KRW = (id: string) => productById(id)!.krw;
  const confirm = (b: Browser, orderId: string, amount: number) =>
    b.send(confirmPost, "/api/pay/confirm", { body: { paymentKey: `mock_en_${orderId}`, orderId, amount }, origin: true });
  const userOf = async (db: D1Binding, orderId: string) => (await db.prepare("SELECT user_id FROM orders WHERE id = ?").bind(orderId).first<{ user_id: string }>())!.user_id;

  beforeEach(() => {
    vi.stubEnv("STARLOG_INTL_PROVIDER", "toss");
    // a build made for Toss (next.config.ts bakes it from the build's STARLOG_INTL_PROVIDER; review S2)
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
  });

  it("the Korean price in won through Toss, market intl, locale en, and the English success and fail pages for the widget", async () => {
    const db = useTestDb();
    const res = await order(await withOwnerPass(await member()), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({
      orderId: expect.any(String), orderName: expect.any(String), amount: KRW("tarot"), currencyCode: "KRW",
      successUrl: "http://localhost/en/pay/success", failUrl: "http://localhost/en/pay/fail",
    });
    expect(await rowOf(db, body.orderId as string)).toEqual({
      product_id: "tarot", amount_krw: KRW("tarot"), currency_code: "KRW", provider: "toss", market: "intl", locale: "en", return_to: "/en/tarot/result", status: "created",
    });
    expect(await db.prepare("SELECT provider_ref FROM orders WHERE id = ?").bind(body.orderId).first()).toEqual({ provider_ref: null });
  });

  it("an amount or currency sent by the client is never used: the order is priced from the Korean table", async () => {
    const db = useTestDb();
    const res = await order(await withOwnerPass(await member()), { amount: 1, currencyCode: "USD" });
    expect(res.status).toBe(200);
    const { orderId, amount } = (await res.json()) as { orderId: string; amount: number };
    expect(amount).toBe(KRW("tarot"));
    expect(await rowOf(db, orderId)).toMatchObject({ amount_krw: KRW("tarot"), currency_code: "KRW" });
  });

  it("the set: the Korean set price in won", async () => {
    vi.stubEnv("STARLOG_PREMIUM", "on");
    const db = useTestDb();
    const res = await order(await withOwnerPass(await member()), { productId: "set-2027" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { orderId: string; amount: number; currencyCode: string };
    expect(body).toMatchObject({ amount: KRW("set-2027"), currencyCode: "KRW" });
    expect(await rowOf(db, body.orderId)).toMatchObject({ product_id: "set-2027", amount_krw: KRW("set-2027"), currency_code: "KRW", provider: "toss", locale: "en" });
  });

  it("a Korean body under toss answers and writes what it always did", async () => {
    const db = useTestDb();
    const res = await korean(await member());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["amount", "failUrl", "orderId", "orderName", "successUrl"]);
    expect(body).toMatchObject({ amount: KRW("tarot"), successUrl: "http://localhost/pay/success", failUrl: "http://localhost/pay/fail" });
    expect(await rowOf(db, body.orderId as string)).toMatchObject({ currency_code: "KRW", provider: "toss", market: "kr", locale: "ko" });
  });

  it("no Toss on this deploy: PAY_UNAVAILABLE, nothing written", async () => {
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    vi.stubEnv("STARLOG_PAY", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await order(b, {});
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "PAY_UNAVAILABLE" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
  });

  it("confirm: a wrong amount pays nothing; the order's own won amount pays it as an English purchase (en lot, none under ko)", async () => {
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    const { orderId } = (await (await order(b, {})).json()) as { orderId: string };
    const wrong = await confirm(b, orderId, 399);
    expect(wrong.status).not.toBe(200);
    expect(await rowOf(db, orderId)).toMatchObject({ status: "created" });
    expect(await db.prepare("SELECT COUNT(*) AS n FROM payments").first()).toEqual({ n: 0 });
    const paid = await confirm(b, orderId, KRW("tarot"));
    expect(paid.status).toBe(200);
    expect(await paid.json()).toMatchObject({ status: "paid", orderId, returnTo: "/en/tarot/result", signedIn: true });
    expect(await db.prepare("SELECT total_amount, currency_code FROM payments WHERE order_id = ?").bind(orderId).first()).toEqual({ total_amount: KRW("tarot"), currency_code: "KRW" });
    const userId = await userOf(db, orderId);
    expect((await entitlements(db, userId, T0 + 1, "en")).unused).toEqual([expect.objectContaining({ orderId, productId: "tarot", refundable: KRW("tarot"), currencyCode: "KRW" })]);
    expect((await entitlements(db, userId, T0 + 1)).unused).toEqual([]);
  });

  it("GET ?id= of an English order also answers its amount and currency (the purchase event); a Korean order's answer has neither (plan 9.2)", async () => {
    useTestDb();
    const b = await withOwnerPass(await member());
    const { orderId } = (await (await order(b, {})).json()) as { orderId: string };
    const english = (await (await b.send(ordersGet, `/api/pay/orders?id=${orderId}`)).json()) as Record<string, unknown>;
    expect(english).toMatchObject({ orderId, productId: "tarot", amount: KRW("tarot"), currencyCode: "KRW" });
    const { orderId: koreanId } = (await (await korean(b)).json()) as { orderId: string };
    const ko = (await (await b.send(ordersGet, `/api/pay/orders?id=${koreanId}`)).json()) as Record<string, unknown>;
    expect(Object.keys(ko).sort()).toEqual(["orderId", "productId", "returnTo", "signedIn", "status"]);
  });

  it("/api/me?locale=en gives the unopened won purchase its currency; the Korean answer has neither it nor the field", async () => {
    useTestDb();
    const b = await withOwnerPass(await member());
    const { orderId } = (await (await order(b, {})).json()) as { orderId: string };
    expect((await confirm(b, orderId, KRW("tarot"))).status).toBe(200);
    const english = (await (await b.send(meGet, "/api/me?locale=en")).json()) as { user: { unused: Array<Record<string, unknown>> } };
    expect(english.user.unused).toEqual([expect.objectContaining({ orderId, refundAmount: KRW("tarot"), currencyCode: "KRW" })]);
    const plain = (await (await b.send(meGet, "/api/me")).json()) as { user: { unused: Array<Record<string, unknown>> } };
    expect(plain.user.unused).toEqual([]);
  });

  it("refund: an unopened English won order goes back through Toss, the whole won amount", async () => {
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    const { orderId } = (await (await order(b, {})).json()) as { orderId: string };
    expect((await confirm(b, orderId, KRW("tarot"))).status).toBe(200);
    const cancel = vi.spyOn(mockToss, "cancel");
    const res = await b.send(refundPost, "/api/pay/refund", { body: { orderId, amount: KRW("tarot") }, origin: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "refunded", amount: KRW("tarot") });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel.mock.calls[0]![0]).toBe(`mock_en_${orderId}`);
    expect(await rowOf(db, orderId)).toMatchObject({ status: "refunded", locale: "en", currency_code: "KRW" });
  });

  it("the status route: ?product= adds the won price, and the widget keys for a signed-in buyer it is open to (mock: no client key)", async () => {
    useTestDb();
    const b = await withOwnerPass(await member());
    expect(await (await b.send(intlStatus, "/api/pay/intl/status?product=tarot")).json()).toEqual({
      open: true, price: { amount: KRW("tarot"), currencyCode: "KRW" }, toss: { clientKey: null, customerKey: expect.any(String) },
    });
    // without a product, the answer it always gave
    expect(await (await b.send(intlStatus, "/api/pay/intl/status")).json()).toEqual({ open: true });
    // an ordinary member under `owner`: closed, the price only
    expect(await (await (await member("bob")).send(intlStatus, "/api/pay/intl/status?product=tarot")).json()).toEqual({ open: false, price: { amount: KRW("tarot"), currencyCode: "KRW" } });
    // sales off: closed, the price only
    vi.stubEnv("STARLOG_INTL_PAY", "");
    expect(await (await b.send(intlStatus, "/api/pay/intl/status?product=tarot")).json()).toEqual({ open: false, price: { amount: KRW("tarot"), currencyCode: "KRW" } });
  });

  it("the status route under Dodo: ?product= changes nothing", async () => {
    vi.stubEnv("STARLOG_INTL_PROVIDER", "dodo");
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "");
    useTestDb();
    const b = await withOwnerPass(await member());
    expect(await (await b.send(intlStatus, "/api/pay/intl/status?product=tarot")).json()).toEqual({ open: true });
  });

  it("a runtime provider of another currency than the build's closes English sales, the owner's too, and logs it; Korean orders go on (review S2)", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    const mismatch = (line: unknown) => JSON.parse(String(line)).evt === "pay.intl_currency_mismatch";
    for (const [built, provider] of [["USD", "toss"], ["KRW", "dodo"], ["", "toss"]] as const) {
      vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", built);
      vi.stubEnv("STARLOG_INTL_PROVIDER", provider);
      const res = await order(b, {});
      expect(res.status, `${built}/${provider}`).toBe(409);
      expect(await res.json()).toMatchObject({ code: "NOT_AVAILABLE" });
      const status = (await (await b.send(intlStatus, "/api/pay/intl/status?product=tarot")).json()) as Record<string, unknown>;
      expect(status.open, `${built}/${provider}`).toBe(false);
      expect(status).not.toHaveProperty("toss");
    }
    expect(await db.prepare("SELECT COUNT(*) AS n FROM orders").first()).toEqual({ n: 0 });
    expect(logged.mock.calls.filter(([line]) => mismatch(line)).map(([line]) => JSON.parse(String(line)))).toEqual(
      expect.arrayContaining([
        { evt: "pay.intl_currency_mismatch", built: "USD", provider: "toss", charged: "KRW" },
        { evt: "pay.intl_currency_mismatch", built: "KRW", provider: "dodo", charged: "USD" },
      ]),
    );
    expect((await korean(b)).status).toBe(200);
  });
});

describe("POST /api/pay/orders in English on the English host (lib/i18n/enHost.ts)", () => {
  const EN = "https://starlog.studioyeolmae.com";
  /** The order as the English host's pages send it: the request and its Origin on the English host, the browser's cookies. */
  const enHostOrder = (b: Browser, body: Record<string, unknown>) =>
    ordersPost(
      new Request(`${EN}/api/pay/orders`, {
        method: "POST",
        headers: {
          "cf-connecting-ip": "198.51.100.251",
          cookie: [...b.jar].map(([name, value]) => `${name}=${value}`).join("; "),
          "content-type": "application/json",
          origin: EN,
        },
        body: JSON.stringify({ productId: "tarot", returnTo: "/tarot/result", ack: true, locale: "en", ...body }),
      }),
    );

  beforeEach(() => {
    vi.stubEnv("STARLOG_INTL_PROVIDER", "toss");
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
  });

  it("takes a bare English page as return_to there and gives the widget the English host's bare success and fail pages", async () => {
    const db = useTestDb();
    const res = await enHostOrder(await withOwnerPass(await member()), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ successUrl: `${EN}/pay/success`, failUrl: `${EN}/pay/fail` });
    expect(await rowOf(db, body.orderId as string)).toMatchObject({ locale: "en", return_to: "/tarot/result" });
  });

  it("still takes the /en form there, and turns what is no page of ours into the English home (safeReturnTo), never another site", async () => {
    const db = useTestDb();
    const b = await withOwnerPass(await member());
    expect((await enHostOrder(b, { returnTo: "/en/tarot/result" })).status).toBe(200);
    for (const returnTo of ["//example.com/x", "https://example.com/en", "tarot/result"]) {
      const res = await enHostOrder(b, { returnTo });
      expect(res.status, returnTo).toBe(200);
      expect(await rowOf(db, ((await res.json()) as { orderId: string }).orderId), returnTo).toMatchObject({ return_to: "/" });
    }
  });

  it("on any other host the English pages keep their /en prefix (as before): a bare path is Korean there and refused", async () => {
    useTestDb();
    const b = await withOwnerPass(await member());
    expect((await order(b, { returnTo: "/tarot/result" })).status).toBe(400);
    const res = await order(b, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ successUrl: "http://localhost/en/pay/success", failUrl: "http://localhost/en/pay/fail" });
  });
});
