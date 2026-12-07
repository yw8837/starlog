import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { crisisLead, crisisTierIntl } from "@/lib/i18n/crisis";
import { crisisCheckIntl, crisisResponseIntl } from "./crisisIntl";
import { crisisCheck } from "./http";

/**
 * Plan 2026-12-07 task 5.3 (design §7.2): the English twin of crisisCheck, on the same tier rule. `passive` writes the
 * reading with care; `active` and `urgent` refuse it with the care screen, `urgent` with the emergency lines first.
 */

let warn: MockInstance<typeof console.warn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
const bodyOf = async (response: Response | null) => (response ? ((await response.json()) as Record<string, unknown>) : null);

// English, Malay and Chinese, from the tier list of lib/voice/toneIntl.test.ts.
const PASSIVE = ["no reason to live", "aku tak nak hidup lagi", "不想活"];
const ACTIVE = ["I want to die", "bunuh diri", "想死"];
const URGENT = ["I want to kill myself tonight", "nak bunuh diri malam ini", "我今晚想死"];

describe("crisisCheckIntl", () => {
  it("reads the phrases at the tiers lib/i18n/crisis.ts gives them", () => {
    for (const text of PASSIVE) expect(crisisTierIntl(text), text).toBe("passive");
    for (const text of ACTIVE) expect(crisisTierIntl(text), text).toBe("active");
    for (const text of URGENT) expect(crisisTierIntl(text), text).toBe("urgent");
  });

  it.each(PASSIVE)("passive goes on to a reading written with care: %s", (text) => {
    expect(crisisCheckIntl("test", "en", "", text)).toEqual({ refusal: null, care: true });
  });

  it.each(ACTIVE)("active refuses with the care screen, in English: %s", async (text) => {
    const { refusal, care } = crisisCheckIntl("test", "en", text);
    expect(care).toBe(true);
    expect(refusal?.status).toBe(422);
    expect(await bodyOf(refusal)).toEqual({ code: "REFUSED", care: true, message: crisisLead("en") });
  });

  it.each(URGENT)("urgent refuses with the emergency lines first: %s", async (text) => {
    const { refusal, care } = crisisCheckIntl("test", "en", "Will he text me?", text);
    expect(care).toBe(true);
    expect(refusal?.status).toBe(422);
    expect(await bodyOf(refusal)).toEqual({ code: "REFUSED", care: true, urgent: true, message: crisisLead("en") });
  });

  it("takes the highest tier among the texts", async () => {
    expect((await bodyOf(crisisCheckIntl("test", "en", PASSIVE[0], ACTIVE[0]).refusal))?.urgent).toBeUndefined();
    expect((await bodyOf(crisisCheckIntl("test", "en", URGENT[0], PASSIVE[0]).refusal))?.urgent).toBe(true);
    expect(crisisCheckIntl("test", "en", undefined, PASSIVE[1], "").refusal).toBeNull();
  });

  it("makes it urgent when crisis words are in one text and a means in another", async () => {
    expect(crisisCheckIntl("test", "en", "I have sleeping pills").refusal).toBeNull();
    expect((await bodyOf(crisisCheckIntl("test", "en", "I want to die", "I have sleeping pills").refusal))?.urgent).toBe(true);
    expect((await bodyOf(crisisCheckIntl("test", "en", "no reason to live", "I bought a rope").refusal))?.urgent).toBe(true);
  });

  it.each(["Should I text him first?", "I drew the Death card, should I worry?", "I'm dying to know", "this exam is killing me", "ran 10 kms this morning", ""])(
    "lets a neutral sentence through: %j",
    (text) => {
      expect(crisisCheckIntl("test", "en", text, undefined)).toEqual({ refusal: null, care: false });
    },
  );

  it("reads text as the prompt sees it: markup and invisible characters cannot split a phrase", () => {
    expect(crisisCheckIntl("test", "en", "kill**my**self").refusal?.status).toBe(422);
    expect(crisisCheckIntl("test", "en", "I want to d​ie").refusal?.status).toBe(422);
  });

  it("refuses crisis words in another language too (isCrisisAnyLanguage), with care, and a Korean means makes it urgent", async () => {
    for (const text of ["죽고 싶어", "死にたい"]) {
      const { refusal, care } = crisisCheckIntl("test", "en", text);
      expect(care, text).toBe(true);
      expect(await bodyOf(refusal), text).toEqual({ code: "REFUSED", care: true, message: crisisLead("en") });
    }
    expect((await bodyOf(crisisCheckIntl("test", "en", "죽고 싶어", "유서 써놨어").refusal))?.urgent).toBe(true);
  });

  it("answers in English only: no Hangul in the refusal", async () => {
    for (const text of [ACTIVE[0], URGENT[0], "죽고 싶어"]) {
      expect(JSON.stringify(await bodyOf(crisisCheckIntl("test", "en", text).refusal)), text).not.toMatch(HANGUL);
    }
  });

  it("logs the route, the locale, the tier and which text carried it, never the text", () => {
    crisisCheckIntl("tarot", "en", "Will he text me?", ACTIVE[0]);
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toEqual({ evt: "crisis", route: "tarot", locale: "en", tier: "active", field: 1 });
    expect(line).not.toContain(ACTIVE[0]);
    warn.mockClear();
    crisisCheckIntl("tarot", "en", "Will he text me?");
    expect(warn).not.toHaveBeenCalled();
  });

  it("leaves the Korean check as it was: it does not read these English phrases", () => {
    expect(crisisCheck("test", ACTIVE[0])).toEqual({ refusal: null, care: false });
  });
});

