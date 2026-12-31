import { CARDS, DEFAULT_REVERSAL_RATE, createDeck, getCard, type DeckState, type Orientation } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { decisionFor, drawNow, drawNowFrom, type DecisionDb } from "./decision";
import runtime from "./decision.generated.json";
import { formatMessage } from "./i18n/format";
import enNow from "./i18n/messages/en/now.json";
import koNow from "./i18n/messages/ko/now.json";
import { NOW_TYPE_SLUGS, NOW_TYPES, nowFacts, nowShareText, nowType, nowTypeOf, pairLine, type NowTypeSlug } from "./tarotType";

/**
 * Plan 2026-12-02 Stage 3.3: 지금의 한 장 draws from the DB it is handed (drawNowFrom), so the English page can bring its own
 * (Stage 3.4) without a second lookup in the Korean one; drawNow stays the Korean wrapper. The nickname comes from the card's
 * element and the draw's own lean (nowTypeOf); its English words are messages/en/now.json templates.
 */

const FIXTURE: DecisionDb = {
  "major-00-fool": {
    // The Korean DB says "go" for this side: the draw's own lean must win.
    upright: { lean: "rethink", answers: ["first line", "second line", "third line"], why: "why, upright" },
    reversed: { lean: "wait", answers: ["fourth line", "fifth line", "sixth line"], why: "why, reversed", whyStarlog: "why, Starlog picture" },
  },
  "major-01-magician": {
    upright: { lean: "go", answers: ["seventh line", "eighth line", "ninth line"], why: "why, magician" },
  },
};
const DECK: DeckState = {
  seed: "fixture",
  order: ["major-00-fool", "major-00-fool", "major-01-magician", "major-99-nobody"],
  orientations: ["upright", "reversed", "reversed", "upright"],
};

describe("drawNowFrom: a draw from the DB it is handed", () => {
  it("reads the card, its side, the lean, one of the three lines and the why from that DB", () => {
    expect(drawNowFrom(FIXTURE, DECK, 0, 0)).toEqual({ cardId: "major-00-fool", orientation: "upright", lean: "rethink", answer: "first line", why: "why, upright", pick: 0 });
    expect(drawNowFrom(FIXTURE, DECK, 0, 0.5).answer).toBe("second line");
    expect(drawNowFrom(FIXTURE, DECK, 0, 0.9999)).toMatchObject({ answer: "third line", pick: 2 });
    // out-of-range numbers still land on a real line, as drawNow's do
    expect(drawNowFrom(FIXTURE, DECK, 0, 1).answer).toBe("third line");
    expect(drawNowFrom(FIXTURE, DECK, 0, -0.5).answer).toBe("first line");
  });

  it("points the why at the Starlog picture only where the entry has one (a side without one keeps its why)", () => {
    expect(drawNowFrom(FIXTURE, DECK, 1, 0, "starlog").why).toBe("why, Starlog picture");
    expect(drawNowFrom(FIXTURE, DECK, 1, 0, "rws1909").why).toBe("why, reversed");
    expect(drawNowFrom(FIXTURE, DECK, 0, 0, "starlog").why).toBe("why, upright");
  });

  it("throws for a side or a card the DB does not have, and for an index outside the deck", () => {
    expect(() => drawNowFrom(FIXTURE, DECK, 2, 0)).toThrow(/major-01-magician \(reversed\)/);
    expect(() => drawNowFrom(FIXTURE, DECK, 3, 0)).toThrow(/major-99-nobody/);
    expect(() => drawNowFrom(FIXTURE, DECK, 4, 0)).toThrow(RangeError);
    expect(() => drawNowFrom(FIXTURE, DECK, 0.5, 0)).toThrow(RangeError);
  });

  it("is what drawNow does over the Korean DB (drawNow keeps its signature and its draws)", () => {
    const korean: DecisionDb = runtime;
    const deck = createDeck("now-en-test-seed", DEFAULT_REVERSAL_RATE);
    for (let index = 0; index < deck.order.length; index++) {
      for (const random of [0, 0.4, 0.99]) {
        for (const design of ["rws1909", "starlog"] as const) {
          expect(drawNow(deck, index, random, design)).toEqual(drawNowFrom(korean, deck, index, random, design));
        }
      }
      expect(drawNow(deck, index, 0.4)).toEqual(drawNowFrom(korean, deck, index, 0.4));
    }
  });
});

