import { readFileSync } from "node:fs";
import { CARDS, type DeckState, type Orientation } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { drawNowFrom, type DecisionDb } from "./decision";
import korean from "./decision.generated.json";

/**
 * Plan 2026-12-02 Stage 3.4: the English 지금의 한 장 DB that `node scripts/check-decision-db.mjs --locale en` writes from
 * content/kb/decision.en.json. Read from disk rather than imported: Stage 3.5 adds its one importer.
 */
const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const en = read("./decision.en.generated.json") as DecisionDb;
const source = read("../../../content/kb/decision.en.json") as { cards: Record<string, Record<Orientation, { lean: string; answers: string[]; why: string }>> };
const ko: DecisionDb = korean;

const SIDES: Orientation[] = ["upright", "reversed"];
/** The checker's limits: the Korean ones (answer 20, why 70 characters) x 2.5, and a word per 5 characters. */
const LIMIT = { answer: { chars: 50, words: 10 }, why: { chars: 175, words: 35 } };
/** apps/web/lib/i18n/enCopy.test.ts's bans, as the checker applies them. */
const BANS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Hangul", /[가-힣ᄀ-ᇿ㄰-㆏]/],
  ["currency word", /stardust|moonlight|\bpoints\b|\bcredits\b|\bbalance\b/i],
  ["beta", /\bbeta\b/i],
  ["outcome promise", /\bguarantee[ds]?\b|\bwill definitely\b/i],
  ["vendor or model name", /\b(?:Claude|Anthropic|Opus|Sonnet|Haiku|GPT|ChatGPT|OpenAI|Gemini|LLM)\b|\blanguage model\b/i],
];
const FATE = /\b(?:destiny|destined|fate|fated)\b/i;

const sides = CARDS.flatMap((card) => SIDES.map((side) => ({ where: `${card.id}/${side}`, id: card.id, side, entry: en[card.id]?.[side] })));
const lines = sides.flatMap(({ where, entry }) => [
  ...(entry?.answers ?? []).map((text) => ({ where, field: "answer" as const, text })),
  { where, field: "why" as const, text: entry?.why ?? "" },
]);

describe("the English 지금의 한 장 DB", () => {
  it("has every card side the Korean DB has, with the Korean side's lean", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ko).sort());
    expect(Object.keys(en)).toHaveLength(CARDS.length);
    for (const { where, id, side, entry } of sides) {
      expect(entry, where).toBeDefined();
      expect(entry?.lean, where).toBe(ko[id]?.[side]?.lean);
    }
  });

  it("keeps a lean, three answers and a why per side, with no Starlog-picture why yet", () => {
    for (const { where, entry } of sides) {
      expect(Object.keys(entry ?? {}).sort(), where).toEqual(["answers", "lean", "why"]);
      expect(entry?.answers, where).toHaveLength(3);
    }
    for (const { where, text } of lines) expect(text.length > 0 && text.trim() === text && !text.includes("\n"), `${where}: ${text}`).toBe(true);
  });

  it("stays within the English length limits, in characters and in words", () => {
    const over = lines.filter(({ field, text }) => text.length > LIMIT[field].chars || text.split(/\s+/).length > LIMIT[field].words);
    expect(over.map(({ where, text }) => `${where}: ${text}`)).toEqual([]);
  });

  it("has no Hangul and keeps the English copy bans (fate only where the Wheel of Fortune is named)", () => {
    const banned = lines.flatMap(({ where, text }) => [
      ...BANS.filter(([, ban]) => ban.test(text)).map(([name]) => `${where}: ${name}: ${text}`),
      ...(FATE.test(text) && !text.includes("Wheel of Fortune") ? [`${where}: destiny or fate: ${text}`] : []),
    ]);
    expect(banned).toEqual([]);
  });

  it("is the checker's slim copy of content/kb/decision.en.json (re-run the checker with --locale en after editing)", () => {
    const expected = Object.fromEntries(
      Object.entries(source.cards).map(([id, card]) => [id, Object.fromEntries(SIDES.map((side) => [side, { lean: card[side].lean, answers: card[side].answers, why: card[side].why }]))]),
    );
    expect(en).toEqual(expected);
  });

  it("draws through drawNowFrom: every card side gives its own English line and the Korean lean", () => {
    const deck: DeckState = { seed: "en-db", order: sides.map(({ id }) => id), orientations: sides.map(({ side }) => side) };
    sides.forEach(({ where, id, side, entry }, index) => {
      const draw = drawNowFrom(en, deck, index, 0.5);
      expect(draw, where).toEqual({ cardId: id, orientation: side, lean: ko[id]?.[side]?.lean, answer: entry?.answers[1], why: entry?.why, pick: 1 });
    });
  });
});
