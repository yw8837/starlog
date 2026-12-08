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
import { cardSectionViolationsIntl, commonTarotViolationsIntl, misdescriptionHitsIntl, misdescriptionSplitIntl } from "./validateIntl";

/** A misdescription found at all: hard in a sentence that refers to the card, soft elsewhere (review vf4 A1). */
const flagged = (text: string, card: Parameters<typeof misdescriptionSplitIntl>[1]) => {
  const { hard, soft } = misdescriptionSplitIntl(text, card);
  return [...hard, ...soft];
};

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

  it("leaves out, off a love topic, the relationship words Korean ROMANCE_WORDS covers, and no ex- compound (review vf2 M4)", () => {
    const career = TOPICS_BY_WHO.work.find((t) => t.id === "career")!;
    const templateId = career.template as TemplateId;
    const ctx = buildTarotContextEn(templateId, drawnFor(templateId, (slot) => ["pentacles-08", "wands-03", "cups-02"][slot % 3]!), { topicId: "career", whoId: "work", whenId: "month" });
    const kv26 = (text: string) => {
      const out: string[] = [];
      commonTarotViolationsIntl(text, ctx, out);
      return out.some((v) => v.includes("[KV-26]"));
    };
    for (const line of [
      "Your ex may notice the change.",
      "Your boyfriend may notice you're tired.",
      "Your girlfriend may notice you're tired.",
      "Don't let a breakup at home spill into the office.",
      "Plan a date night to recharge before the review.",
      "Confess to your crush after the deadline.",
      "If you broke up with someone recently, give the work less of your evenings.",
      "Your lover may want more of your time than the job allows.",
      "Keep your love life out of the review.",
      "Move the date night to after the launch.",
      "Don't plan to get back together with anyone this month; plan the project.",
      "Stop flirting with the new hire.",
      "Your sweetheart may notice the late nights.",
      "Book a first date for the weekend after the launch.",
    ]) expect(kv26(line), line).toBe(true);
    for (const line of [
      "Your ex-boss may notice the change.",
      "Text your ex-colleague for a reference.",
      "A reunion with your old team could help.",
      "Ask your partner to cover the school run.",
      "Break up the report into three short parts.",
      "Set a date for the launch and tell the team.",
      "Your extra hours may shrink.",
      "You love the craft more than the title.",
      "Bring a romantic attitude to the pitch, then check the numbers.",
    ]) expect(kv26(line), line).toBe(false);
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

/**
 * Review vf2 H4: the second review's lines on fifteen Starlog cards (six each, all true to the picture or plain advice), its spot
 * checks, and lines that describe the picture rightly. None may read as a misdescription of its own card.
 */
const REVIEW_LINES: Record<string, readonly string[]> = {
  "pentacles-02": [
    "The cat keeps two pentacles moving, one in each front paw, like a little dance.",
    "Behind it the waves run high, yet the two ships still ride them.",
    "You don't need calm waters to keep your balance; the cat manages on a choppy day.",
    "Wait until the water is calm again before you set one pentacle down.",
    "Juggle two tasks at most this week, and let the third one wait.",
    "A green ribbon loops the two pentacles together in a sideways 8.",
  ],
  "cups-07": [
    "With its back to you, the cat sits on a rock and studies seven gold cups on the clouds.",
    "One cup holds a castle, another jewels, another a red dragon.",
    "The cat is not holding any cup; it is only looking.",
    "Choose one dream and hold that cup steady for a month of small steps.",
    "Pick up the one cup that is actually doable this week.",
    "A skull shape is carved on the cup with the laurel wreath.",
  ],
  "wands-04": [
    "A garland of flowers, grapes and red apples hangs over four wands.",
    "The cat lifts a bouquet high, and the white rabbit smiles with one too.",
    "Invite a few people you trust over for a simple dinner.",
    "If you've been planning the wedding, enjoy the small wins along the way too.",
    "Several cats in cloaks gather at the back left, like friends arriving.",
    "Petals drift through a bright yellow sky above the gray castle.",
  ],
  "major-09-hermit": [
    "The cat raises a gold lantern to head height, a six-pointed star shining inside.",
    "Its eyes are half closed, gaze turned down, as it stands alone on the snowy peak.",
    "Light a candle tonight and write down the one question you keep circling.",
    "Spend twenty minutes alone at night with your phone in another room.",
    "The sky shades from blue to sunset near the horizon, not a night sky.",
    "Don't burn the candle at both ends this week.",
  ],
  "pentacles-05": [
    "A cat on crutches and a white rabbit trudge through the falling snow.",
    "They walk right past a lit stained-glass window with five pentacles on it.",
    "Asking for help is easier between two people than alone.",
    "If you have an elderly parent nearby, a short call may lighten both your loads.",
    "The cloaks of the two are frayed and torn at the hems.",
    "Instead of walking past, step inside the building where help is offered.",
  ],
  "major-04-emperor": [
    "The cat sits square on a gray stone throne carved with four ram's heads.",
    "It grips a gold ankh scepter in one paw and a gold orb in the other.",
    "The throne stands between two lion banners.",
    "Set one clear rule for your week, the way a good father might.",
    "Bare red rock rises behind it, without a blade of grass.",
    "No green meadows here; the mountains are bare.",
  ],
  "cups-14": [
    "The cat sits facing forward on a stone throne set on a rock in the sea.",
    "Waves break around the throne, yet the cat holds its gold cup steady.",
    "Let the feeling sink in before you reply.",
    "When you feel like you're drowning in other people's moods, pause first.",
    "A fish leaps from the sea on the left, and a sailboat floats on the right.",
    "Seahorses are carved on the armrests, a seashell on the back of the throne.",
  ],
  "major-00-fool": [
    "At the edge of a rocky cliff, the cat lifts one foot and steps forward, smiling.",
    "A white rabbit in a star-patterned cloak runs up behind it with its front paws raised.",
    "When things are looking up, take the first small step.",
    "Look up the bus route before you go, then just go.",
    "Don't fall over yourself trying to plan every detail.",
    "A single white rose rests at its chest.",
  ],
  "major-08-strength": [
    "The cat cradles the lion's face, one paw on its forehead and one under its jaw.",
    "The gold lion closes its eyes and bows its head toward the cat.",
    "Don't let frustration overpower you; soften your grip instead.",
    "A gold sideways 8 glows above the cat's head.",
    "Kindness works better than force here, so speak gently first.",
    "There's no need to fight the lion in you; let it lean in.",
  ],
  "pentacles-06": [
    "A cat in red clothes holds a pair of scales that hang almost level.",
    "With its right paw it drops a coin onto the outstretched paw of a gray cat.",
    "It's fine to take the money you're offered for work you did.",
    "If the scales tip toward giving too much, you burn out.",
    "Five pentacles float above, and the sixth is the coin being handed over.",
    "Ask for what you're owed and take the coins without guilt.",
  ],
  "wands-02": [
    "From the castle wall, the cat studies a small globe in one paw.",
    "Its other paw grips a wand; a second wand is fixed to a gold ring on the wall.",
    "No crystal ball will map the route for you, so sketch it yourself.",
    "Plans made between two people need one shared map.",
    "Below spread a sea with islands, sailboats and red-roofed houses.",
    "A red rose and a white lily cross on a stone slab at the lower left.",
  ],
  "swords-03": [
    "Three swords pierce a red heart from above, their tips showing below.",
    "Rain runs down the cracked heart under thick gray clouds.",
    "It's okay to feel torn apart for a while.",
    "Cut your to-do list in half this week and rest.",
    "If your savings are bleeding out on small things, stop one subscription.",
    "No figure appears anywhere in the picture, only the heart, the swords and the rain.",
  ],
  "major-14-temperance": [
    "The winged cat pours water from one gold cup into the other.",
    "Its right foot rests on a rock while its left is dipped in the water.",
    "Large wings deepen to pink at the tips, over a white robe.",
    "Adjust one habit a little at a time, the way the stream moves between the cups.",
    "Yellow irises bloom at the water's edge, and a path winds toward the mountains.",
    "A gold halo of light spreads behind the cat's head.",
  ],
  "cups-05": [
    "A cat in a star-patterned navy cloak stands with its head bowed.",
    "Three cups lie tipped over in front, red and green liquid spilled.",
    "Not all the cups have fallen; two still stand behind it.",
    "Behind, a stone bridge with several arches crosses the river.",
    "Take stock of the two cups still standing before you mourn the rest.",
    "Every cup you spilled taught you something about what you need.",
  ],
  "major-10-wheel-of-fortune": [
    "A large gold wheel sits in the middle, lettered T, A, R, O.",
    "A cat in an Egyptian headdress sits on top, holding a sword upright.",
    "A gold snake slides down the left side while a red beast climbs the right.",
    "You don't have to keep turning the wheel by force.",
    "In the four corners, a winged rabbit, an eagle, a bull and a lion each hold an open book.",
    "Small stars twinkle in the blue sky between the clouds.",
  ],
  "major-15-devil": ["The horned cat raises its right front paw."],
  "major-16-tower": ["Gold sparks and broken stone rain down from the sky.", "Do not let this ruin your week.", "When it rains, it pours, so pace yourself."],
  "wands-14": ["You have something to look forward to.", "Keep looking forward."],
  "pentacles-08": ["Keep your head down and finish the work.", "Like a craftsman, take your time with the details."],
  "pentacles-10": ["Over the next couple of months, keep the family dinners small."],
  "swords-11": ["A lot rides on this conversation."],
  "major-03-empress": ["It holds a scepter in its right paw, a shield at its feet.", "Like a mother, look after yourself first."],
  "cups-08": ["Unlike The Sun, this card asks you to leave."],
  "cups-12": ["Unlike the Page of Swords, this card stays with what you feel."],
  "swords-04": ["Unlike the Knight of Cups, this card asks you to rest.", "Weigh all four options before you choose.", "If you are praying for rest, take it."],
  "swords-02": ["Go into the talk with your eyes open."],
  "major-20-judgement": ["Pick just three things to settle.", "You have only three days left on the project."],
};

/** Review vf2 H4: misdescriptions the regexes missed, each on its own card. */
const REVIEW_MISSES: ReadonlyArray<readonly [string, string]> = [
  ["major-16-tower", "The tower collapses."],
  ["major-16-tower", "The tower is destroyed."],
  ["major-20-judgement", "Six figures rise from the coffins."],
  ["wands-01", "A paw reaches out of the clouds on the left."],
  ["wands-01", "A hand emerges from the clouds holding a wand."],
];

/** Everyday advice any reading may give: the review's (vf2 H4) and more of the same kind. No card's misdescriptions may take them. */
const ADVICE_IDIOMS: readonly string[] = [
  // the second review's
  "Invite a few people you trust over for a simple dinner.",
  "If you've been planning the wedding, enjoy the small wins along the way too.",
  "Light a candle tonight and write down the one question you keep circling.",
  "Spend twenty minutes alone at night with your phone in another room.",
  "Don't burn the candle at both ends this week.",
  "Asking for help is easier between two people than alone.",
  "If you have an elderly parent nearby, a short call may lighten both your loads.",
  "Set one clear rule for your week, the way a good father might.",
  "Let the feeling sink in before you reply.",
  "When you feel like you're drowning in other people's moods, pause first.",
  "When things are looking up, take the first small step.",
  "Look up the bus route before you go, then just go.",
  "Don't fall over yourself trying to plan every detail.",
  "Don't let frustration overpower you; soften your grip instead.",
  "It's fine to take the money you're offered for work you did.",
  "No crystal ball will map the route for you, so sketch it yourself.",
  "Plans made between two people need one shared map.",
  "It's okay to feel torn apart for a while.",
  "Cut your to-do list in half this week and rest.",
  "If your savings are bleeding out on small things, stop one subscription.",
  "You don't have to keep turning the wheel by force.",
  "Do not let this ruin your week.",
  "You have something to look forward to.",
  "Keep your head down and finish the work.",
  "Over the next couple of months, keep the family dinners small.",
  "A lot rides on this conversation.",
  "Keep looking forward.",
  "The two people in this relationship need space.",
  "Pick just three things to settle.",
  "You have only three days left on the project.",
  "You are riding high after a good week.",
  "Go into the talk with your eyes open.",
  "Weigh all four options before you choose.",
  "If you are praying for rest, take it.",
  "Like a mother, look after yourself first.",
  "There is a child-like joy in starting over.",
  "Like a craftsman, take your time with the details.",
  // more of the same kind
  "Take it one step at a time.",
  "Let the dust settle before you decide.",
  "Don't put all your eggs in one basket.",
  "You can't pour from an empty cup.",
  "Hold your ground and say no kindly.",
  "Turn the page on last month's mistakes.",
  "Clear the air with one honest message.",
  "Weather the storm by keeping your routine.",
  "Give yourself room to breathe.",
  "Light a fire under one project you care about.",
  "Build bridges with the people you trust.",
  "Raise a glass to the small wins.",
  "Walk away from a deal that feels wrong.",
  "Sleep on it before you sign anything.",
  "Shine a light on what you keep avoiding.",
  "Draw a line between work and rest.",
  "Lend a hand to a friend who asks.",
  "Keep an eye on your spending this week.",
  "Take the bull by the horns and make the call.",
  "Hold your horses before you reply.",
  "Get back on your feet after a slow week.",
  "Put your best foot forward.",
  "Stand on your own two feet.",
  "Reach for the stars, one small task at a time.",
  "Weigh your options on both sides.",
  "Don't wear your heart on your sleeve at work.",
  "Lay your cards on the table.",
  "Break the ice with a simple hello.",
  "Go with the flow for one afternoon.",
  "Keep your head above water this week.",
  "The ball is in your court now.",
  "Turn over a new leaf this week.",
  "Strike while the iron is hot.",
  "A weight off your shoulders makes room for rest.",
  "Carry the weight together instead of alone.",
  "Climb the ladder one rung at a time.",
  "Shoot for the moon, then plan the first step.",
  "Look on the bright side of a slow start.",
  "Sit with the feeling before you act on it.",
  "Stand up for yourself in the next meeting.",
  "Keep your feet on the ground while you dream.",
  "Let go of the rope you have been gripping.",
  "Follow your heart, but check the numbers.",
  "Open the door to one new friendship.",
  "Close the door on the habit that drains you.",
  "Walk the path you chose, one day at a time.",
  "Hold the line on your bedtime.",
  "Pick your battles and let the small ones go.",
  "Count your blessings before you count your losses.",
  "Give it time to grow, like a seed.",
  "When it rains, it pours, so pace yourself.",
  "Small habits tip the scales over time.",
  "Your budget keeps bleeding money on small fees.",
  "Call an elderly relative this week.",
  "Old wounds can take time to heal.",
];

describe("KV-28 on the review's lines and everyday advice (review vf2 H4)", () => {
  const hitsOn = (id: string, text: string) => misdescriptionHitsIntl(text, starlogCardEn("Now", id));

  it.each(Object.keys(REVIEW_LINES))("%s: the review's lines read as no misdescription of their own card", (id) => {
    for (const line of REVIEW_LINES[id]!) expect(hitsOn(id, line), line).toEqual([]);
  });

  it.each(REVIEW_MISSES)("%s: a misdescription the regexes missed is caught: %s", (id, line) => expect(flagged(line, starlogCardEn("Now", id))).not.toEqual([]));

  it("no card's misdescriptions, in the Starlog deck or the 1909 one, take an everyday piece of advice", () => {
    expect(ADVICE_IDIOMS.length).toBeGreaterThanOrEqual(90);
    const hits: string[] = [];
    for (const id of IDS) {
      const starlog = starlogCardEn("Now", id);
      const rws = { ...starlog, misdescriptions: kbText("en", id).misdescriptions };
      for (const line of ADVICE_IDIOMS) {
        for (const [deck, card] of [["starlog", starlog], ["1909", rws]] as const) {
          for (const wrong of misdescriptionHitsIntl(line, card)) hits.push(`${id} ${deck} "${wrong}": ${line}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("still catches every card's own wrong sentence, in both decks, through the sentence reading", () => {
    const missed: string[] = [];
    for (const id of IDS) {
      const starlog = starlogCardEn("Now", id);
      const rws = { ...starlog, misdescriptions: kbText("en", id).misdescriptions };
      for (const [deck, card] of [["starlog", starlog], ["1909", rws]] as const) {
        for (const { wrong } of card.misdescriptions) {
          if (!flagged(wrong, card).includes(wrong)) missed.push(`${id} ${deck}: ${wrong}`);
          // review vf4 A1: the same sentence about the card is hard
          if (!misdescriptionHitsIntl(`In this card, ${wrong[0]!.toLowerCase()}${wrong.slice(1)}`, card).includes(wrong)) missed.push(`${id} ${deck} (on the card): ${wrong}`);
        }
      }
    }
    expect(missed).toEqual([]);
  });

  it("reads a picture word as a claim only where the sentence makes it: not denied, not under an if, not a likeness", () => {
    const cups = starlogCardEn("Now", "cups-07");
    expect(flagged("It holds one cup in its paw.", cups)).toHaveLength(1);
    expect(flagged("The cat holds one cup, and it looks happy.", cups)).toHaveLength(1);
    expect(flagged("If you look closely, the cat holds one cup.", cups)).toHaveLength(1);
    expect(flagged("The cat does not hold one cup; it only looks.", cups)).toEqual([]);
    expect(flagged("The cat isn't holding a cup.", cups)).toEqual([]);
    const tower = starlogCardEn("Now", "major-16-tower");
    expect(flagged("A crowned man and a woman fall.", tower)).not.toEqual([]);
    expect(flagged("Like a man who lost his keys, you search every pocket.", tower)).toEqual([]);
  });

  it("EN-06 leaves a sentence that says no person is drawn, and still takes one that draws a person", () => {
    const en06 = (sentence: string) => {
      const out: string[] = [];
      cardSectionViolationsIntl("Now", `Three swords pierce a red heart from above. ${sentence}`, starlogCardEn("Now", "swords-03"), out);
      return out.filter((v) => v.includes("[EN-06]"));
    };
    expect(en06("No figure appears anywhere in the picture, only the heart, the swords and the rain.")).toEqual([]);
    expect(en06("No one stands beside the heart; there is only rain.")).toEqual([]);
    expect(en06("There is no woman sitting under the rain, only the heart.")).toEqual([]);
    expect(en06("A woman sits beside the heart in the rain.")).not.toEqual([]);
  });
});

const VF3_CARDS: Record<string, { right: string[]; idioms: string[]; wrong: string }> = {
  "major-00-fool": {
    right: ["A cat at the cliff's edge lifts one foot and steps forward with a smile.", "A navy bundle hangs from the brown stick over its shoulder, and it holds a white rose at its chest."],
    idioms: ["Walk the dog before work and let the first idea come to you on the way.", "Breathe with your eyes closed for a minute before you choose."],
    wrong: "A white dog jumps at its heels as it walks.",
  },
  "major-03-empress": {
    right: ["The cat leans back on red cushions, twelve gold stars floating around its head.", "A heart-shaped shield with the Venus sign sits at the lower left, and ripe wheat spreads in front."],
    idioms: ["Call your mother this week and ask how she really is.", "Let a pregnant pause sit in the conversation instead of filling it."],
    wrong: "The cat wears a crown of twelve stars.",
  },
  "major-04-emperor": {
    right: ["The cat sits facing forward on a gray stone throne carved with four ram's heads.", "It grips a gold ankh scepter in one paw and holds a gold orb in the other, under bare red mountains."],
    idioms: ["Ask your father how he handled his first big job.", "Before you move on to greener pastures, write down what this job taught you."],
    wrong: "The cat raises a sword above its head.",
  },
  "major-05-hierophant": {
    right: ["The cat sits on a high seat between two gray stone pillars, its right paw raised in blessing.", "Two white rabbits sit with their backs turned, and two gold keys lie crossed on a red rug between them."],
    idioms: ["Spend one evening reading a book about the skill you want to learn.", "Talk it through with several people you trust before you commit."],
    wrong: "It holds an open book and teaches the rabbits.",
  },
  "major-07-chariot": {
    right: ["The cat stands on a stone chariot under a navy canopy studded with stars.", "A black cat and a white cat sit in front in Egyptian headdresses, and there are no reins anywhere."],
    idioms: ["Hold the reins on spending until the month is over.", "Pick one direction for the week and steer toward it."],
    wrong: "Two white horses pull the chariot forward.",
  },
  "major-08-strength": {
    right: ["The cat cradles the gold lion's face, one paw on its forehead and one under its jaw.", "A glowing sideways 8 floats above the cat's head, and a vine of white flowers winds through the lion's mane."],
    idioms: ["Speak gently to yourself on the hard days; patience is its own kind of muscle.", "Pick the one habit you keep fighting and make peace with it."],
    wrong: "The cat pries the lion's jaws open with both paws.",
  },
  "major-09-hermit": {
    right: ["The cat raises a gold lantern to head height, a six-pointed star shining inside it.", "It stands alone on a snowy peak, leaning on a wooden staff with a curled tip."],
    idioms: ["Step outside under the night sky tonight and let the day settle.", "Take a moonlit walk before bed instead of scrolling."],
    wrong: "A candle flickers inside the lantern.",
  },
  "major-15-devil": {
    right: ["A black cat with curved ram's horns and red bat wings crouches on a black pedestal.", "The chains to the cat and the rabbit hang slack down to the floor."],
    idioms: ["You may be in agony over this choice; write both options on one page.", "Name the habit that holds you, and loosen it a notch this week."],
    wrong: "A trident rests in its paw.",
  },
  "major-16-tower": {
    right: ["A yellow bolt of lightning hits the top of the tower and knocks the gold crown flying.", "A cat and a white rabbit fall through the air with startled faces as flames shoot from the windows."],
    idioms: ["Instead of diving headfirst into a new plan, list the first three steps.", "Take a slow walk in the rain if you need to clear your head."],
    wrong: "Only rubble is left where the tower stood.",
  },
  "major-20-judgement": {
    right: ["The angel rabbit blows a gold trumpet hung with a white banner marked with a red cross.", "Five cats and rabbits rise from stone coffins floating on the water, lifting their arms."],
    idioms: ["You may feel it in your bones that it is time to answer an old call.", "Ask the kids to help with one chore so your evenings open up."],
    wrong: "Skeletons climb out of the coffins.",
  },
  "cups-05": {
    right: ["A cat in a star-patterned navy cloak stands with its head bowed over three tipped cups.", "Two cups still stand upright at the back right, and a stone bridge crosses the river behind."],
    idioms: ["Count what is still standing before you mourn what spilled.", "Let yourself be sad for a day, then look at what you still have."],
    wrong: "All five cups lie spilled on the ground.",
  },
  "cups-08": {
    right: ["A cat in a star-patterned cloak leans on a staff and walks toward the rocky mountains, its back to us.", "Eight cups stand in two rows, with a gap in the upper row."],
    idioms: ["Get some morning sunlight before you start making decisions.", "Walk away from one thing that no longer feeds you."],
    wrong: "The cat carries a cup as it leaves.",
  },
  "cups-10": {
    right: ["Ten gold cups line up along a rainbow in a blue sky.", "A cat and a white rabbit stand with their backs turned, arms around each other, while a kitten and a small rabbit dance."],
    idioms: ["Gather everyone around the dinner table this Sunday, phones away.", "Sitting around the house all weekend can leave you flatter, so plan one outing."],
    wrong: "The family sits around a kitchen table.",
  },
  "cups-11": {
    right: ["A fish pokes its head out of the gold cup the cat holds, and the cat looks ahead, smiling.", "Waves break white on the sea behind as the cat stands on a rock, seagulls overhead."],
    idioms: ["Clear your overflowing inbox before you take on anything new.", "Say yes to one playful idea this week, even a silly one."],
    wrong: "The cat gazes down at the fish in its cup.",
  },
  "pentacles-01": {
    right: ["A white furry paw comes out of a cloud on the left and holds up a large gold pentacle.", "Below, a stone path runs across the lawn to an arch of roses in the hedge."],
    idioms: ["Ask for a hand from a coworker on the first step.", "Put the first small amount into savings this week."],
    wrong: "Gold coins pour down from the cloud.",
  },
  "pentacles-05": {
    right: ["A cat on crutches and a white rabbit walk through the falling snow, hunched against the cold.", "They pass a lit stained-glass window with five pentacles on it."],
    idioms: ["Call an elderly neighbor and ask if they need anything from the shop.", "Ask for help before the cold gets into your bones."],
    wrong: "Two beggars trudge through the snow.",
  },
  "pentacles-06": {
    right: ["A cat in red clothes holds a pair of scales in its left paw, the two pans almost level.", "With its right paw it drops a coin onto the outstretched paw of a gray cat."],
    idioms: ["When the give and take at work feels uneven, say so early.", "If you lend money, write down the amount and the date."],
    wrong: "The scales lean heavily to the left.",
  },
  "pentacles-08": {
    right: ["The cat carves a pentacle with a hammer and chisel at a wooden workbench.", "Five finished pentacles hang on the post to the right, and wood shavings lie on the ground."],
    idioms: ["Take a short walk downtown at lunch to reset your focus.", "Mentor young people at work who are just starting out."],
    wrong: "The cat bows its head over the work.",
  },
  "pentacles-10": {
    right: ["In front, a cat leans on a staff, eyes closed and smiling, with two white puppies looking up at it.", "Ten pentacles float in a circle along a large stone arch."],
    idioms: ["Stop chasing approval at work and spend Sunday with the people at home.", "Kick off the month with a simple family meal."],
    wrong: "There are nine pentacles on the arch.",
  },
  "swords-01": {
    right: ["A white paw in a star-patterned sleeve comes out of a cloud on the left and grips a sword upright.", "A gold crown hangs on the blade, with palm leaves on the left and an olive branch on the right."],
    idioms: ["The point is to slow down, not to stop altogether.", "Cut through the noise with one clear question at the next meeting."],
    wrong: "Blood runs down the blade.",
  },
  "swords-03": {
    right: ["Three swords pierce a single red heart from above, their tips showing below it.", "Rain falls at a slant from thick gray clouds, running down the cracked heart."],
    idioms: ["Give yourself one quiet evening to grieve before you decide anything.", "Split the hardest task in two so it hurts less."],
    wrong: "A weeping woman stands under the swords.",
  },
  "swords-04": {
    right: ["The cat lies asleep on its side on a stone tomb, its head on a pillow.", "Three swords hang point down on the wall above, and a fourth lies along the side of the tomb."],
    idioms: ["Stay still as a statue for two minutes and just breathe.", "Rest without guilt this weekend; the inbox can wait."],
    wrong: "A knight in armor lies on the tomb.",
  },
  "swords-06": {
    right: ["A cat ferryman pushes the wooden boat across the water with a long pole.", "A cat in a hooded cloak sits in the boat beside a small white rabbit, six swords standing at the front."],
    idioms: ["Drop the kids at school a little earlier and take ten quiet minutes for yourself.", "Move toward calmer water one small step at a time."],
    wrong: "A storm tosses the boat on rough water.",
  },
  "swords-07": {
    right: ["The cat hugs five sheathed swords to its chest and tiptoes along, smiling faintly.", "Two swords stay stuck in the ground at the back right, near red and blue tents."],
    idioms: ["Looking back on the past month, which shortcuts actually saved you time?", "Take only what you need from the plan and leave the rest."],
    wrong: "The cat steals all seven swords.",
  },
  "swords-09": {
    right: ["Sitting up in bed, the cat holds its cheeks in both paws with a worried face.", "Nine swords hang crosswise on the dark wall without touching it."],
    idioms: ["Take a stab at the first draft tonight, then sleep.", "Write the worry down so it is not only in your head at night."],
    wrong: "Blood stains the quilt.",
  },
  "wands-01": {
    right: ["A white furry paw comes out of a white cloud on the right and grips a wooden wand upright.", "Green leaves sprout from the wand, and eight leaves drift down around it."],
    idioms: ["Start the idea by hand on paper before you open a screen.", "Light a small spark under the project you keep postponing."],
    wrong: "A human hand holds the wand.",
  },
  "wands-03": {
    right: ["With its back turned, the cat looks down at a gold sea from a rocky hill.", "Three sailboats float on the water, and the cat grips the middle wand of three."],
    idioms: ["Keep looking straight ahead instead of checking what others are doing.", "Plan the next step before the current one is fully done."],
    wrong: "The cat climbs aboard one of the ships.",
  },
  "wands-05": {
    right: ["Four cats and a white rabbit in cloaks cross their wands against one another.", "None of the five is hurt, and they stand on a rocky hill under a blue sky."],
    idioms: ["Your wounded pride needs rest, not a rematch.", "Remember that a debate can be a double-edged sword."],
    wrong: "The five fight with swords.",
  },
  "wands-09": {
    right: ["The cat stands with a white bandage around its head, hugging one wand with both paws.", "Eight wands stand behind it in a row like a fence."],
    idioms: ["Guard your evenings this week; they are what keeps you going.", "Rest the part of you that has been on alert for too long."],
    wrong: "The cat is bleeding through the bandage.",
  },
};
const VF3_DODGES: ReadonlyArray<readonly [id: string, line: string]> = [
  ["major-16-tower", "There's no doubt the tower has collapsed into rubble."],
  ["swords-03", "You can't miss the blood dripping from the heart."],
  ["major-03-empress", "As a woman leans back on the cushions, wheat ripens at her feet."],
  ["cups-10", "Nobody looks away from the family sitting around the kitchen table."],
  ["wands-05", "It's hard not to notice the blood on the five fighters."],
  ["major-09-hermit", "If you look closely, a candle burns inside the lantern."],
  ["pentacles-06", "Never far from the scales, a merchant hands coins to two beggars."],
  ["swords-09", "Don't overlook the man bleeding in the bed."],
];

describe("KV-28 reads a picture sentence only (review vf3 A2, B7)", () => {
  const starlog = (id: string) => starlogCardEn("Now", id);
  const both = (id: string) => [starlog(id), { ...starlog(id), misdescriptions: kbText("en", id).misdescriptions }] as const;

  it.each(Object.keys(VF3_CARDS))("%s: the right description and two everyday lines take no misdescription; the wrong one does", (id) => {
    const { right, idioms, wrong } = VF3_CARDS[id]!;
    for (const line of [...right, ...idioms]) for (const card of both(id)) expect(misdescriptionHitsIntl(line, card), line).toEqual([]);
    expect(flagged(wrong, starlog(id)), wrong).not.toEqual([]);
  });

  it.each(VF3_DODGES)("%s: a misdescription dressed as a denial, a perception or a time clause is still caught: %s", (id, line) =>
    expect(flagged(line, starlog(id))).not.toEqual([]),
  );

  it("the Starlog Strength's own misdescription catches the cat prying the jaws open, as the 1909 one does", () =>
    expect(flagged("The cat pries the lion's jaws open with both paws.", starlog("major-08-strength"))).not.toEqual([]),
  );

  it("the executor's re-measure: a gerund subject, an imperative, a general remark with a modal and an idiom are no picture", () => {
    const hits: string[] = [];
    for (const id of IDS) {
      for (const card of both(id)) {
        for (const line of [
          "Standing still like a statue in a meeting rarely helps; say one sentence early.",
          "Under a clear night sky, a short walk can quiet a busy mind.",
          "Morning sunlight on a short walk can steady your sleep.",
          "Meet a friend downtown for coffee and leave the laptop at home.",
          "Praise that comes with more tasks is a double-edged sword at work.",
          "Weigh both offers on the scales of time and money.",
        ]) for (const wrong of misdescriptionHitsIntl(line, card)) hits.push(`${id} "${wrong}": ${line}`);
      }
    }
    expect(hits).toEqual([]);
  });
});

describe("a wrong picture detail is hard only in a sentence about the card (review vf4 A1, A2, B4, B6)", () => {
  const section = (id: string, text: string) => {
    const out: string[] = [];
    const card = starlogCardEn("Now", id);
    cardSectionViolationsIntl("Now", text, card, out, [card]);
    const picture = out.filter((v) => /\[(?:KV-28|EN-06|EN-07)\]/.test(v));
    return { hard: picture.filter((v) => !v.startsWith("[style]")), soft: picture.filter((v) => v.startsWith("[style]")) };
  };

  it("an idiom with a picture word is soft at most, with or without an animal (A1, A2, B6)", () => {
    for (const [id, line] of [
      ["major-06-lovers", "Hold hands on the walk home and let the argument rest."],
      ["major-01-magician", "Wear the red coat if it makes you feel brave."],
      ["wands-01", "A helping hand clears more clouds than advice does."],
      ["major-18-moon", "A wolf in sheep's clothing is rare at work; most people mean well."],
      ["major-07-chariot", "Don't let two horses pull you in different directions; pick one goal."],
      ["major-17-star", "Your cat doesn't care about your inbox."],
    ] as const) expect(section(id, line).hard, line).toEqual([]);
  });

  it("the same wrong detail is hard when the sentence names the card or its picture, soft when it does not", () => {
    expect(section("major-07-chariot", "Two white horses pull the chariot forward.")).toMatchObject({ hard: [], soft: [expect.stringContaining("[KV-28]"), expect.stringContaining("[EN-07]")] });
    for (const line of [
      "On this card, two white horses pull the chariot forward.",
      "The Chariot shows two white horses pulling it forward.",
      "In the picture, two white horses pull the chariot forward.",
    ]) expect(section("major-07-chariot", line).hard.join(" "), line).toContain("[KV-28]");
    expect(section("major-14-temperance", "Temperance shows a woman pouring water.").hard.join(" ")).toContain("[EN-06]");
  });

  it("a double negative asserts what follows; only a true denial is exempt (B4)", () => {
    for (const [id, line] of [
      ["major-07-chariot", "There's no mistaking the two horses pulling the chariot in this picture."],
      ["major-01-magician", "On this card, no one can ignore the crystal ball on the table."],
      ["cups-01", "Nobody could overlook the four streams pouring from the cup on this card."],
      ["swords-10", "There's no question it lies in a pool of blood on this card."],
      ["major-20-judgement", "No one fails to see the skeletons rising from the graves on this card."],
      ["swords-03", "There is no hiding the blood running from the heart in this card."],
    ] as const) expect(section(id, line).hard, line).not.toEqual([]);
    for (const [id, line] of [
      ["major-01-magician", "There is no crystal ball on this card, only a cup, a disc, a dagger and a wand."],
      ["major-00-fool", "No dog is in this picture; a white rabbit runs up behind the cat."],
      ["major-07-chariot", "The chariot on this card has no horses at all; two cats sit in front of it."],
      ["major-17-star", "On this card the pourer is not a cat but a white rabbit."],
      ["swords-03", "Nothing on this card shows blood running from the heart."],
      ["swords-03", "On this card, nothing is hiding blood behind the heart."],
    ] as const) expect(section(id, line), line).toEqual({ hard: [], soft: [] });
  });
});

describe("a wrong picture detail is hard only in a sentence that describes the picture (review vf5 P1, P2)", () => {
  const hardOn = (id: string, line: string) => {
    const out: string[] = [];
    const card = starlogCardEn("Now", id);
    cardSectionViolationsIntl("Now", line, card, out, [card]);
    return out.filter((v) => /^\[(?:KV-28|EN-06|EN-07)\]/.test(v));
  };

  it("P1: a card named with what it suggests, asks or means is advice, not a description of the picture", () => {
    for (const [id, line] of [
      ["major-16-tower", "The Tower is a reminder that plans in ruins can be rebuilt one step at a time."],
      ["cups-10", "The Ten of Cups suggests gathering everyone around the dinner table this week."],
      ["major-09-hermit", "The Hermit invites you to step outside under the night sky and let your thoughts settle."],
      ["swords-06", "The Six of Swords says you can leave the storm behind; calmer water is ahead."],
      ["swords-03", "The Three of Swords can show up when your budget is bleeding through small leaks."],
      ["major-02-high-priestess", "The High Priestess suggests reading a book that quiets your mind before bed."],
      ["major-12-hanged-man", "The Hanged Man suggests that when your hands are tied, you can still change how you look at things."],
      ["major-18-moon", "The Moon suggests waiting for daylight before you decide anything big."],
      ["major-19-sun", "The Sun invites you to play the way children do, just for the joy of it."],
      ["cups-08", "With the Eight of Cups, get some morning sun and think about what you're ready to leave."],
      ["major-04-emperor", "The Emperor suggests asking your father how he handled money at your age."],
    ] as const) expect(hardOn(id, line), line).toEqual([]);
  });

  it("P1: the card or its picture shown doing it, a place in the card, or the card's own thing, stays a description", () => {
    for (const [id, line] of [
      ["cups-10", "The Ten of Cups pictures a family sitting around a dinner table."],
      ["major-09-hermit", "The Hermit's lantern holds a candle, a small flame for dark times."],
      ["major-02-high-priestess", "No one can overlook that the High Priestess is reading an open book."],
      ["major-07-chariot", "It's impossible not to notice the two horses pulling the Chariot."],
      ["major-09-hermit", "You can't miss the candle burning in the Hermit's lantern."],
    ] as const) expect(hardOn(id, line), line).not.toEqual([]);
  });

  it("P2: the wrong picture details the deck's regexes caught before review vf2 are caught again in a description", () => {
    for (const [id, line] of [
      ["major-08-strength", "In the Strength card, the cat bows its head before the lion."],
      ["major-16-tower", "The Tower card shows rain and lightning over the tower."],
      ["swords-06", "The Six of Swords card shows a storm overhead."],
      ["cups-08", "The Eight of Cups card shows the sun above the mountains."],
      ["swords-04", "In this card the cat is praying on the tomb."],
      ["cups-14", "On the King of Cups card, the throne is slowly sinking."],
      ["pentacles-02", "The Two of Pentacles card shows calm water behind the cat."],
      ["wands-02", "The Two of Wands card shows two people."],
      ["pentacles-08", "The Eight of Pentacles card shows the cat looking down."],
      ["major-09-hermit", "The Hermit card shows the cat walking at night."],
      ["major-00-fool", "In the Fool card, the cat looks up."],
      ["major-00-fool", "The Fool card shows the cat falling down."],
      ["major-04-emperor", "On the Emperor card, the throne has lions on it."],
      ["cups-10", "The Ten of Cups card shows a table."],
      ["major-05-hierophant", "The Hierophant card shows two people in front of the cat."],
      ["pentacles-05", "The Five of Pentacles card shows an elderly pair in the snow."],
      ["pentacles-06", "The Six of Pentacles card shows two people below the scales."],
      ["swords-11", "The Knight of Swords card shows the cat riding at full speed."],
      ["cups-05", "The Five of Cups card shows every cup knocked down."],
      ["major-16-tower", "The Tower card shows rain pouring down on the cracked tower."],
      ["major-16-tower", "Not surprisingly, the Tower card shows rain pouring down."],
    ] as const) expect(hardOn(id, line).join(" "), line).toContain("[KV-28]");
  });
});

describe("KV-26 takes a relationship word in its love sense only (review vf3 A3)", () => {
  const career = TOPICS_BY_WHO.work.find((t) => t.id === "career")!;
  const templateId = career.template as TemplateId;
  const ctx = buildTarotContextEn(templateId, drawnFor(templateId, (slot) => ["pentacles-08", "wands-03", "cups-02"][slot % 3]!), { topicId: "career", whoId: "work", whenId: "month" });
  const kv26 = (text: string) => {
    const out: string[] = [];
    commonTarotViolationsIntl(text, ctx, out);
    return out.some((v) => v.includes("[KV-26]"));
  };
  it("catches the love sense", () => {
    for (const line of [
      "Your girlfriend may notice the late nights before your manager does.",
      "Don't let a crush on a coworker steer this decision.",
      "Weekends of dating apps leave little energy for the job hunt.",
      "Your ex might still be on your mind during the interview.",
      "A first date the night before a review is a lot to juggle.",
      "Go on a date after the launch, not before.",
      "You may have a crush on someone at the office; keep it out of the review.",
      "Don't flirt with the new hire.",
      "Confess your feelings after the deadline, not during it.",
    ]) expect(kv26(line), line).toBe(true);
  });
  it("leaves the same words in their everyday sense", () => {
    for (const line of [
      "Agree on a date for the handover and share it with the team.",
      "Don't let the year-end crush of deadlines eat your evenings.",
      "You may be flirting with the idea of a new role; write down what draws you.",
      "Your ex-manager could be a useful reference.",
      "Confess to your manager that the deadline is too tight.",
      // the executor's re-measure
      "Lovers of routine do well with a fixed start time.",
      "Flirting with burnout is a sign to drop one commitment.",
    ]) expect(kv26(line), line).toBe(false);
  });
});
