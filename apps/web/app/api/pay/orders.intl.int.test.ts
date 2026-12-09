import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { DodoError } from "@/lib/pay/providers/dodoClient";
import { mockDodo } from "@/lib/pay/providers/dodoMock";
import { mockToss } from "@/lib/pay/tossMock";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { OWNER_COOKIE, ownerCookie } from "@/lib/security/owner";
import { browser, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { POST as review } from "../auth/review/route";
import { POST as ordersPost } from "./orders/route";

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
