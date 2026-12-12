import { computeChart } from "@starlog/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as sajuReading } from "@/app/api/saju/reading/route";
import { SAJU_HEADINGS_EN, buildSajuFactsIntl } from "@/lib/ai/prompts/intl/saju";
import { SajuReadingIntlSchema } from "@/lib/ai/schemasIntl";
import { validateSajuReadingIntl } from "@/lib/ai/validateSajuIntl";
import { INTL_PLACES, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { DEFAULT_SAJU_FORM } from "@/lib/sajuForm";
import type { Browser } from "@/lib/testing/p4";
import {
  HANGUL, KUALA_LUMPUR_BIRTH, SINGAPORE_BIRTH, buy, chapterOf, json, localeOf, lotsOf, member, noBudget, onTossLiveWithDodoTest, reservedCount,
  setUpIntlRoutes, tearDownIntlRoutes,
} from "@/lib/testing/intlRoutes";

/**
 * Plan 2026-12-07 task 6.11: POST /api/saju/reading with `locale: "en"` writes the English 전체 흐름 (lib/api/readingsIntl.ts):
 * a birth abroad, an English order's lot only, the chips' English crisis check, the lot's payment deciding whether it was paid
 * for (task 2.10), the account's copy saved as English. The saju side takes no free text, so its crisis words can only come
 * from chips, whose fixed labels hold none: the refusal itself is the tarot file's.
 */

beforeEach(setUpIntlRoutes);
afterEach(tearDownIntlRoutes);

const openEn = (b: Browser, body: Record<string, unknown> = {}) =>
  b.send(sajuReading, "/api/saju/reading", { body: { locale: "en", birth: SINGAPORE_BIRTH, loveStatus: "single", unlock: { method: "paid" }, ...body } });

describe("English saju reading", () => {
  it("an English order opens an English reading of a Singapore birth that validates; saved as English, signed en and paid", async () => {
    const m = await member();
    const orderId = await buy(m, "saju", "en", "dodo_test");
    const res = await openEn(m.b);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(JSON.stringify(body.reading)).not.toMatch(HANGUL);
    expect(await chapterOf(body)).toMatchObject({ kind: "saju", locale: "en", paid: true, profile: { loveStatus: "single" }, birth: { placeId: "sg-singapore" } });
    const chart = computeChart(toSajuInputIntl({ ...DEFAULT_SAJU_FORM, ...SINGAPORE_BIRTH }));
    const facts = buildSajuFactsIntl(chart, Date.now(), { loveStatus: "single" }, { placeLabel: INTL_PLACES.find((p) => p.id === "sg-singapore")!.label });
    expect(validateSajuReadingIntl(SajuReadingIntlSchema.parse(body.reading), facts.check, { headings: SAJU_HEADINGS_EN })).toEqual([]);
    // The account copy's id, as a Korean paid reading answers it: the start screen lands on /en/chapter/<id>.
    expect(body.readingId).toMatch(/^[a-z0-9]{20}$/);
    expect(await localeOf(m.db, body.readingId)).toBe("en");
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "saju", status: "active", units_left: 0 }]);
  });

  it("a Kuala Lumpur birth without a time generates too", async () => {
    const m = await member();
    await buy(m, "saju", "en", "dodo_test");
    const res = await openEn(m.b, { birth: KUALA_LUMPUR_BIRTH, loveStatus: undefined });
    expect(res.status).toBe(200);
    expect(JSON.stringify((await json(res)).reading)).not.toMatch(HANGUL);
  });

  it("a Korean lot never opens an English reading: 402 NO_CREDIT, the lot unspent", async () => {
    const m = await member();
    const orderId = await buy(m, "saju", "ko", "mock");
    const res = await openEn(m.b);
    expect(res.status).toBe(402);
    expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "saju", status: "active", units_left: 1 }]);
    expect(await reservedCount(m.db)).toBe(0);
  });

  it("`method: \"free\"` answers 402 NO_CREDIT at once (review N2): no free limit is asked, even with no budget left", async () => {
    const m = await member();
    noBudget();
    const res = await openEn(m.b, { unlock: { method: "free" } });
    expect(res.status).toBe(402);
    expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    expect(await reservedCount(m.db)).toBe(0);
  });

  it("a topic is not written in English (400 field topic), nor a reading without a purchase (402)", async () => {
    const m = await member();
    await buy(m, "saju", "en", "dodo_test");
    // A topic takes no status chips (SajuBody's rule, as in Korean): sent alone, the English route names the topic.
    const topic = await openEn(m.b, { topic: "love", loveStatus: undefined });
    expect(topic.status).toBe(400);
    expect(await json(topic)).toMatchObject({ code: "BAD_REQUEST", field: "topic" });
    // With a chip it is the schema's own 400, as the Korean route answers it (no field).
    const withChip = await openEn(m.b, { topic: "love" });
    expect(withChip.status).toBe(400);
    expect(await json(withChip)).not.toHaveProperty("field");
    const none = await openEn(m.b, { unlock: undefined });
    expect(none.status).toBe(402);
    expect(await json(none)).toMatchObject({ code: "PAYMENT_REQUIRED" });
  });

  it("a Korean body still cannot take a place abroad: the Korean path, as before", async () => {
    const m = await member();
    await buy(m, "saju", "en", "dodo_test");
    const res = await m.b.send(sajuReading, "/api/saju/reading", { body: { birth: SINGAPORE_BIRTH, unlock: { method: "paid" } } });
    expect(res.status).toBe(400);
  });

  it("a Dodo test-mode lot under Toss live keys is counted as free: the free budget refuses it, the lot left unspent", async () => {
    const m = await member();
    const orderId = await buy(m, "saju", "en", "dodo_test");
    onTossLiveWithDodoTest(m.b);
    noBudget();
    const res = await openEn(m.b);
    expect(res.status).toBe(503);
    expect(await json(res)).toMatchObject({ reason: "budget" });
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "saju", status: "active", units_left: 1 }]);
    expect(await reservedCount(m.db)).toBe(0);
  });
});