describe("nowTypeOf: the nickname from the card's element and the draw's own lean", () => {
  it("names the same nickname as nowType for all 156 Korean faces", () => {
    for (const card of CARDS) {
      for (const side of ["upright", "reversed"] as Orientation[]) {
        expect(nowTypeOf(card.element, decisionFor(card.id, side).lean)).toBe(nowType(card.id, side));
      }
    }
  });

  it("follows the handed DB's lean, not the Korean one", () => {
    const draw = drawNowFrom(FIXTURE, DECK, 0, 0);
    const { element } = getCard(draw.cardId);
    expect(nowTypeOf(element, draw.lean)).toBe(`now-${element}-rethink`);
    expect(nowType(draw.cardId, draw.orientation)).toBe(`now-${element}-go`);
  });
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const en = (source: string, values: Record<string, string> = {}) => formatMessage(source, values, "en");
const ko = (source: string, values: Record<string, string> = {}) => formatMessage(source, values, "ko");
const factsKo = (slug: NowTypeSlug, polite = false) =>
  ko(polite ? koNow.factsPolite : koNow.facts, { element: koNow.element[NOW_TYPES[slug].element], lean: koNow.lean[NOW_TYPES[slug].lean] });

describe("the nickname's words as templates (messages/*/now.json)", () => {
  it("the Korean templates say exactly what lib/tarotType.ts says today, for every nickname, fact, share text and pair", () => {
    for (const slug of NOW_TYPE_SLUGS) {
      expect(koNow.types[slug]).toEqual({ name: NOW_TYPES[slug].name, line: NOW_TYPES[slug].line });
      expect(factsKo(slug)).toBe(nowFacts(slug));
      expect(factsKo(slug, true)).toBe(nowFacts(slug, { polite: true }));
      for (const reversed of [false, true]) {
        const card = reversed ? ko(koNow.share.reversed, { card: "바보" }) : "바보";
        expect(ko(koNow.share.nickname, { name: koNow.types[slug].name, card })).toBe(nowShareText({ cardName: "바보", reversed, slug }));
        expect(ko(koNow.share.cardOnly, { card })).toBe(nowShareText({ cardName: "바보", reversed, slug: null }));
      }
      for (const mine of NOW_TYPE_SLUGS) {
        const a = NOW_TYPES[slug];
        const b = NOW_TYPES[mine];
        expect(koNow.pair[a.element === b.element ? "same" : "other"][a.lean === b.lean ? "same" : "other"]).toBe(pairLine(slug, mine));
      }
    }
  });

  it("English has a name and a line for each of the 12, every name once, no Hangul", () => {
    expect(Object.keys(enNow.types).sort()).toEqual([...NOW_TYPE_SLUGS].sort());
    expect(new Set(NOW_TYPE_SLUGS.map((slug) => enNow.types[slug].name)).size).toBe(12);
    for (const slug of NOW_TYPE_SLUGS) {
      for (const text of [enNow.types[slug].name, enNow.types[slug].line]) {
        expect(text.trim(), slug).not.toBe("");
        expect(HANGUL.test(text), slug).toBe(false);
      }
    }
  });

  it("English facts name the element and the lean of the draw", () => {
    for (const slug of NOW_TYPE_SLUGS) {
      const element = enNow.element[NOW_TYPES[slug].element];
      const lean = enNow.lean[NOW_TYPES[slug].lean];
      for (const source of [enNow.facts, enNow.factsPolite]) {
        const text = en(source, { element, lean });
        expect(text).toContain(element);
        expect(text).toContain(lean);
        expect(HANGUL.test(text)).toBe(false);
      }
    }
  });

  it("English share text names Taronyang, the nickname, the card and One Card for Now at Starlog; the card only where no nickname was shown", () => {
    const card = en(enNow.share.reversed, { card: "The Fool" });
    expect(card).toContain("The Fool");
    expect(card).toContain("reversed");
    const withName = en(enNow.share.nickname, { name: enNow.types["now-water-wait"].name, card });
    for (const part of ["Taronyang", enNow.types["now-water-wait"].name, card, "One Card for Now", "Starlog"]) expect(withName).toContain(part);
    const cardOnly = en(enNow.share.cardOnly, { card });
    for (const part of [card, "One Card for Now", "Starlog"]) expect(cardOnly).toContain(part);
    expect(cardOnly).not.toContain("Taronyang");
  });

  it("English pair lines: one for each of the four cases, no score or verdict on the two people", () => {
    const lines = [enNow.pair.same.same, enNow.pair.same.other, enNow.pair.other.same, enNow.pair.other.other];
    expect(new Set(lines).size).toBe(4);
    for (const line of lines) {
      expect(HANGUL.test(line)).toBe(false);
      expect(line).not.toMatch(/\d|%|score|compatib|soulmate|match/i);
    }
  });
});
