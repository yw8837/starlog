import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ownerPost } from "@/app/api/owner/route";
import { POST as matchTeaser } from "@/app/api/premium/match/teaser/route";
import { POST as newYearTeaser } from "@/app/api/premium/newyear-2027/teaser/route";
import { POST as deepTeaser } from "@/app/api/premium/tarot-deep/teaser/route";
import { mockProvider } from "@/lib/ai/mock";
import {
  ACTIVE_EN, DEEP_INPUT_EN, HANGUL, KUALA_LUMPUR_BIRTH, MATCH_BODY_EN, NEWYEAR_BODY_EN, SEOUL_BIRTH, SINGAPORE_BIRTH, buy, dealt, json, member,
  setUpIntlRoutes, tearDownIntlRoutes,
} from "@/lib/testing/intlRoutes";

/**
 * Plan 2026-12-07 task 6.12a: POST /api/premium/<id>/teaser with `locale: "en"` writes the English preview (lib/premium/routesIntl.ts):
 * the English bodies (births abroad, both people of a 궁합), the English crisis check, the English facts and generators. A body
 * without `locale` is the Korean path, as before.
 */

beforeEach(setUpIntlRoutes);
afterEach(tearDownIntlRoutes);

describe("English premium previews", () => {
  it("the ten-card deep tarot: an English preview of the ten cards", async () => {
    const { b } = await member();
    const res = await b.send(deepTeaser, "/api/premium/tarot-deep/teaser", { body: { locale: "en", drawToken: await dealt(b, "deep-tarot"), input: DEEP_INPUT_EN } });
    expect(res.status).toBe(200);
    const { preview } = await json(res);
    expect(preview.cards).toHaveLength(10);
    expect(JSON.stringify(preview)).not.toMatch(HANGUL);
  });

  it("the compatibility reading: an English preview of a Singapore birth and a Kuala Lumpur one", async () => {
    const { b } = await member();
    const res = await b.send(matchTeaser, "/api/premium/match/teaser", { body: { locale: "en", ...MATCH_BODY_EN } });
    expect(res.status).toBe(200);
    expect(JSON.stringify((await json(res)).preview)).not.toMatch(HANGUL);
  });

  it("the compatibility reading takes a place abroad for the partner too (a Seoul me, a Singapore partner)", async () => {
    const { b } = await member();
    const body = { ...MATCH_BODY_EN, me: { birth: SEOUL_BIRTH }, partner: { birth: SINGAPORE_BIRTH, label: "Mei" } };
    const res = await b.send(matchTeaser, "/api/premium/match/teaser", { body: { locale: "en", ...body } });
    expect(res.status).toBe(200);
  });

  it("the 2027 reading: an English preview of a Singapore birth", async () => {
    const { b } = await member();
    const res = await b.send(newYearTeaser, "/api/premium/newyear-2027/teaser", { body: { locale: "en", ...NEWYEAR_BODY_EN } });
    expect(res.status).toBe(200);
    expect(JSON.stringify((await json(res)).preview)).not.toMatch(HANGUL);
  });

  it("crisis words get the care screen: in the deep spread's note, the 궁합's concern and the partner's label", async () => {
    const { b } = await member();
    const deep = await b.send(deepTeaser, "/api/premium/tarot-deep/teaser", {
      body: { locale: "en", drawToken: await dealt(b, "deep-tarot"), input: { ...DEEP_INPUT_EN, note: ACTIVE_EN } },
    });
    expect(deep.status).toBe(422);
    expect(await json(deep)).toMatchObject({ code: "REFUSED", care: true });
    for (const body of [{ ...MATCH_BODY_EN, concern: ACTIVE_EN }, { ...MATCH_BODY_EN, partner: { birth: KUALA_LUMPUR_BIRTH, label: ACTIVE_EN } }]) {
      const res = await b.send(matchTeaser, "/api/premium/match/teaser", { body: { locale: "en", ...body } });
      expect(res.status).toBe(422);
      expect(await json(res)).toMatchObject({ code: "REFUSED", care: true });
    }
  });

  it("a typed topic is not offered in English: `custom` is refused", async () => {
    const { b } = await member();
    const res = await b.send(deepTeaser, "/api/premium/tarot-deep/teaser", {
      body: { locale: "en", drawToken: await dealt(b, "deep-tarot"), input: { ...DEEP_INPUT_EN, topicId: "custom", topicText: "My new job", whoId: "me" } },
    });
    expect(res.status).toBe(400);
  });
});

