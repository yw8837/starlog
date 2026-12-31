import { cardImage, cardNameIn } from "@starlog/core";
import { afterEach, describe, expect, it } from "vitest";
import enDb from "@/lib/decision.en.generated.json";
import { decisionFor } from "@/lib/decision";
import { setTestDb } from "@/lib/db";
import enNow from "@/lib/i18n/messages/en/now.json";
import { useTestDb } from "@/lib/testing/p4";
import { SHARE_ID as STORE_SHARE_ID, SHARE_TTL_MS as STORE_TTL_MS, saveShare } from "./store";
import { SHARE_ID, SHARE_TTL_MS, decisionForEn, enFaceImage, findEnNowShare, nowShareOgDataEn, parseEnNowShare } from "./now.en";
import { buildDailySharePayload, buildNowSharePayload, parseSharePayload } from "./payload";

afterEach(() => setTestDb(null));

/** The English 지금의 한 장 share on the server (plan 2026-12-02 6.1): the payload the share route writes and the store reads back. */

const DRAW = { cardId: "cups-03", orientation: "upright", pick: 1, deck: "rws1909" } as const;

describe("buildNowSharePayload with locale en", () => {
  it("takes the line and why from the English DB, says locale en, and leaves the Korean payload without the field", () => {
    const entry = enDb["cups-03"].upright;
    expect(decisionForEn("cups-03", "upright")).toEqual({ lean: entry.lean, answers: entry.answers, why: entry.why });
    expect(buildNowSharePayload(DRAW, "en")).toEqual({ kind: "now", v: 1, deck: "rws1909", card: { cardId: "cups-03", orientation: "upright" }, lean: entry.lean, answer: entry.answers[1], why: entry.why, locale: "en" });
    const korean = buildNowSharePayload(DRAW);
    const ko = decisionFor("cups-03", "upright", "rws1909");
    expect(korean).toEqual({ kind: "now", v: 1, deck: "rws1909", card: { cardId: "cups-03", orientation: "upright" }, lean: ko.lean, answer: ko.answers[1], why: ko.why });
    expect(Object.keys(korean!)).not.toContain("locale");
    // English leans as Korean does on every side (scripts/check-decision-db.mjs --locale en).
    expect(buildNowSharePayload(DRAW, "en")?.lean).toBe(korean?.lean);
  });

  it("takes the Starlog design, which the English page draws on now, with the same English line and the Starlog picture's why", () => {
    const entry = enDb["cups-03"].upright;
    expect(decisionForEn("cups-03", "upright", "starlog")).toEqual({ lean: entry.lean, answers: entry.answers, why: entry.whyStarlog });
    expect(buildNowSharePayload({ ...DRAW, deck: "starlog" }, "en")).toEqual({ kind: "now", v: 1, deck: "starlog", card: { cardId: "cups-03", orientation: "upright" }, lean: entry.lean, answer: entry.answers[1], why: entry.whyStarlog, locale: "en" });
    // A share made on the 1909 deck keeps the 1909 picture's why (the first case above).
    expect(entry.whyStarlog).not.toBe(entry.why);
  });

  it("is null for a design that is not one (the English faces' folder is no design), a line the English DB does not have, or no card", () => {
    expect(buildNowSharePayload({ ...DRAW, deck: "starlog-en" }, "en")).toBeNull();
    expect(buildNowSharePayload({ ...DRAW, pick: 3 }, "en")).toBeNull();
    expect(buildNowSharePayload({ ...DRAW, pick: -1 }, "en")).toBeNull();
    expect(buildNowSharePayload({ ...DRAW, cardId: "cups-99" }, "en")).toBeNull();
  });
});

describe("parseSharePayload of a 지금의 한 장 with a locale", () => {
  it("reads an English one back as it was written, and refuses a locale it does not know", () => {
    const english = buildNowSharePayload({ ...DRAW, nick: true }, "en")!;
    expect(parseSharePayload(JSON.stringify(english))).toEqual(english);
    for (const locale of ["ko", "fr", "EN", null, 1]) expect(parseSharePayload(JSON.stringify({ ...english, locale })), JSON.stringify(locale)).toBeNull();
    const korean = buildNowSharePayload(DRAW)!;
    expect(parseSharePayload(JSON.stringify(korean))).toEqual(korean);
  });
});

