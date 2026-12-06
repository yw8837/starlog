import { describe, expect, it } from "vitest";
import enDb from "@/lib/decision.en.generated.json";
import { decisionFor } from "@/lib/decision";
import { decisionForEn } from "./now.en";
import { buildNowSharePayload, parseSharePayload } from "./payload";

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

  it("is null for the Starlog design, a line the English DB does not have, or no card", () => {
    expect(buildNowSharePayload({ ...DRAW, deck: "starlog" }, "en")).toBeNull();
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
