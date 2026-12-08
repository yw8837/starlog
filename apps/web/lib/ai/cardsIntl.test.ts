import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  TEMPLATES, TOPICS_BY_WHO, cardAliasesIn, cardNameIn, conditionText, positionLabel, topicLabel, topicQuestion, whenLabel, type DrawnCard, type TemplateId,
  type When, type Who,
} from "@starlog/core";
import { describe, expect, it } from "vitest";
import decisionEn from "@/lib/decision.en.generated.json";
import { WEB } from "@/lib/i18n/testing/importWalk";
import { KB_CARDS, kbCard, type ReversedMode } from "@/lib/kb";
import { kbText } from "@/lib/kb/i18n";
import { LET_GO_GOALS_EN, ROMANCE_WORDS_EN, buildTarotContextEn, starlogCardEn, starlogGlossesEn } from "./cardsIntl";
import { POSITION_LENS_EN } from "./prompts/intl/tarot";
import { buildTarotContext, chooseReversedMode, letsGo } from "./prompts/tarot";
import { STARLOG_EN, intlCard } from "./testing/intlFixtures";
import { cardSectionViolationsIntl } from "./validateIntl";

const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;
const GENDERED = /\b(?:he|she|him|his|her|hers|himself|herself)\b/i;
const IDS = KB_CARDS.map((card) => card.id);
/** Every reversed mode a card can be read in: the Korean KB's allowed modes and every mode the English KB glosses. */
const modesOf = (id: string) => [...new Set([...kbCard(id).reversedModes.allowed, ...(Object.keys(kbText("en", id).reversedGloss) as ReversedMode[])])];