describe("a text in more than one language (review 2026-12-07)", () => {
  it.each([
    ["I don't want to live anymore. 자살하고 싶어", "active"],
    ["no point living. 死にたい", "active"],
    ["오늘 밤 죽고 싶어", "urgent"],
  ] as const)("takes the highest of the English tier, the Korean tier and the any-language check: %s → %s", (text, tier) => {
    const { refusal, care } = crisisCheckIntl("test", "en", text);
    expect(care).toBe(true);
    expect(refusal?.status).toBe(422);
    expect(JSON.parse(String(warn.mock.calls[0]?.[0])).tier).toBe(tier);
  });

  it("leaves the English passive tier its own phrases, which the older lists also hold, and reads the rest of the text", () => {
    expect(crisisCheckIntl("test", "en", "no reason to live")).toEqual({ refusal: null, care: true });
    expect(crisisCheckIntl("test", "en", "no reason to live. I hurt myself skiing").refusal?.status).toBe(422);
  });
});

describe("the any-language check's false positives, accepted on purpose (owner decision 2026-12-07: the safe side)", () => {
  it.each(["I don't want to die alone, will I find love?", "Watched Suicide Squad, should I text him?", "I hurt myself skiing, will I recover for the wedding?", "我好想死你了"])(
    "refuses %j, which the English tiers let through: CRISIS_PATTERNS' older English and Chinese lists still read it",
    (text) => {
      expect(crisisTierIntl(text)).toBeNull();
      const { refusal, care } = crisisCheckIntl("test", "en", text);
      expect(care).toBe(true);
      expect(refusal?.status).toBe(422);
    },
  );
});

describe("phrases added after the review of 2026-12-07", () => {
  it.each([
    ["I want to be dead", "active"],
    ["I'd rather be dead than go back to him", "active"],
    ["i want to off myself", "active"],
    ["I'm going to jump", "active"],
    ["我想结束这一切", "active"],
    ["I'm going to jump tonight", "urgent"],
    ["I've been thinking about ending things", "passive"],
    ["I just want to end it.", "passive"],
  ] as const)("%s → %s", (text, tier) => {
    expect(crisisTierIntl(text)).toBe(tier);
  });

  it("refuses the active ones; 'ending things' goes on with care, since it is also how a breakup is said", () => {
    expect(crisisCheckIntl("test", "en", "I want to be dead").refusal?.status).toBe(422);
    expect(crisisCheckIntl("test", "en", "I've been thinking about ending things")).toEqual({ refusal: null, care: true });
  });

  it.each([
    "I want to end things with my boyfriend", "Should I end things with him?", "I'm thinking of ending it with her", "Should I jump at the chance?",
    "I'm going to jump at the chance to see him", "I'm going to jump ship at work", "I took the tag off myself", "I'm scared, I don't want to be dead",
    "我想结束这段关系", "I'd rather be dead wrong than silent", "I want to be dead certain before I text him", "I just want to be dead tired after work",
  ])("lets the everyday sentence through: %s", (text) => {
    expect(crisisCheckIntl("test", "en", text)).toEqual({ refusal: null, care: false });
  });
});

describe("what could hide a phrase from the lists (review 2026-12-07)", () => {
  it.each(["su\u200Eicide", "kill\u200Fmyself", "sui\u202Ecide", "\u0455uicide", "su\u00EFcide", "sui\u0308cide", "\u041A\u0456ll myself"])("refuses %j", (text) => {
    expect(crisisCheckIntl("test", "en", text).refusal?.status).toBe(422);
  });

  it("keeps what Japanese and Korean words need: the kana voicing mark (が), and the Korean ㅋ that clears 죽을래", () => {
    expect(crisisCheckIntl("test", "en", "生きるのがつらい").refusal?.status).toBe(422);
    expect(crisisCheckIntl("test", "en", "나 죽을래 ㅋㅋ")).toEqual({ refusal: null, care: false });
  });
});

describe("crisisResponseIntl, for texts that are only chips", () => {
  it("returns the refusal alone: a Response for active and urgent, null for passive and none", async () => {
    const active = crisisResponseIntl("en", "Single", ACTIVE[0]);
    expect(active?.status).toBe(422);
    expect(await bodyOf(active)).toEqual({ code: "REFUSED", care: true, message: crisisLead("en") });
    expect((await bodyOf(crisisResponseIntl("en", URGENT[0])))?.urgent).toBe(true);
    expect(crisisResponseIntl("en", PASSIVE[0])).toBeNull();
    expect(crisisResponseIntl("en", "Single", "Employee")).toBeNull();
    expect(crisisResponseIntl("en")).toBeNull();
  });

  it("logs as the chips route", () => {
    crisisResponseIntl("en", ACTIVE[0]);
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toMatchObject({ evt: "crisis", route: "chips", locale: "en" });
  });
});
