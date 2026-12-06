import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BIRTH_CARDS, solarBirthDate, solarBirthDateCode } from "./birthCard";
import { birthCardsIn } from "./birthCard.en";

/** Hangul syllables and jamo: none may reach an English page. */
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

const EN_LINES: Record<string, { traits: string[]; asks: string; nudge: string }> = JSON.parse(
  readFileSync(new URL("../../../content/i18n/en/birthCards.json", import.meta.url), "utf8"),
);

describe("birthCardsIn: the birth cards in a locale (plan 2026-12-02 Stage 2.1)", () => {
  it("gives Korean the cards as they are", () => {
    expect(birthCardsIn("ko")).toBe(BIRTH_CARDS);
  });

  it("gives English the 22 cards in the Korean order, three traits each, a question and a nudge, and no Hangul", () => {
    const en = birthCardsIn("en");
    expect(en).toHaveLength(22);
    expect(en.map(({ slug, cardId, number, roman }) => [slug, cardId, number, roman])).toEqual(BIRTH_CARDS.map(({ slug, cardId, number, roman }) => [slug, cardId, number, roman]));
    for (const card of en) {
      expect(card.traits, card.slug).toHaveLength(3);
      for (const line of [card.name, ...card.traits, card.asks, card.nudge]) expect(line.trim(), card.slug).not.toBe("");
      // basis is the Korean knowledge base phrases: not carried into English.
      expect(card, card.slug).not.toHaveProperty("basis");
      expect(JSON.stringify(card), card.slug).not.toMatch(HANGUL);
    }
  });

  it("takes the lines from content/i18n/en/birthCards.json and the names from the deck's English names", () => {
    const en = birthCardsIn("en");
    expect(Object.keys(EN_LINES).sort()).toEqual(BIRTH_CARDS.map((card) => card.slug).sort());
    for (const card of en) expect({ traits: [...card.traits], asks: card.asks, nudge: card.nudge }, card.slug).toEqual(EN_LINES[card.slug]);
    expect(en.find((card) => card.slug === "hermit")?.name).toBe("The Hermit");
    expect(en.find((card) => card.slug === "wheel-of-fortune")?.name).toBe("Wheel of Fortune");
  });
});

describe("solarBirthDateCode: the date, or why it is refused, as a code an English form words itself", () => {
  const TODAY = { year: 2026, month: 10, day: 22 };
  const solar = (year: number, month: number, day: number) => ({ calendar: "solar" as const, year, month, day, isLeapMonth: false });
  const lunar = (year: number, month: number, day: number, isLeapMonth = false) => ({ calendar: "lunar" as const, year, month, day, isLeapMonth });

  it("gives the solar date as solarBirthDate does", () => {
    expect(solarBirthDateCode(solar(1990, 5, 15), TODAY)).toEqual({ date: { year: 1990, month: 5, day: 15 } });
    expect(solarBirthDateCode(lunar(2000, 1, 1), TODAY)).toEqual({ date: { year: 2000, month: 2, day: 5 } });
    expect(solarBirthDateCode(solar(2026, 10, 22), TODAY)).toEqual({ date: { year: 2026, month: 10, day: 22 } });
  });

  it("is NO_SUCH_DAY for a day that does not exist and AFTER_TODAY for one after today in Korea", () => {
    expect(solarBirthDateCode(lunar(1990, 1, 1, true), TODAY)).toEqual({ code: "NO_SUCH_DAY" });
    expect(solarBirthDateCode(solar(2026, 10, 23), TODAY)).toEqual({ code: "AFTER_TODAY" });
    expect(solarBirthDateCode(solar(2026, 12, 31), TODAY)).toEqual({ code: "AFTER_TODAY" });
  });

  it("is what solarBirthDate words in Korean, refusal by refusal", () => {
    expect(solarBirthDate(lunar(1990, 1, 1, true), TODAY)).toEqual({ error: "없는 날짜예요. 양력·음력과 날짜를 다시 확인해 주세요." });
    expect(solarBirthDate(solar(2026, 10, 23), TODAY)).toEqual({ error: "오늘 이후의 날짜는 고를 수 없어요." });
  });
});