/** /en/s/<id> reads its share without lib/share/store.ts (which reaches lib/premium through payload.ts; plan 2026-12-02 6.2). */
describe("the English share's own reader", () => {
  const english = buildNowSharePayload(DRAW, "en")!;
  const daily = buildDailySharePayload(
    {
      card: { cardId: "cups-03", orientation: "upright", keyword: "축하" },
      summary: "함께 웃는 하루",
      body: "컵 세 개를 든 세 사람이에요.",
      areas: { love: "a", money: "b", work: "c" },
      lucky: { color: "금색", number: 3 },
      tip: "t",
    },
    "2026-12-06",
  );

  it("keeps the store's address shape and lifetime (written out, held equal here)", () => {
    expect(SHARE_ID.source).toBe(STORE_SHARE_ID.source);
    expect(SHARE_TTL_MS).toBe(STORE_TTL_MS);
  });

  it("reads only an English 지금의 한 장: never a Korean one, another kind, a locale it does not know or a broken one", () => {
    expect(parseEnNowShare(JSON.stringify(english))).toEqual(english);
    expect(parseEnNowShare(JSON.stringify(buildNowSharePayload({ ...DRAW, nick: true }, "en")))).toMatchObject({ nick: true, locale: "en" });
    expect(parseEnNowShare(JSON.stringify(buildNowSharePayload(DRAW)))).toBeNull();
    expect(parseEnNowShare(JSON.stringify(daily))).toBeNull();
    for (const bad of [{ ...english, locale: "fr" }, { ...english, v: 2 }, { ...english, deck: "other" }, { ...english, card: { cardId: "cups-99", orientation: "upright" } }, { ...english, card: { cardId: "cups-03", orientation: "sideways" } }, { ...english, answer: 1 }, { ...english, why: null }, { ...english, nick: "yes" }]) {
      expect(parseEnNowShare(JSON.stringify(bad)), JSON.stringify(bad)).toBeNull();
    }
    expect(parseEnNowShare("not json")).toBeNull();
  });

  it("finds an English share by its address in the store, until it is past its lifetime; anything else is null", async () => {
    const db = useTestDb();
    const now = Date.now();
    const id = await saveShare(db, "now:en:rws1909:cups-03:upright:1", english, now);
    expect(await findEnNowShare(db, id, now)).toEqual({ id, payload: english });
    expect(await findEnNowShare(db, id, now + SHARE_TTL_MS)).toBeNull();
    const korean = await saveShare(db, "now:rws1909:cups-03:upright:1", buildNowSharePayload(DRAW)!, now);
    expect(await findEnNowShare(db, korean, now)).toBeNull();
    const day = await saveShare(db, "daily:device-day", daily, now);
    expect(await findEnNowShare(db, day, now)).toBeNull();
    expect(await findEnNowShare(db, "zzzzzzzzzzzz", now)).toBeNull();
    expect(await findEnNowShare(db, "../../x", now)).toBeNull();
  });

  it("gives the link preview's picture in English: the card and its line, or Taronyang's nickname first; the site's address", () => {
    const origin = "https://starlog.yeolmaeapps.kr";
    const reversed = buildNowSharePayload({ ...DRAW, cardId: "major-17-star", orientation: "reversed" }, "en")!;
    const card = enNow.share.reversed.replace("{card}", cardNameIn("major-17-star", "en"));
    expect(nowShareOgDataEn(reversed, origin)).toEqual({
      label: enNow.shared.eyebrow,
      headline: card,
      body: reversed.answer,
      cards: [{ cardId: "major-17-star", src: `${origin}/cards/og/rws1909/major-17-star.jpg`, reversed: true }],
      host: "starlog.yeolmaeapps.kr",
    });
    const nick = nowShareOgDataEn({ ...reversed, nick: true }, origin);
    expect(nick.label).toBe(enNow.shared.nick);
    expect(Object.values(enNow.types).map((type) => type.name)).toContain(nick.headline);
    expect(nick.body).toBe(`${card} · ${reversed.answer}`);
    expect(JSON.stringify(nick)).not.toMatch(/[가-힣]/);
  });

  it("draws a Starlog share's preview on the Starlog deck's English face, and one made on the 1909 deck on its 1909 face", () => {
    const origin = "https://starlog.yeolmaeapps.kr";
    const starlog = buildNowSharePayload({ ...DRAW, deck: "starlog", cardId: "major-17-star", orientation: "reversed" }, "en")!;
    expect(nowShareOgDataEn(starlog, origin).cards).toEqual([{ cardId: "major-17-star", src: `${origin}/cards/og/starlog-en/major-17-star.jpg`, reversed: true }]);
    expect(nowShareOgDataEn(english, origin).cards?.[0]?.src).toBe(`${origin}/cards/og/rws1909/cups-03.jpg`);
  });

  it("shows a Starlog share's face in the Starlog deck's English lettering on /en/s/<id>, and one made on the 1909 deck in its 1909 scan", () => {
    const starlog = buildNowSharePayload({ ...DRAW, deck: "starlog" }, "en")!;
    expect(enFaceImage(starlog, "sm")).toBe("/cards/starlog-en/cups-03-sm.webp");
    expect(enFaceImage(starlog, "lg")).toBe("/cards/starlog-en/cups-03.webp");
    expect(enFaceImage(english, "sm")).toBe(cardImage("cups-03", "sm"));
    expect(enFaceImage(english, "lg")).toBe(cardImage("cups-03", "lg"));
  });
});