describe("starlogCardEn", () => {
  it("covers all 78 cards", () => expect(IDS).toHaveLength(78));

  describe.each(IDS)("%s", (id) => {
    const ko = kbCard(id).imagery.decks?.starlog;
    const card = starlogCardEn("Now", id);

    it("has the Korean Starlog picture's fact ids, in order, each with English text", () => {
      expect(ko).toBeDefined();
      expect(card.facts.length).toBeGreaterThan(0);
      expect(card.facts.map((f) => f.id)).toEqual(ko!.facts.map((f) => f.id));
      for (const fact of card.facts) expect(fact.text.trim()).not.toBe("");
    });

    it("has one misdescription per Korean Starlog misdescription", () => {
      expect(card.misdescriptions).toHaveLength(ko!.misdescriptions.length);
    });

    it("names the card as @starlog/core does", () => {
      expect(card.name).toBe(cardNameIn(id, "en"));
      expect(card.aliases).toEqual(cardAliasesIn(id, "en"));
    });

    it("writes no Hangul and no he/she, upright or reversed in any mode", () => {
      const all = [card, ...modesOf(id).map((mode) => starlogCardEn("Now", id, "reversed", mode))];
      expect(JSON.stringify(all)).not.toMatch(HANGUL);
      for (const c of all) for (const text of [...c.facts.map((f) => f.text), c.reversedGloss]) expect(text).not.toMatch(GENDERED);
    });

    it("each misdescription regex catches its wrong sentence and none of the card's facts, name or aliases", () => {
      const own = [card.name, ...card.aliases, ...card.facts.map((f) => f.text)];
      for (const { wrong, regex } of card.misdescriptions) {
        const re = new RegExp(regex, "i");
        expect(re.test(wrong), `${regex} misses "${wrong}"`).toBe(true);
        for (const text of own) expect(re.test(text), `${regex} matches "${text}"`).toBe(false);
      }
    });

    it("passes the validator's picture checks with any one picture fact copied as written", () => {
      for (const fact of card.facts) {
        const out: string[] = [];
        cardSectionViolationsIntl("Now", fact.text, card, out);
        expect(out, fact.text).toEqual([]);
      }
    });

    it("reads the English reversed gloss of the mode, the card's default mode when none is given, and none upright", () => {
      const en = kbText("en", id).reversedGloss;
      expect(card.reversedGloss).toBe("");
      expect(starlogCardEn("Now", id, "reversed").reversedGloss).toBe(en[kbCard(id).reversedModes.default] ?? "");
      for (const mode of modesOf(id)) expect(starlogCardEn("Now", id, "reversed", mode).reversedGloss).toBe(en[mode] ?? "");
    });
  });

  describe.each(Object.keys(STARLOG_EN))("has the shape of the validator fixture card %s", (id) => {
    const modes = Object.keys(STARLOG_EN[id]!.gloss) as ReversedMode[];
    const cases = [{ orientation: "upright" as const, mode: undefined }, ...modes.map((mode) => ({ orientation: "reversed" as const, mode }))];

    it.each(cases)("$orientation $mode", ({ orientation, mode }) => {
      const { pictureNotes, kbLines, ...mine } = starlogCardEn("What helps", id, orientation, mode);
      const fixture = intlCard("What helps", id, orientation, mode);
      expect(Object.keys(mine).sort()).toEqual(Object.keys(fixture).sort());
      expect(pictureNotes?.length).toBeGreaterThan(0);
      expect(kbLines?.length).toBeGreaterThan(0);
      const { facts, misdescriptions, reversedGloss, ...head } = mine;
      const { facts: _f, misdescriptions: _m, reversedGloss: _r, ...fixtureHead } = fixture;
      expect(head).toEqual(fixtureHead);
      for (const fact of facts) expect(Object.keys(fact).sort()).toEqual(["id", "text"]);
      for (const m of misdescriptions) expect(Object.keys(m).sort()).toEqual(["regex", "wrong"]);
      expect(typeof reversedGloss).toBe("string");
      expect(reversedGloss === "").toBe(orientation === "upright");
    });
  });

  it("carries the deck's own lines on the card (the now oracle's whyStarlog), where Temperance's winged cat stands though its facts never say cat", () => {
    const why = decisionEn as Record<string, Partial<Record<"upright" | "reversed", { whyStarlog?: string }>>>;
    for (const id of IDS) {
      const lines = [why[id]?.upright?.whyStarlog, why[id]?.reversed?.whyStarlog].filter((t): t is string => Boolean(t?.trim()));
      expect(lines.length, id).toBeGreaterThan(0);
      expect(starlogCardEn("Now", id).pictureNotes, id).toEqual(lines);
      expect(starlogCardEn("Now", id, "reversed").pictureNotes, id).toEqual(lines);
    }
    const temperance = starlogCardEn("Now", "major-14-temperance");
    expect(temperance.facts.map((f) => f.text).join(" ")).not.toMatch(/\bcat\b/i);
    expect(temperance.pictureNotes!.join(" ")).toMatch(/\bwinged cat\b/i);
  });

  it("carries the card's other English KB lines a reading may echo, as Korean legitimateText does: keywords, the Starlog glosses, every reversed gloss", () => {
    for (const id of IDS) {
      const text = kbText("en", id);
      const lines = [...text.keywords, ...Object.values(starlogGlossesEn(id)), ...Object.values(text.reversedGloss)].filter((t): t is string => Boolean(t?.trim()));
      expect(starlogCardEn("Now", id).kbLines, id).toEqual(lines);
      expect(starlogCardEn("Now", id, "reversed").kbLines, id).toEqual(lines);
      for (const fact of Object.keys(text.glosses)) if (!(fact in starlogGlossesEn(id))) expect(lines, `${id}#${fact}`).not.toContain(text.glosses[fact]);
    }
  });
});

/** content/kb/i18n/en/<id>.json: the English KB glosses of the 1909 picture and the ones rewritten for the Starlog picture. */
const englishKb = (id: string) =>
  JSON.parse(readFileSync(join(WEB, "../../content/kb/i18n/en", `${id}.json`), "utf8")) as { glosses: Record<string, string>; starlog?: { glosses?: Record<string, string> } };
/** The glosses review H2's person filter dropped from the 1909 English, each a fact the Starlog picture shows. */
const DROPPED_BY_PERSON_FILTER = [
  "major-00-fool#white-dog", "major-01-magician#table-tools", "major-02-high-priestess#pillars-bj", "major-07-chariot#wand-no-reins", "major-09-hermit#lantern-raised",
  "major-09-hermit#staff-left", "wands-02#globe", "wands-10#face-hidden", "cups-04#three-cups", "cups-09#nine-cups-arc", "cups-14#sea-throne", "swords-02#blindfold",
  "swords-08#open-front", "swords-08#legs-free",
];

