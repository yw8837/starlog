import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { grantSignupGift, reserveUnlock } from "@/lib/pay/ledger";
import { paidSale } from "@/lib/testing/sales";
import { mockToss } from "@/lib/pay/tossMock";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, buy, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { POST as agePost } from "../auth/age/route";
import { GET as googleCallback } from "../auth/google/callback/route";
import { GET as googleStart } from "../auth/google/start/route";
import { GET as meGet } from "./route";

/**
 * GET /api/me by locale (plan 2026-12-07 task 2.13, design 5.11): unopened purchases, readings being opened and
 * `paymentRecords` of that language's orders only; an English request also says when orders exist in another language
 * (`otherLocaleRecords`). A Korean request (no query, or `ko`) answers exactly as before.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_GOOGLE: "mock", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
  })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  mockToss.reset();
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
/** A Google account (paymentRecords is asked for Google accounts only), logged in through the mock flow. */
async function googleMember(db: D1Binding, name: string): Promise<{ b: Browser; userId: string }> {
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  const age = await b.send(agePost, "/api/auth/age", { body: { ageConfirmed: true, returnTo: "/", provider: "google" }, origin: true });
  const { url } = (await age.json()) as { url: string };
  const started = await b.send(googleStart, `${url}&mockUser=${encodeURIComponent(name)}`);
  await b.send(googleCallback, started.headers.get("location")!);
  const { id } = (await db.prepare("SELECT id FROM users ORDER BY created_at DESC, rowid DESC LIMIT 1").first<{ id: string }>())!;
  return { b, userId: id };
}

const meAs = async (b: Browser, query = "") => {
  const res = await b.send(meGet, `/api/me${query}`);
  return { status: res.status, body: (await res.json()) as { user: Record<string, unknown> & { unused: Array<{ orderId: string }>; opening: unknown[] } } };
};

describe("GET /api/me?locale=", () => {
  it("an account with both: no query and `ko` list only the Korean purchase; `en` only the English one, with otherLocaleRecords", async () => {
    const db = useTestDb();
    const { b, userId } = await googleMember(db, "both");
    const koOrder = await buy(b);
    const en = await paidSale(db, { productId: "tarot", locale: "en", mode: "mock", now: T0, userId });
    const plain = await meAs(b);
    expect(plain.status).toBe(200);
    expect(plain.body.user.unused.map((item) => item.orderId)).toEqual([koOrder]);
    expect(plain.body.user).toMatchObject({ paymentRecords: true });
    expect(plain.body.user).not.toHaveProperty("otherLocaleRecords");
    expect((await meAs(b, "?locale=ko")).body).toEqual(plain.body);
    const english = (await meAs(b, "?locale=en")).body.user;
    expect(english.unused.map((item) => item.orderId)).toEqual([en.id]);
    expect(english).toMatchObject({ paymentRecords: true, otherLocaleRecords: true });
  });

  it("a reading being opened is listed under its own language only", async () => {
    const db = useTestDb();
    const { b, userId } = await googleMember(db, "opening");
    const en = await paidSale(db, { productId: "tarot", locale: "en", mode: "mock", now: T0, userId });
    expect((await reserveUnlock(db, { userId, productId: "tarot", currency: "paid", now: T0, payMode: "mock", locale: "en" })).ok).toBe(true);
    expect((await meAs(b)).body.user.opening).toEqual([]);
    expect((await meAs(b, "?locale=en")).body.user.opening).toEqual([{ productId: "tarot", currency: "paid", orderId: en.id }]);
  });

  it("an English-only account asked as `ko` shows no payment records; asked as `en` it does, with nothing in another language", async () => {
    const db = useTestDb();
    const { b, userId } = await googleMember(db, "english-only");
    await paidSale(db, { productId: "tarot", locale: "en", mode: "mock", now: T0, userId });
    const korean = (await meAs(b)).body.user;
    expect(korean.unused).toEqual([]);
    expect(korean).not.toHaveProperty("paymentRecords");
    const english = (await meAs(b, "?locale=en")).body.user;
    expect(english).toMatchObject({ paymentRecords: true });
    expect(english).not.toHaveProperty("otherLocaleRecords");
  });

  it("an English answer marks a held purchase and a Korean signup gift left unused (task 7.6); the Korean answer keeps its keys, a held Korean order too", async () => {
    const db = useTestDb();
    const { b, userId } = await googleMember(db, "held-gift");
    const koOrder = await buy(b);
    const held = await paidSale(db, { productId: "tarot", locale: "en", mode: "mock", now: T0, userId });
    const free = await paidSale(db, { productId: "saju", locale: "en", mode: "mock", now: T0 + 1, userId });
    const dispute = db.prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, status, opened_at) VALUES (?, 'dodo', ?, 'pay_x', 'opened', ?)");
    await dispute.bind("dsp_en", held.id, T0).run();
    await dispute.bind("dsp_ko", koOrder, T0).run();
    const { kakao_key: kakaoKey } = (await db.prepare("SELECT kakao_key FROM users WHERE id = ?").bind(userId).first<{ kakao_key: string }>())!;
    await grantSignupGift(db, { userId, kakaoKey, now: T0 });

    const english = (await meAs(b, "?locale=en")).body.user as Record<string, unknown> & { unused: Array<{ orderId: string; held?: unknown }> };
    expect(english.unused.map((item) => [item.orderId, item.held ?? null])).toEqual([
      [held.id, true],
      [free.id, null],
    ]);
    expect(english).toMatchObject({ gift: null, otherLocaleRecords: true, otherLocaleGift: true });

    const korean = (await meAs(b)).body.user as Record<string, unknown> & { unused: Array<Record<string, unknown>> };
    expect(korean.gift).toMatchObject({ status: "unused" });
    expect(korean.unused.map((item) => item.orderId)).toEqual([koOrder]);
    expect(Object.keys(korean.unused[0]!).sort()).toEqual(["orderId", "productId", "refundAmount", "refundUntil"]);
    expect(Object.keys(korean).sort()).toEqual(["gift", "google", "nickname", "opening", "paymentRecords", "unused"]);
    expect((await meAs(b, "?locale=ko")).body.user).toEqual(korean);
  });

  it("a Kakao account asked in English is never told about a Korean gift (the English page does not delete it)", async () => {
    const db = useTestDb();
    const b = browser(`198.51.100.${++ipSeq % 250}`);
    await loginAs(b, "kakao-gift");
    await buy(b);
    const { id: userId, kakao_key: kakaoKey } = (await db.prepare("SELECT id, kakao_key FROM users LIMIT 1").first<{ id: string; kakao_key: string }>())!;
    await grantSignupGift(db, { userId, kakaoKey, now: T0 });
    expect((await meAs(b, "?locale=en")).body.user).not.toHaveProperty("otherLocaleGift");
  });

  it("refuses a locale it does not serve", async () => {
    useTestDb();
    expect((await browser().send(meGet, "/api/me?locale=fr")).status).toBe(400);
  });
});
