import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as reviewLogin } from "@/app/api/auth/review/route";
import { POST as ownerPost } from "@/app/api/owner/route";
import { POST as tarotReading } from "@/app/api/tarot/reading/route";
import { buildTarotContextEn } from "@/lib/ai/cardsIntl";
import { TarotReadingIntlSchema } from "@/lib/ai/schemasIntl";
import { validateTarotReadingIntl } from "@/lib/ai/validateIntl";
import { browser, useTestDb, type Browser } from "@/lib/testing/p4";
import {
  ACTIVE_EN, HANGUL, PASSIVE_EN, TAROT_INPUT_EN, buy, chapterOf, dealt, drawnOf, json, localeOf, lotsOf, member, noBudget, onTossLiveWithDodoTest,
  reservedCount, setUpIntlRoutes, tearDownIntlRoutes,
} from "@/lib/testing/intlRoutes";

/**
 * Plan 2026-12-07 task 6.11: POST /api/tarot/reading with `locale: "en"` writes the English reading (lib/api/readingsIntl.ts)
 * with an English order's lot only, the English crisis check first, the lot's payment deciding whether it was paid for
 * (task 2.10), and the account's copy saved as English.
 */

beforeEach(setUpIntlRoutes);
afterEach(tearDownIntlRoutes);

async function openEn(b: Browser, input: Record<string, unknown> = {}, unlock: Record<string, unknown> = { method: "paid" }): Promise<Response> {
  const drawToken = await dealt(b, "self-flow");
  return b.send(tarotReading, "/api/tarot/reading", { body: { locale: "en", drawToken, input: { ...TAROT_INPUT_EN, ...input }, unlock } });
}

