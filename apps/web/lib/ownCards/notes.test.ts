import { readFileSync } from "node:fs";
import { CARDS } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { CARD_NOTES } from "./notes";
import { WORDS } from "./words";

interface Imagery {
  facts: Array<{ id: string; salience: number }>;
  glosses: Array<{ factId: string; school: string }>;
}
const imageryOf = (id: string) => (JSON.parse(readFileSync(new URL(`../../../../content/kb/cards/${id}.json`, import.meta.url), "utf8")) as { imagery: Imagery }).imagery;

describe("내 카드로 보기's card notes", () => {
  it("covers all 78 cards with keywords for both sides, two things to look at, and Waite's sentence with its page", () => {
    expect(Object.keys(CARD_NOTES).sort()).toEqual(CARDS.map((card) => card.id).sort());
    for (const [id, note] of Object.entries(CARD_NOTES)) {
      expect(note.upright, id).toHaveLength(3);
      expect(note.reversed, id).toHaveLength(3);
      expect(note.look, id).toHaveLength(2);
      for (const { at } of note.look) {
        // On the picture: inside the border, above the title.
        expect(at, id).toBeDefined();
        expect(Math.min(...at!), id).toBeGreaterThan(0.04);
        expect(Math.max(...at!), id).toBeLessThan(0.96);
      }
      const [a, b] = note.look.map(({ at }) => at!);
      expect(Math.hypot(a![0] - b![0], a![1] - b![1]), id).toBeGreaterThan(0.1);
      expect(note.quote.length, id).toBeGreaterThan(10);
      expect(note.page, id).toBeGreaterThanOrEqual(72); // Part II opens the cards on page 72
      expect(note.page, id).toBeLessThanOrEqual(286);
    }
  });

  it("words the knowledge base's own facts, those with a meaning first, and says whose each meaning is", () => {
    for (const [id, { look }] of Object.entries(WORDS)) {
      const { facts, glosses } = imageryOf(id);
      const school = (factId: string) => glosses.find((gloss) => gloss.factId === factId && gloss.school !== "waite-1911")?.school;
      const chosen = facts.sort((a, b) => Number(!school(a.id)) - Number(!school(b.id)) || a.salience - b.salience).slice(0, 2);
      expect(look.map(([factId]) => factId), id).toEqual(chosen.map((fact) => fact.id));
      look.forEach(([factId, , means], i) => {
        expect(Boolean(means), `${id} ${factId}`).toBe(school(factId) !== undefined);
        if (means) expect(school(factId), `${id} ${factId}`).toBe(CARD_NOTES[id]!.look[i]!.by === "starlog" ? "editorial" : "modern");
      });
    }
  });

  it("speaks the screen's 해요체, and says what a mix-up is mixed up with", () => {
    for (const [id, { look, mixup }] of Object.entries(WORDS)) {
      for (const [, see, means] of look) {
        expect(see, id).toMatch(/요$/);
        expect(means ?? "", id).not.toMatch(/([있없한된난인]다|[해예어아]요|있음|없음|읽힘|못함)$/);
      }
      if (mixup) expect(mixup, id).toMatch(/요\.$/);
      expect(JSON.stringify([look, mixup]), id).not.toMatch(/Waite|RWS|스캔|2차 해설/);
    }
  });

  it("stays small enough to travel with the page", () => {
    expect(JSON.stringify(CARD_NOTES).length).toBeLessThan(60_000);
  });
});