describe("starlogGlossesEn", () => {
  it("reads, as Korean kbForDeck does, the glosses of the facts the Starlog picture shows, the Starlog rewrite first", () => {
    let total = 0;
    for (const id of IDS) {
      const shown = new Set(starlogCardEn("Now", id).facts.map((f) => f.id));
      const kb = englishKb(id);
      const expected = Object.fromEntries(Object.keys(kb.glosses).filter((f) => shown.has(f)).map((f) => [f, kb.starlog?.glosses?.[f] ?? kb.glosses[f]!]));
      const glosses = starlogGlossesEn(id);
      expect(glosses, id).toEqual(expected);
      for (const f of Object.keys(glosses)) expect(shown.has(f), `${id}#${f}`).toBe(true);
      total += Object.keys(glosses).length;
    }
    expect(total).toBe(158);
  });

  it("brings back the fourteen glosses the 1909 person filter dropped, each rewritten for the animals' picture, and no gloss names a person (EN-06)", () => {
    for (const key of DROPPED_BY_PERSON_FILTER) {
      const [id, fact] = key.split("#") as [string, string];
      const rewritten = englishKb(id).starlog?.glosses?.[fact];
      expect(rewritten, key).toBeTruthy();
      expect(starlogGlossesEn(id)[fact], key).toBe(rewritten);
    }
    // The words tarot.ts's PERSON_EN filter dropped a 1909 gloss for; and, set after the fact it reads, no gloss puts a person in the picture.
    const PERSON_EN = /\b(?:he|she|his|her|hers|him|himself|herself|(?<!hanged )m[ae]n|wom[ae]n)\b/i;
    for (const id of IDS) {
      const card = starlogCardEn("Now", id);
      for (const [fact, text] of Object.entries(starlogGlossesEn(id))) {
        expect(text, `${id}#${fact}`).not.toMatch(PERSON_EN);
        const out: string[] = [];
        cardSectionViolationsIntl("Card", `${card.facts.find((f) => f.id === fact)!.text}. ${text}`, card, out);
        expect(out.filter((v) => v.startsWith("[EN-06]")), `${id}#${fact}`).toEqual([]);
      }
    }
  });
});

// ---- the tarot context an English request builds ----

const drawnFor = (templateId: TemplateId, cardId: (slot: number) => string, orientation: DrawnCard["orientation"] = "upright"): DrawnCard[] =>
  TEMPLATES[templateId].positions.map((position, slot) => ({ cardId: cardId(slot), position, orientation, slot }));
const PICK = ["major-14-temperance", "cups-02", "pentacles-08", "major-16-tower", "swords-10", "wands-10", "pentacles-13", "cups-12", "major-12-hanged-man", "swords-14"];
const topicsOf = (who: Who) => TOPICS_BY_WHO[who];
const WHOS = Object.keys(TOPICS_BY_WHO) as Who[];
const firstWhen = (whens?: readonly When[]): When => whens?.[0] ?? "week";