describe("English tarot reading", () => {
  it("an English order opens an English reading that validates; the copy is saved as English and the chapter signed en and paid", async () => {
    const m = await member();
    const orderId = await buy(m, "tarot", "en", "dodo_test");
    const res = await openEn(m.b);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(JSON.stringify(body.reading)).not.toMatch(HANGUL);
    const chapter = await chapterOf(body);
    expect(chapter).toMatchObject({ kind: "tarot", locale: "en", paid: true });
    if (chapter?.kind !== "tarot") throw new Error("not a tarot chapter");
    const ctx = buildTarotContextEn(chapter.templateId, drawnOf(chapter.templateId, chapter.cards), chapter.input);
    expect(validateTarotReadingIntl(TarotReadingIntlSchema.parse(body.reading), ctx)).toEqual([]);
    // The account copy's id, as a Korean paid reading answers it (the settlement's, lib/api/stream.ts): follow-ups save to it.
    expect(body.readingId).toMatch(/^[a-z0-9]{20}$/);
    expect(await localeOf(m.db, body.readingId)).toBe("en");
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "tarot", status: "active", units_left: 0 }]);
  });

  it("the review account opens English readings while its sign-in is set, and nothing once the secrets are removed (plan 9.1, security M1)", async () => {
    vi.stubEnv("REVIEW_LOGIN_ID", "card-review");
    vi.stubEnv("REVIEW_LOGIN_PASSWORD", "correct-horse-battery-staple-77");
    const db = useTestDb();
    const b = browser("198.51.100.249");
    expect((await b.send(reviewLogin, "/api/auth/review", { body: { id: "card-review", password: "correct-horse-battery-staple-77" }, origin: true })).status).toBe(200);
    const { id: userId } = (await db.prepare("SELECT id FROM users WHERE kakao_key LIKE 'review:%'").first<{ id: string }>())!;
    const m = { db, b, userId };
    const orders = [await buy(m, "tarot", "en", "dodo_test"), await buy(m, "tarot", "en", "dodo_test")];
    expect((await openEn(b)).status).toBe(200);
    const left = async () => (await Promise.all(orders.map((orderId) => lotsOf(db, orderId)))).flat().map((lot) => (lot as { units_left: number }).units_left).sort();
    expect(await left()).toEqual([0, 1]);
    vi.stubEnv("REVIEW_LOGIN_ID", "");
    vi.stubEnv("REVIEW_LOGIN_PASSWORD", "");
    const res = await openEn(b);
    expect(res.status).toBe(409);
    expect(await json(res)).toMatchObject({ code: "NOT_AVAILABLE" });
    // the purchase still held is left as it was, to refund
    expect(await left()).toEqual([0, 1]);
    expect(await reservedCount(db)).toBe(0);
  });

  it("a Korean lot never opens an English reading: 402 NO_CREDIT, the lot unspent", async () => {
    const m = await member();
    const orderId = await buy(m, "tarot", "ko", "mock");
    const res = await openEn(m.b);
    expect(res.status).toBe(402);
    expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "tarot", status: "active", units_left: 1 }]);
    expect(await reservedCount(m.db)).toBe(0);
  });

  it("`method: \"free\"` answers 402 NO_CREDIT at once (review N2): no free limit is asked, even with no budget left", async () => {
    const m = await member();
    noBudget();
    const res = await openEn(m.b, {}, { method: "free" });
    expect(res.status).toBe(402);
    expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    expect(await reservedCount(m.db)).toBe(0);
  });

  it("the owner pass, logged in, saves the English copy too and answers its id (as Korean); nothing is paid for", async () => {
    const m = await member();
    await m.b.send(ownerPost, "/api/owner", { body: { code: "owner-code-for-intl-routes-0001" }, origin: true });
    const res = await openEn(m.b, {}, { method: "owner" });
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.readingId).toMatch(/^[a-z0-9]{20}$/);
    expect(await m.db.prepare("SELECT source, locale FROM readings WHERE id = ?").bind(body.readingId).first()).toEqual({ source: "owner", locale: "en" });
    const chapter = await chapterOf(body);
    expect(chapter).toMatchObject({ locale: "en" });
    expect(chapter && "paid" in chapter ? chapter.paid : undefined).not.toBe(true);
  });

  it("the signup gift (Korean) never opens one, and 오픈 기념 무료 is Korean: no English reading without a purchase", async () => {
    const m = await member();
    const gift = await openEn(m.b, {}, { method: "free" });
    expect(gift.status).toBe(402);
    expect(await json(gift)).toMatchObject({ code: "NO_CREDIT" });
    const none = await m.b.send(tarotReading, "/api/tarot/reading", { body: { locale: "en", drawToken: await dealt(m.b, "self-flow"), input: TAROT_INPUT_EN } });
    expect(none.status).toBe(402);
    expect(await json(none)).toMatchObject({ code: "PAYMENT_REQUIRED" });
  });

  it("an active crisis in the question, or in a chip, gets the care screen before anything is held: the lot unspent", async () => {
    const m = await member();
    const orderId = await buy(m, "tarot", "en", "dodo_test");
    for (const input of [{ question: ACTIVE_EN }, { conditions: [{ label: "How I feel", value: ACTIVE_EN }] }]) {
      const res = await openEn(m.b, input);
      expect(res.status).toBe(422);
      expect(await json(res)).toMatchObject({ code: "REFUSED", care: true });
    }
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "tarot", status: "active", units_left: 1 }]);
    expect(await reservedCount(m.db)).toBe(0);
  });

  it("a passive wish is read, with care", async () => {
    const m = await member();
    await buy(m, "tarot", "en", "dodo_test");
    const res = await openEn(m.b, { note: PASSIVE_EN });
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.care).toBe(true);
    expect(JSON.stringify(body.reading)).not.toMatch(HANGUL);
  });

  it("a Dodo test-mode lot under Toss live keys is counted as free: the free budget refuses it and the lot is left unspent", async () => {
    const m = await member();
    const orderId = await buy(m, "tarot", "en", "dodo_test");
    onTossLiveWithDodoTest(m.b);
    noBudget();
    const res = await openEn(m.b);
    expect(res.status).toBe(503);
    expect(await json(res)).toMatchObject({ reason: "budget" });
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "tarot", status: "active", units_left: 1 }]);
    expect(await reservedCount(m.db)).toBe(0);
  });

  it("within the budget the same lot opens the reading, signed unpaid", async () => {
    const m = await member();
    await buy(m, "tarot", "en", "dodo_test");
    onTossLiveWithDodoTest(m.b);
    const res = await openEn(m.b);
    expect(res.status).toBe(200);
    expect((await chapterOf(await json(res)))?.paid).toBe(false);
  });

  it("a Korean body is the Korean path, as before: no locale, no English lot spent", async () => {
    const m = await member();
    const orderId = await buy(m, "tarot", "en", "dodo_test");
    const res = await m.b.send(tarotReading, "/api/tarot/reading", { body: { drawToken: await dealt(m.b, "self-flow"), input: TAROT_INPUT_EN, unlock: { method: "paid" } } });
    expect(res.status).toBe(402);
    expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "tarot", status: "active", units_left: 1 }]);
  });
});