describe("English sales closed for the caller (coordinator decision 2026-12-12)", () => {
  it("off: refused with NOT_AVAILABLE, the owner pass included, before anything is generated", async () => {
    const { b } = await member();
    vi.stubEnv("STARLOG_INTL_PAY", "off");
    const generate = vi.spyOn(mockProvider, "generate");
    const res = await b.send(newYearTeaser, "/api/premium/newyear-2027/teaser", { body: { locale: "en", ...NEWYEAR_BODY_EN } });
    expect(res.status).toBe(409);
    expect(await json(res)).toMatchObject({ code: "NOT_AVAILABLE" });
    await b.send(ownerPost, "/api/owner", { body: { code: "owner-code-for-intl-routes-0001" }, origin: true });
    const owner = await b.send(newYearTeaser, "/api/premium/newyear-2027/teaser", { body: { locale: "en", ...NEWYEAR_BODY_EN } });
    expect(owner.status).toBe(409);
    expect(generate).not.toHaveBeenCalled();
  });

  it("owner only: refused for everyone else, written for the owner pass", async () => {
    const { b } = await member();
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    const generate = vi.spyOn(mockProvider, "generate");
    const closed = await b.send(matchTeaser, "/api/premium/match/teaser", { body: { locale: "en", ...MATCH_BODY_EN } });
    expect(closed.status).toBe(409);
    expect(await json(closed)).toMatchObject({ code: "NOT_AVAILABLE" });
    expect(generate).not.toHaveBeenCalled();
    await b.send(ownerPost, "/api/owner", { body: { code: "owner-code-for-intl-routes-0001" }, origin: true });
    const res = await b.send(matchTeaser, "/api/premium/match/teaser", { body: { locale: "en", ...MATCH_BODY_EN } });
    expect(res.status).toBe(200);
    expect(JSON.stringify((await json(res)).preview)).not.toMatch(HANGUL);
  });

  it("a buyer is never kept from what they bought: an unopened English purchase of the product (a set's lot too) opens its preview", async () => {
    const m = await member();
    await buy(m, "newyear-2027", "en", "dodo_test");
    await buy(m, "set-2027", "en", "dodo_test");
    vi.stubEnv("STARLOG_INTL_PAY", "off");
    const year = await m.b.send(newYearTeaser, "/api/premium/newyear-2027/teaser", { body: { locale: "en", ...NEWYEAR_BODY_EN } });
    expect(year.status).toBe(200);
    expect(JSON.stringify((await json(year)).preview)).not.toMatch(HANGUL);
    // The 궁합 is held by the set's lot alone.
    expect((await m.b.send(matchTeaser, "/api/premium/match/teaser", { body: { locale: "en", ...MATCH_BODY_EN } })).status).toBe(200);
  });

  it("a Korean purchase does not count: with only a Korean lot of the product, closed English sales refuse it", async () => {
    const m = await member();
    await buy(m, "newyear-2027", "ko", "mock");
    vi.stubEnv("STARLOG_INTL_PAY", "off");
    const generate = vi.spyOn(mockProvider, "generate");
    const res = await m.b.send(newYearTeaser, "/api/premium/newyear-2027/teaser", { body: { locale: "en", ...NEWYEAR_BODY_EN } });
    expect(res.status).toBe(409);
    expect(await json(res)).toMatchObject({ code: "NOT_AVAILABLE" });
    expect(generate).not.toHaveBeenCalled();
  });

  it("the Korean preview does not ask: closed English sales leave it as before", async () => {
    const { b } = await member();
    vi.stubEnv("STARLOG_INTL_PAY", "off");
    const body = { me: { birth: SEOUL_BIRTH }, partner: { birth: { ...SEOUL_BIRTH, gender: "male", year: 1990 }, label: "민수" }, relation: "lover", ack: true };
    expect((await b.send(matchTeaser, "/api/premium/match/teaser", { body })).status).toBe(200);
  });
});

describe("a Korean body on the Korean path, unchanged", () => {
  it("a Korean 궁합 preview is written in Korean", async () => {
    const { b } = await member();
    const body = { me: { birth: SEOUL_BIRTH }, partner: { birth: { ...SEOUL_BIRTH, gender: "male", year: 1990 }, label: "민수" }, relation: "lover", ack: true };
    const res = await b.send(matchTeaser, "/api/premium/match/teaser", { body });
    expect(res.status).toBe(200);
    expect(JSON.stringify((await json(res)).preview)).toMatch(HANGUL);
  });

  it("without `locale` a place abroad is refused, as before", async () => {
    const { b } = await member();
    const res = await b.send(newYearTeaser, "/api/premium/newyear-2027/teaser", { body: NEWYEAR_BODY_EN });
    expect(res.status).toBe(400);
  });
});
