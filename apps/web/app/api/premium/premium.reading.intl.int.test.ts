import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as matchChapter } from "@/app/api/premium/match/chapter/route";
import { POST as matchReading } from "@/app/api/premium/match/reading/route";
import { POST as newYearReading } from "@/app/api/premium/newyear-2027/reading/route";
import { POST as deepReading } from "@/app/api/premium/tarot-deep/reading/route";
import { PREMIUM_PART_COUNTS_EN } from "@/lib/ai/generatePremiumIntl";
import { mockProvider } from "@/lib/ai/mock";
import { GenerationError } from "@/lib/ai/provider";
import type { ProductId } from "@/lib/pay/catalog";
import type { Handler } from "@/lib/testing/p4";
import {
  DEEP_INPUT_EN, HANGUL, MATCH_BODY_EN, NEWYEAR_BODY_EN, SEOUL_BIRTH, SINGAPORE_BIRTH, buy, chapterOf, dealt, finishPremium, json, localeOf, lotsOf,
  member, reservedCount, setUpIntlRoutes, tearDownIntlRoutes, type Member,
} from "@/lib/testing/intlRoutes";

/**
 * Plan 2026-12-07 task 6.12b: POST /api/premium/<id>/reading with `locale: "en"` writes every part of the English reading
 * (lib/premium/routesIntl.ts) with an English order's lot, saves it as English and signs its chapter `locale: "en"`. A resume
 * token continues in its own language only (the language is in its input hash). The 궁합's chapter route issues an English
 * chapter again from the English chapter body (a partner born abroad).
 */

beforeEach(setUpIntlRoutes);
afterEach(tearDownIntlRoutes);

type Product = keyof typeof PREMIUM_PART_COUNTS_EN;
const HANDLERS: Record<Product, Handler> = { "tarot-deep": deepReading, match: matchReading, "newyear-2027": newYearReading };

/** The English body of `product` (a Singapore birth for the saju-based ones), ready to send. */
async function bodyOf(m: Member, product: Product): Promise<Record<string, unknown>> {
  const unlock = { method: "paid" };
  if (product === "tarot-deep") return { locale: "en", drawToken: await dealt(m.b, "deep-tarot"), input: DEEP_INPUT_EN, unlock };
  if (product === "match") return { locale: "en", ...MATCH_BODY_EN, unlock };
  return { locale: "en", ...NEWYEAR_BODY_EN, unlock };
}

describe.each(Object.keys(HANDLERS) as Product[])("the English %s reading", (product) => {
  const handler = HANDLERS[product];
  const of = PREMIUM_PART_COUNTS_EN[product];

  it("writes every part with an English lot: an English reading, saved as English, its chapter signed en and paid", async () => {
    const m = await member();
    const orderId = await buy(m, product as ProductId, "en", "dodo_test");
    const done = await finishPremium(m.b, handler, await bodyOf(m, product));
    expect(done.status).toBe(200);
    expect(done.body.status).toBe("done");
    expect(JSON.stringify(done.body.reading)).not.toMatch(HANGUL);
    expect(await chapterOf(done.body)).toMatchObject({ kind: product, locale: "en", paid: true });
    expect(await localeOf(m.db, done.body.readingId)).toBe("en");
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: product, status: "active", units_left: 0 }]);
  });

  it("a part that fails gives the lot back; the same resume token then carries on from the parts already written", async () => {
    const m = await member();
    await buy(m, product as ProductId, "en", "dodo_test");
    const body = await bodyOf(m, product);
    const first = await json(await m.b.send(handler, "/r", { body }));
    expect(first).toMatchObject({ status: "continue", done: 1, of });
    const failing = vi.spyOn(mockProvider, "generate").mockRejectedValueOnce(new GenerationError("UPSTREAM"));
    expect((await m.b.send(handler, "/r", { body: { ...body, resume: first.resume } })).status).toBe(502);
    expect(await reservedCount(m.db)).toBe(0);
    failing.mockRestore();
    const resumed = await finishPremium(m.b, handler, { ...body, resume: first.resume });
    expect(resumed.status).toBe(200);
    expect(resumed.body.status).toBe("done");
    expect(JSON.stringify(resumed.body.reading)).not.toMatch(HANGUL);
  });
});