describe("buildTarotContextEn", () => {
  it("reads every catalog topic as the Korean buildTarotContext does: the catalog question and label, the period, the spread's frame and its words to leave out", () => {
    let topics = 0;
    for (const who of WHOS) {
      for (const topic of topicsOf(who)) {
        for (const templateId of [topic.template, "deep-tarot"] as TemplateId[]) {
          if (topic.template === "daily" && templateId === "deep-tarot") continue;
          const when = firstWhen(topic.whens);
          const drawn = drawnFor(templateId, (slot) => KB_CARDS[slot]!.id);
          const input = { topicId: topic.id, whoId: who, whenId: when, question: "typed", conditions: [], note: "" };
          const ko = buildTarotContext(templateId, drawn, input);
          const en = buildTarotContextEn(templateId, drawn, input);
          const where = `${who}.${topic.id} in ${templateId}`;
          expect(en.templateId, where).toBe(templateId);
          expect(en.topic, where).toBe(topicLabel("en", who, topic));
          expect(en.question, where).toBe(topicQuestion("en", who, topic).replace("{when}", whenLabel("en", when)));
          expect(en.when, where).toBe(ko.when);
          expect(en.relational, where).toBe(ko.relational);
          expect(en.bannedWords.length === 0, where).toBe(ko.bannedWords.length === 0);
          for (const w of en.bannedWords) expect(ROMANCE_WORDS_EN, where).toContain(w);
          topics++;
        }
      }
    }
    expect(topics).toBeGreaterThan(40);
  });

  it("lets go exactly where Korean letsGo does: a relationship spread and the goal chip at the place of a Korean let-go goal, in English", () => {
    const found = new Set<string>();
    for (const who of WHOS) {
      for (const topic of topicsOf(who)) {
        const templateId = topic.template as TemplateId;
        const drawn = drawnFor(templateId, (slot) => KB_CARDS[slot]!.id);
        for (const condition of topic.conditions) {
          const en = conditionText("en", who, topic.id, condition);
          condition.options.forEach((option, i) => {
            const base = { topicId: topic.id, whoId: who, whenId: firstWhen(topic.whens), question: "", note: "" };
            const ko = buildTarotContext(templateId, drawn, { ...base, conditions: [{ label: condition.label, value: option }] });
            const mine = buildTarotContextEn(templateId, drawn, { ...base, conditions: [{ label: en.label, value: en.options[i]! }] });
            expect(mine.letGo, `${who}.${topic.id}.${condition.id} #${i}`).toBe(letsGo(ko));
            if (mine.letGo) found.add(en.options[i]!);
          });
        }
      }
    }
    expect([...found].sort()).toEqual([...LET_GO_GOALS_EN].sort());
  });

  it("draws Starlog cards at the English positions, each reversed card in the mode Korean chooseReversedMode picks", () => {
    for (const templateId of Object.keys(TEMPLATES) as TemplateId[]) {
      const positions = TEMPLATES[templateId].positions;
      for (const label of positions.map((p) => positionLabel("en", p))) expect(POSITION_LENS_EN[label], `${templateId}: ${label}`).toBeDefined();
      for (const id of IDS) {
        for (const orientation of ["upright", "reversed"] as const) {
          const en = buildTarotContextEn(templateId, drawnFor(templateId, () => id, orientation), null);
          const expected = positions.map((p) => starlogCardEn(positionLabel("en", p), id, orientation, orientation === "reversed" ? chooseReversedMode(kbCard(id), p) : undefined));
          expect(en.cards, `${templateId} ${id} ${orientation}`).toEqual(expected);
        }
      }
    }
  });

  it("keeps the reader's question when the period is missing or not allowed for the topic, and cleans every input as the prompts read it", () => {
    const career = { topicId: "career", whoId: "work" as const, question: "Should I <b>ask</b> for the lead role?", conditions: [{ label: "Where you are now", value: " Employed " }, { label: "Empty", value: " " }], note: "My <note> runs\nlong" };
    const drawn = drawnFor("work", (slot) => PICK[slot]!);
    const noWhen = buildTarotContextEn("work", drawn, career);
    expect(noWhen.question).toBe("Should I bask/b for the lead role?");
    expect(noWhen.when).toBeNull();
    expect(noWhen.conditions).toEqual([{ label: "Where you are now", value: "Employed" }]);
    expect(noWhen.note).toBe("My note runs long");
    const daily = TOPICS_BY_WHO.me.find((t) => t.whens?.length === 1)!;
    const wrongWhen = buildTarotContextEn(daily.template as TemplateId, drawnFor(daily.template as TemplateId, (slot) => PICK[slot]!), { topicId: daily.id, whoId: "me", whenId: "year", question: "My own words" });
    expect(wrongWhen.question).toBe("My own words");
  });

  it("drops a word to leave out once the reader used it, and reads an unknown topic as Korean does (no topic, the spread's own frame)", () => {
    const drawn = drawnFor("work", (slot) => PICK[slot]!);
    const withEx = buildTarotContextEn("work", drawn, { topicId: "career", whoId: "work", whenId: "month", question: "", conditions: [], note: "My ex works on my team" });
    expect(withEx.bannedWords).not.toContain("ex");
    expect(withEx.bannedWords).toEqual(ROMANCE_WORDS_EN.filter((w) => w !== "ex"));
    const unknown = buildTarotContextEn("work", drawn, { topicId: "no-such-topic", question: "What now?", conditions: [], note: "" });
    const ko = buildTarotContext("work", drawn, { topicId: "no-such-topic", question: "What now?", conditions: [], note: "" });
    expect(unknown.topic).toBe("");
    expect(unknown.question).toBe("What now?");
    expect(unknown.relational).toBe(ko.relational);
    expect(unknown.bannedWords.length === 0).toBe(ko.bannedWords.length === 0);
    expect(buildTarotContextEn("work", drawn, null)).toMatchObject({ topic: "", question: "", conditions: [], note: "", when: null, letGo: false });
  });

  it("names every catalog topic and question in English, so no Korean reaches the English prompt through a missing translation", () => {
    const HANGUL_RANGE = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
    for (const who of WHOS) {
      for (const topic of topicsOf(who)) {
        expect(topicLabel("en", who, topic), `${who}.${topic.id}`).not.toMatch(HANGUL_RANGE);
        expect(topicQuestion("en", who, topic), `${who}.${topic.id}`).not.toMatch(HANGUL_RANGE);
      }
    }
  });
});