describe("a resume token keeps its language", () => {
  it("a Korean reading's token is refused by the English reading, and an English one by the Korean reading", async () => {
    const m = await member();
    await buy(m, "newyear-2027", "ko", "mock");
    await buy(m, "newyear-2027", "en", "dodo_test");
    // The same input in both languages (a birth in Seoul reads in both).
    const input = { birth: SEOUL_BIRTH, workStatus: "employee", unlock: { method: "paid" } };
    const korean = await json(await m.b.send(newYearReading, "/r", { body: input }));
    expect(korean).toMatchObject({ status: "continue", done: 1 });
    const english = await json(await m.b.send(newYearReading, "/r", { body: { ...input, locale: "en" } }));
    expect(english).toMatchObject({ status: "continue", done: 1 });
    expect(await json(await m.b.send(newYearReading, "/r", { body: { ...input, locale: "en", resume: korean.resume } }))).toMatchObject({ code: "BAD_TOKEN", token: "resume" });
    expect(await json(await m.b.send(newYearReading, "/r", { body: { ...input, resume: english.resume } }))).toMatchObject({ code: "BAD_TOKEN", token: "resume" });
  });

  it("an opening in the other language is not this one's to wait for (review N1): no lot of its own is 402, never 409 opening", async () => {
    const m = await member();
    await buy(m, "newyear-2027", "ko", "mock");
    const korean = await json(await m.b.send(newYearReading, "/r", { body: { birth: SEOUL_BIRTH, workStatus: "employee", unlock: { method: "paid" } } }));
    expect(korean).toMatchObject({ status: "continue", done: 1 });
    // The Korean opening holds its lot; an English one without an English lot is told there is none.
    const english = await m.b.send(newYearReading, "/r", { body: { locale: "en", ...NEWYEAR_BODY_EN, unlock: { method: "paid" } } });
    expect(english.status).toBe(402);
    expect(await json(english)).toMatchObject({ code: "NO_CREDIT" });

    const n = await member();
    await buy(n, "newyear-2027", "en", "dodo_test");
    expect(await json(await n.b.send(newYearReading, "/r", { body: { locale: "en", ...NEWYEAR_BODY_EN, unlock: { method: "paid" } } }))).toMatchObject({ status: "continue" });
    const back = await n.b.send(newYearReading, "/r", { body: { birth: SEOUL_BIRTH, workStatus: "employee", unlock: { method: "paid" } } });
    expect(back.status).toBe(402);
    expect(await json(back)).toMatchObject({ code: "NO_CREDIT" });
  });

  it("an opening in the same language is still waited for: 409 opening", async () => {
    const m = await member();
    await buy(m, "newyear-2027", "en", "dodo_test");
    const body = { locale: "en", ...NEWYEAR_BODY_EN, unlock: { method: "paid" } };
    expect(await json(await m.b.send(newYearReading, "/r", { body }))).toMatchObject({ status: "continue" });
    // A second tab without the resume token: the one lot is held by the first.
    const twin = await m.b.send(newYearReading, "/r", { body });
    expect(twin.status).toBe(409);
    expect(await json(twin)).toMatchObject({ code: "NOT_AVAILABLE", reason: "opening" });
  });

  it("a Korean lot never opens an English premium reading", async () => {
    const m = await member();
    const orderId = await buy(m, "tarot-deep", "ko", "mock");
    const res = await m.b.send(deepReading, "/r", { body: await bodyOf(m, "tarot-deep") });
    expect(res.status).toBe(402);
    expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    expect(await lotsOf(m.db, orderId)).toEqual([{ product_id: "tarot-deep", status: "active", units_left: 1 }]);
  });
});

describe("the English 궁합's chapter issued again", () => {
  it("from the seal, and from the tab's input with its resume token: an English chapter of a Singapore partner", async () => {
    const m = await member();
    await buy(m, "match", "en", "dodo_test");
    const body = { locale: "en", ...MATCH_BODY_EN, partner: { birth: SINGAPORE_BIRTH, label: "Mei" }, unlock: { method: "paid" } };
    const first = await json(await m.b.send(matchReading, "/r", { body }));
    const done = await json(await m.b.send(matchReading, "/r", { body: { ...body, resume: first.resume } }));
    expect(done.status).toBe("done");
    const signed = await chapterOf(done);
    if (signed?.kind !== "match") throw new Error("not a match chapter");

    const fromSeal = await m.b.send(matchChapter, "/api/premium/match/chapter", { body: { locale: "en", readingId: done.readingId, sealed: signed.partner.sealed }, origin: true });
    expect(fromSeal.status).toBe(200);
    expect(await chapterOf({ chapterToken: (await json(fromSeal)).chapterToken, reading: done.reading })).toMatchObject({
      kind: "match", locale: "en", relation: "lover", partner: { label: "Mei" }, me: { birth: { placeId: "sg-singapore" }, profile: { loveStatus: "dating" } }, paid: true,
    });

    const { unlock: _unlock, locale: _locale, ...input } = body;
    const fromInput = await m.b.send(matchChapter, "/api/premium/match/chapter", { body: { locale: "en", readingId: done.readingId, resume: first.resume, input }, origin: true });
    expect(fromInput.status).toBe(200);
    expect(await chapterOf({ chapterToken: (await json(fromInput)).chapterToken, reading: done.reading })).toMatchObject({ kind: "match", locale: "en" });

    // Without `locale` the Korean chapter body cannot read the partner born abroad, nor find the English copy.
    const korean = await m.b.send(matchChapter, "/api/premium/match/chapter", { body: { readingId: done.readingId, sealed: signed.partner.sealed }, origin: true });
    expect(korean.status).toBe(400);
  });
});
