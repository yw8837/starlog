import { HIDDEN_STEMS, TEMPLATES, computeChart, relationsWithin, type TemplateId } from "@starlog/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { KB_CARDS } from "@/lib/kb";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { buildTarotContextEn, starlogCardEn, starlogGlossesEn } from "./cardsIntl";
import {
  FEEDBACK_LEAD_EN, OUTPUT_CUT_OFF_EN, generateSajuFollowUpIntl, generateSajuReadingIntl, generateSajuTeaserIntl, generateTarotFollowUpIntl,
  generateTarotReadingIntl, generateTarotTeaserIntl, generateValidatedIntl, judgedHooksIntl, type GenerationHooksIntl,
} from "./generateIntl";
import { JUDGE_SYSTEM_EN } from "./judgeIntl";
import { HANGUL } from "./locale/script";
import { mockProvider } from "./mock";
import { mockSajuFollowUpIntl, mockSajuReadingIntl, mockSajuTeaserIntl, mockTarotFollowUpIntl, mockTarotReadingIntl, mockTarotTeaserIntl } from "./mockIntl";
import { CARE_PROMPT_EN, SERVICE_RULE } from "./prompts/intl/core";
import { SAJU_VOICE_EXAMPLES_EN } from "./prompts/intl/examples";
import {
  SAJU_HEADINGS_EN, SAJU_LOCKED_TOC_EN, SAJU_RULES_EN, SAJU_SYSTEM_EN, buildSajuFactsIntl, glyphNameEn, sajuFollowUpPromptEn, sajuReadingPromptEn, sajuTeaserPromptEn,
  stageEn, userContextBlockEn, type SajuFactsEn,
} from "./prompts/intl/saju";
import {
  TAROT_RULES_EN, TAROT_SYSTEM_EN, cardBriefEn, tarotFollowUpPromptEn, tarotHeadingsEn, tarotReadingPromptEn, tarotTeaserPromptEn, type TarotCardIntl,
  type TarotContextIntl,
} from "./prompts/intl/tarot";
import { GenerationError, type GenerationHooks, type GenerationTask, type ReadingProvider } from "./provider";
import { FollowUpAnswerIntlSchema } from "./schemasIntl";
import { MODEL_NAMES } from "./style";
import { rule, tarotContext } from "./testing/intlFixtures";
import { cardSectionViolationsIntl, sharedMisdescriptionViolationsIntl, validateTarotFollowUpIntl, validateTarotReadingIntl, validateTarotTeaserIntl } from "./validateIntl";
import { exampleReuseViolationsIntl, validateSajuFollowUpIntl, validateSajuReadingIntl, validateSajuTeaserIntl } from "./validateSajuIntl";

/**
 * Plan 2026-12-07 task 6.4: the English tarot and saju prompts, generation and mocks, on the mock provider only (no network).
 * The prompts carry the facts the Korean ones do (positions and cards; pillars, Day Master, the year's and the 10-year pillars),
 * never the word "today" (design §7.1: the reading's day is Korea's), and the regeneration follows lib/ai/provider.ts's policy
 * with English feedback.
 */

const NOW = Date.parse("2026-12-08T03:00:00Z");

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1"));
afterEach(() => vi.unstubAllEnvs());

// ---- tarot contexts: the Starlog deck's English cards, as a request draws them (cardsIntl.ts) ----

const work = (cards: TarotContextIntl["cards"], extra: Partial<TarotContextIntl> = {}): TarotContextIntl => ({
  ...tarotContext([...cards]),
  templateId: "work",
  topic: "Work: finding a calmer rhythm",
  when: "week",
  ...extra,
});

/** The cards as an English request draws them in a template's places, each reversed card in the mode the server picks. */
const drawnIn = (templateId: TemplateId, cards: ReadonlyArray<readonly [cardId: string, orientation?: "upright" | "reversed"]>) =>
  buildTarotContextEn(templateId, TEMPLATES[templateId].positions.map((position, slot) => ({ cardId: cards[slot]![0], orientation: cards[slot]![1] ?? "upright", position, slot })), null).cards;

const THREE = work(drawnIn("work", [["swords-02", "reversed"], ["pentacles-04"], ["major-14-temperance"]]));
const TODAY = work(drawnIn("self-flow", [["major-00-fool", "reversed"], ["pentacles-08"], ["cups-10"]]), { when: "today" });
const LET_GO = work(
  drawnIn("relationship-contact", [["major-02-high-priestess", "reversed"], ["cups-02"], ["swords-08", "reversed"]]),
  {
    templateId: "relationship",
    topic: "Love: making peace with how it ended",
    question: "How do I make peace with how it ended?",
    conditions: [
      { label: "Where you stand", value: "We broke up" },
      { label: "What you want", value: "Make peace with it" },
    ],
    note: "We stopped talking in spring",
    relational: true,
    letGo: true,
    bannedWords: [],
  },
);
const ONE = work([starlogCardEn("Where things stand", "major-16-tower")]);
const CONTEXTS: Record<string, TarotContextIntl> = { three: THREE, today: TODAY, letGo: LET_GO };

// ---- saju facts ----

const form = (patch: Partial<SajuForm>): SajuForm => ({ ...DEFAULT_SAJU_FORM, ...patch });
const chartOf = (f: SajuForm) => computeChart(toSajuInputIntl(f));
const SINGAPORE = form({ timeKnown: true, year: 1990, month: 6, day: 15, hour: 12, minute: 0, placeId: "sg-singapore" });
const SEOUL_NO_TIME = form({ timeKnown: false, year: 1994, month: 11, day: 3, placeId: "seoul" });

const factsFor = (f: SajuForm, profile?: Parameters<typeof buildSajuFactsIntl>[2]) => buildSajuFactsIntl(chartOf(f), NOW, profile, { placeLabel: "a test place" });
const SAJU: Record<string, () => SajuFactsEn> = {
  singapore: () => factsFor(SINGAPORE, { loveStatus: "single", workStatus: "employee", concern: "I want to stop overworking" }),
  noTime: () => factsFor(SEOUL_NO_TIME, { loveStatus: "married", workStatus: "self-employed", concern: "" }),
};

// ---- prompt checks ----

const TODAY_WORD = /\btoday\b/i;
/** A price in any currency, or a price-shaped number ("3.99"). */
const PRICE = /[$€£₩¥]\s?\d|\b\d+\.\d\d\b|\b(?:USD|EUR|GBP|KRW)\b/;
const BETA = /\bbeta\b/i;
/** Hangul anywhere (the fixtures' own words have none). */
const hangulIn = (text: string) => Array.from(text).filter((ch) => HANGUL.test(ch));

/** The prompts' text: the common block's service rule names "beta" only to ban it (prompts/intl/core.ts SERVICE_RULE). */
function expectCleanPrompt(system: string, user: string) {
  for (const text of [system.replace(SERVICE_RULE, ""), user]) {
    expect(text.match(TODAY_WORD)?.[0]).toBeUndefined();
    expect(text.match(MODEL_NAMES)?.[0]).toBeUndefined();
    expect(text.match(BETA)?.[0]).toBeUndefined();
    expect(text.match(PRICE)?.[0]).toBeUndefined();
    expect(hangulIn(text)).toEqual([]);
  }
}

describe("the English tarot prompts", () => {
  it.each(Object.entries(CONTEXTS))("%s: the teaser, reading and follow-up prompts carry every position, card, picture fact and chip, and never say today", (_, ctx) => {
    const teaser = tarotTeaserPromptEn(ctx);
    const reading = tarotReadingPromptEn(ctx, []);
    const followUp = tarotFollowUpPromptEn(ctx, mockTarotReadingIntl(ctx), [], "What if I say no once?");
    for (const user of [teaser, reading, followUp]) {
      expectCleanPrompt(TAROT_SYSTEM_EN, user);
      for (const card of ctx.cards) {
        expect(user).toContain(card.position);
        expect(user).toContain(card.cardId);
        expect(user).toContain(card.name);
        expect(user).toContain(card.facts[0]!.text);
        expect(user).toContain(card.orientation);
        if (card.reversedGloss) expect(user).toContain(card.reversedGloss);
        for (const m of card.misdescriptions) expect(user).toContain(m.wrong);
      }
      for (const c of ctx.conditions) expect(user).toContain(c.value);
      expect(user).toContain(ctx.note);
    }
    // the spread facts the Korean reading gets: majors, numbers, elements, reversed count
    expect(reading).toMatch(/<spread_facts>[\s\S]*Major Arcana[\s\S]*reversed/);
    const h = tarotHeadingsEn(ctx);
    for (const heading of [h.connection, h.timing, h.observation, h.scenarios, h.messages, h.avoid, h.alternatives, h.action]) expect(reading).toContain(heading);
  });

  it("the system prompt states every hard rule the tarot validator checks, in plain words", () => {
    const rules: Array<[id: string, RegExp]> = [
      ["KV-27", /picture facts?[^.]*nearly as written/i],
      ["KV-28", /never describe/i],
      ["KV-30", /reversed[^.]*say so/i],
      ["KV-31", /upright card[^.]*never[^.]*reversed/i],
      ["EN-06", /animals, never people/i],
      ["EN-07", /animals?[^.]*only[^.]*facts/i],
      ["KV-25", /only the drawn cards/i],
      ["KV-26", /words to leave out/i],
      ["KV-32", /three sentences/i],
      ["KV-33", /quote each chip once/i],
      ["KV-34", /note/i],
      ["KV-37", /let go[^.]*never push contact/i],
      ["KV-38", /position and cardId exactly/i],
      ["KV-39", /keyword/i],
      ["KV-44", /verdict/i],
      ["KV-48", /three or four scenarios/i],
      ["KV-49", /exactly two/i],
      ["KV-50", /three or four things to avoid/i],
      ["KV-51", /follow-up questions/i],
      ["KV-22", /verb/i],
      ["KV-23", /amounts?/i],
    ];
    for (const [id, re] of rules) expect(TAROT_SYSTEM_EN, id).toMatch(re);
  });

  it("asks for the reading's lengths in words (prompts/intl/lengths.ts)", () => {
    expect(TAROT_SYSTEM_EN).toContain("150 to 210 words");
    expect(TAROT_SYSTEM_EN).toContain("1200 to 1560 words");
    expect(TAROT_SYSTEM_EN).toContain("90 to 216 words");
  });

  it("asks for the verdict's condition first, as the deep reading does, and no time to wait for (review vf2 M5d)", () => {
    expect(TAROT_SYSTEM_EN).toMatch(/^- verdict:[^\n]*the condition first/m);
    expect(TAROT_SYSTEM_EN).toContain("say the condition under which going ahead fits; never a time to wait for");
    expect(TAROT_SYSTEM_EN).not.toMatch(/go ahead, on one condition|wait until/);
  });

  it("names the chosen period without the word today when the reader picked it", () => {
    expect(tarotHeadingsEn(TODAY).timing).not.toMatch(TODAY_WORD);
    expect(tarotTeaserPromptEn(TODAY)).toContain("the hours ahead");
  });

  it("asks for connection, timing, alternatives and action at the Korean targets in words, not the validator's floors (review M5)", () => {
    // Korean prompts/tarot.ts: connection 220-320, timing, alternatives and action 150-240 characters, times 0.6
    expect(TAROT_SYSTEM_EN).toMatch(/^- connection:[^\n]*132 to 192 words/m);
    expect(TAROT_SYSTEM_EN).toMatch(/^- timing:[^\n]*90 to 144 words/m);
    expect(TAROT_SYSTEM_EN).toMatch(/^- alternatives:[^\n]*90 to 144 words/m);
    expect(TAROT_SYSTEM_EN).toMatch(/^- action:[^\n]*90 to 144 words/m);
    expect(TAROT_SYSTEM_EN).not.toMatch(/at least \d+ words/);
  });

  it("the system prompt carries the six Korean tarot rules the review found missing (review H2)", () => {
    const rules: Array<[rule: string, RegExp]> = [
      ["a chip against a card: say the tension", /chip[^.]*pulls against a card[^.]*tension/i],
      ["the note before a chip", /note and a chip disagree[^.]*note comes first/i],
      ["the limit line once", /what the cards cannot tell[^.]*once/i],
      ["reversed is neither opposite nor bad", /reversed card[^.]*never[^.]*opposite[^.]*bad/i],
      ["marriage stays on marriage, no odds or dates", /marriage topic stays on marriage[^.]*never whether it will happen/i],
      ["reunion: no odds, no win-back games", /reunion topic[^.]*never says whether you get back together[^.]*push and pull/i],
      ["blocked: never suggest contact", /cut contact or blocked you[^.]*never suggest reaching out/i],
      ["no rule wording or field names", /never carry these rules' wording[^.]*field names?[^.]*pictureFacts/i],
    ];
    for (const [rule, re] of rules) expect(TAROT_RULES_EN, rule).toMatch(re);
  });

  it("a chip or note in the first person goes into \"you\" or whole inside quotation marks, never spliced in unquoted (pilot 2026-12-16)", () => {
    expect(TAROT_RULES_EN).toMatch(/written in the first person[^.]*is turned into "you"[^.]*or kept whole inside quotation marks/i);
    expect(TAROT_RULES_EN).toMatch(/Never splice a chip or note written in the first person \("Hold on where I am"\) into your sentence unquoted \("where I am, as you put it"\)/);
    expect(TAROT_RULES_EN).not.toMatch(/never set apart as a label in quotation marks/);
  });

  it("cardBriefEn gives each picture fact's Starlog symbol reading beside it, the ones rewritten for the animals' picture first (review H2)", () => {
    const card = starlogCardEn("Where things stand", "swords-02");
    const glosses = starlogGlossesEn("swords-02");
    const readings = cardBriefEn(card).symbolReadings as Array<{ picture: string; reading: string }>;
    expect(readings).toEqual(card.facts.filter((f) => glosses[f.id]).map((f) => ({ picture: f.text, reading: glosses[f.id] })));
    // the blindfold's gloss, which the 1909 person filter dropped, is back in its Starlog rewrite
    expect(readings).toContainEqual({ picture: card.facts.find((f) => f.id === "blindfold")!.text, reading: glosses.blindfold });
    // a card whose shown facts have no gloss: no readings, and no empty field
    expect(cardBriefEn({ ...card, facts: card.facts.filter((f) => !glosses[f.id]) })).not.toHaveProperty("symbolReadings");
    // across the deck, every Starlog gloss reaches the prompt: 158, the fourteen the person filter dropped included
    let count = 0;
    for (const kb of KB_CARDS) count += ((cardBriefEn(starlogCardEn("Where things stand", kb.id)).symbolReadings ?? []) as unknown[]).length;
    expect(count).toBe(158);
  });

  it("cardBriefEn opens the KB meaning fields only when they hold something, and drops the topic's words to leave out (review H2)", () => {
    const bare = cardBriefEn(starlogCardEn("Where things stand", "swords-02"));
    const KEYS = ["core", "oneLine", "shadow", "positionHint", "topicAngle", "actionHints", "combinations"];
    for (const key of KEYS) expect(bare).not.toHaveProperty(key);
    const card: TarotCardIntl = {
      ...starlogCardEn("Where things stand", "swords-02"),
      meaning: {
        core: "Holding off a choice to keep the peace.",
        oneLine: " ",
        shadow: "",
        positionHint: "Here, a pause rather than a verdict.",
        topicAngle: ["At work, a decision left on the desk.", "", "Your ex keeps a door half open."],
        actionHints: [],
        combinations: ["With the Star, the pause can turn into rest."],
      },
    };
    const brief = cardBriefEn(card, ["ex"]);
    expect(brief).toMatchObject({
      core: "Holding off a choice to keep the peace.",
      positionHint: "Here, a pause rather than a verdict.",
      topicAngle: ["At work, a decision left on the desk."],
      combinations: ["With the Star, the pause can turn into rest."],
    });
    for (const key of ["oneLine", "shadow", "actionHints"]) expect(brief).not.toHaveProperty(key);
    // the prompt passes the topic's words to leave out
    const prompt = tarotReadingPromptEn({ ...THREE, cards: [card, ...THREE.cards.slice(1)], bannedWords: ["ex"] }, []);
    expect(prompt).toContain("At work, a decision left on the desk.");
    expect(prompt).not.toContain("Your ex keeps a door half open.");
  });
});

describe("the English saju prompts", () => {
  it.each(Object.keys(SAJU))("%s: the facts carry the pillars, Day Master, the year's pillar and the 10-year pillars in English, no Hangul", (key) => {
    const facts = SAJU[key]!();
    const json = JSON.stringify(facts.prompt);
    expect(hangulIn(json)).toEqual([]);
    for (const p of facts.check.pillars) expect(json).toContain(p.gz);
    expect(json).toContain(facts.check.annual.gz);
    for (const c of facts.check.luck?.cycles ?? []) expect(json).toContain(c.gz);
    expect(json).toMatch(/Day Master/);
    expect(json).toMatch(/"timeKnown":(true|false)/);
    for (const user of [sajuTeaserPromptEn(facts), sajuReadingPromptEn(facts), sajuFollowUpPromptEn(facts, mockSajuReadingIntl(facts), [], "Why is Fire strong?")]) {
      expectCleanPrompt(SAJU_SYSTEM_EN, user);
      for (const p of facts.check.pillars) expect(user).toContain(p.gz);
    }
    for (const heading of SAJU_HEADINGS_EN) expect(sajuReadingPromptEn(facts)).toContain(heading);
  });

  it("states the saju validator's hard rules in plain words, and gives the example sentences KW-10 checks", () => {
    const rules: Array<[id: string, RegExp]> = [
      ["KV-77", /only the stems and branches/i],
      ["KV-78", /Ten Gods?[^.]*facts/i],
      ["KV-80", /years?[^.]*facts/i],
      ["KV-91", /birth time is unknown/i],
      ["KV-93", /one sentence/i],
      ["KV-97", /colou?rs?, directions?/i],
      ["KV-98", /in brackets/i],
      ["KV-100", /thisYear/],
      ["KV-102", /no months, seasons/i],
      ["KV-107", /sections/i],
      ["KV-110", /observation/i],
      ["KV-82", /marriage/i],
      ["KT-05", /another person's chart/i],
      ["KT-13", /job/i],
      ["KV-62", /symbolic stars/i],
    ];
    for (const [id, re] of rules) expect(SAJU_SYSTEM_EN, id).toMatch(re);
    for (const example of SAJU_VOICE_EXAMPLES_EN) expect(SAJU_SYSTEM_EN).toContain(example);
  });

  it("ports the Korean reading's structure: each section's grounds, the four slots, the miss line, no glyph as subject, the concern first, the coming change first (review H4)", () => {
    const rules: Array<[rule: string, RegExp]> = [
      ["the section map: one ground of the candidates", /candidates for its ground[^.]*pick one/i],
      ["1: life stages and the birth month", /^\s*1\. Your nature[^\n]*life stage[^\n]*birth month/im],
      ["2: the count of the most or a missing element", /^\s*2\. Strong and scarce elements[^\n]*count/im],
      ["3: two Ten Gods as a tug-of-war", /^\s*3\. What drives you[^\n]*two Ten Gods[^\n]*tug-of-war/im],
      ["4: the day branch", /^\s*4\. You with the people close to you[^\n]*day branch/im],
      ["5: one scene at work, one at rest", /^\s*5\. At work and at rest[^\n]*one scene at work and one at rest/im],
      ["6: the 10-year pillar and the year's pillar", /^\s*6\. Your 10 years and this year[^\n]*10-year Luck Pillar[^\n]*year's pillar/im],
      ["slot 1: a scene opener", /A scene: the section's first sentence opens on an everyday scene/i],
      ["slot 2: one ground", /one ground[^.]*next sentence/i],
      ["slot 3: the tendency and a second scene", /tendency[^.]*second scene/i],
      ["slot 4: the strength and what goes too far", /strength[^.]*goes too far/i],
      ["the miss line once", /reader it misses[^.]*one place/i],
      ["no glyph as subject", /never make a glyph, a pillar or a Ten God the subject/i],
      ["the concern opens the first section", /concern[^.]*open the first section[^.]*answer it/i],
      ["luck.changeSoon first", /luck\.changeSoon[^.]*first[^.]*plainly/i],
    ];
    for (const [rule, re] of rules) expect(SAJU_SYSTEM_EN, rule).toMatch(re);
  });

  it("asks for the sections at the Korean targets in words, the teaser's seven parts, a title from the image and the season, and two follow-ups (review H4, L2)", () => {
    // Korean prompts/saju.ts: sections 1-6 300-450 characters, the basis 300-550, times 0.6
    expect(SAJU_SYSTEM_EN).toMatch(/first six[^\n]*180 to 270 words/i);
    expect(SAJU_SYSTEM_EN).toMatch(/basis section[^\n]*180 to 330 words/i);
    expect(SAJU_SYSTEM_EN).not.toMatch(/90 to 540 words/);
    expect(SAJU_SYSTEM_EN).toMatch(/^- title:[^\n]*Day Master's image[^\n]*birth season/m);
    const summary = /^- summary:[^\n]*/m.exec(SAJU_SYSTEM_EN)?.[0] ?? "";
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(summary, `part ${n}`).toContain(`(${n})`);
    expect(SAJU_SYSTEM_EN).toMatch(/^- followUps: two questions/m);
  });

  it("gives the current 10-year pillar's hidden stems, and how many glyphs the counts read (review H4)", () => {
    const facts = SAJU.singapore!();
    const current = facts.prompt.luck?.current;
    expect(current).toBeTruthy();
    const hidden = (HIDDEN_STEMS as Record<string, ReadonlyArray<{ stem: string }>>)[current!.gz.charAt(1)]!;
    expect(current!.hidden.map((h) => h.name)).toEqual(hidden.map((h) => glyphNameEn(h.stem)));
    expect(current!.hidden.filter((h) => h.role === "main")).toHaveLength(1);
    for (const h of current!.hidden) expect(h.tenGod).toMatch(/\(.+\)/);
    expect(facts.prompt.elements.glyphCount).toBe(8);
    expect(SAJU.noTime!().prompt.elements.glyphCount).toBe(6);
  });

  it("pilot 2026-12-16: a scene opens as a question in two sections at most, the paragraph order is loose, relations are never counted, marriage is never guessed", () => {
    expect(SAJU_SYSTEM_EN).toMatch(/^1\. A scene: the section's first sentence opens on an everyday scene[^\n]*as a question[^\n]*in two of the six sections at most[^\n]*as a plain sentence in the others/m);
    expect(SAJU_SYSTEM_EN).not.toMatch(/each opened as a question/);
    expect(SAJU_SYSTEM_EN).not.toMatch(/Open on a question about a recent scene/);
    expect(SAJU_RULES_EN).not.toMatch(/Write each paragraph as an everyday scene, then/);
    expect(SAJU_RULES_EN).toMatch(/the scene need not come first/i);
    expect(SAJU_RULES_EN).toMatch(/Never count relations yourself[^.]*once for each pair of characters/i);
    // review 2026-12-16: an engaged or married reader's status is named as given; only "In a relationship" is never read as weighing marriage
    expect(SAJU_SYSTEM_EN).toMatch(/^\s*4\. You with the people close to you[^\n]*never guess beyond the love status: name it as given \(engaged, married\)[^\n]*in a relationship[^\n]*weighing or planning marriage/im);
    expect(userContextBlockEn(SAJU.noTime!())).toMatch(/never guess beyond the love status: name it as given \(engaged, married\)[^.]*in a relationship[^.]*never say or guess that the reader is weighing or planning marriage/i);
    expect(userContextBlockEn(SAJU.noTime!())).not.toMatch(/wanting to marry/);
    expect(userContextBlockEn(SAJU.singapore!())).toContain("Marriage is not this reader's topic.");
  });

  it("the engine lists a relation once per pair of characters: the pilot chart's two Yin Wood and two Yang Metal stems give four Stem Combination entries", () => {
    const stems = ([["乙", "year stem"], ["庚", "month stem"], ["庚", "day stem"], ["乙", "hour stem"]] as const).map(([glyph, at]) => ({ glyph, at }));
    expect(relationsWithin(stems, []).filter((r) => r.type.includes("天干合"))).toHaveLength(4);
  });

  it("names 冠帶 and 建祿 by the glossary's English terms (pilot 2026-12-16)", () => {
    expect(stageEn("관대")).toBe("Stepping-out phase (Preparation, 冠帶)");
    expect(stageEn("건록")).toBe("Standing-on-its-own phase (Arrival, 建祿)");
  });
});

// ---- the mocks validate ----

describe("the English mocks validate with no finding at all, soft ones included", () => {
  it.each(Object.entries({ ...CONTEXTS, one: ONE }))("%s: the tarot teaser", (_, ctx) => {
    expect(validateTarotTeaserIntl(mockTarotTeaserIntl(ctx), ctx)).toEqual([]);
  });

  it.each(Object.entries(CONTEXTS))("%s: the tarot reading, alone and after its teaser's cards", (_, ctx) => {
    expect(validateTarotReadingIntl(mockTarotReadingIntl(ctx), ctx)).toEqual([]);
    const teaser = mockTarotTeaserIntl(ctx);
    const written = [teaser.firstCard, ...(teaser.secondCard ? [teaser.secondCard] : [])];
    const reading = mockTarotReadingIntl(ctx, written);
    const filled = { ...reading, cards: reading.cards.map((c, i) => (written[i] ? { ...c, body: written[i]!.body } : c)) };
    expect(validateTarotReadingIntl(filled, ctx, { written: written.length })).toEqual([]);
  });

  it.each(Object.entries(CONTEXTS))("%s: the tarot follow-up", (_, ctx) => {
    const question = "What if I say no once this week?";
    expect(validateTarotFollowUpIntl(mockTarotFollowUpIntl(ctx, question), ctx, question)).toEqual([]);
  });

  it.each(Object.keys(SAJU))("%s: the saju teaser, reading and follow-up", (key) => {
    const facts = SAJU[key]!();
    expect(validateSajuTeaserIntl(mockSajuTeaserIntl(facts), facts.check)).toEqual([]);
    expect(validateSajuReadingIntl(mockSajuReadingIntl(facts), facts.check, { headings: SAJU_HEADINGS_EN })).toEqual([]);
    const question = "How can I use this year well?";
    expect(validateSajuFollowUpIntl(mockSajuFollowUpIntl(facts, question), facts.check, question)).toEqual([]);
  });

  it("calls quieter the element with the fewest glyphs, never the one that leads, when no element is missing (review vf2 M7)", () => {
    let full = 0;
    for (let year = 1962; year <= 2004; year += 2) {
      for (const month of [1, 4, 7, 10]) {
        const facts = factsFor(form({ timeKnown: true, year, month, day: 5 + (year % 20), hour: 10, minute: 0, placeId: "seoul" }));
        const { counts, missing } = facts.prompt.elements;
        if (missing.length) continue;
        full++;
        const fewest = Math.min(...Object.values(counts));
        const reading = mockSajuReadingIntl(facts);
        const text = JSON.stringify(reading);
        const pair = /With ([A-Z][a-z]+) strong, [^;]*; with ([A-Z][a-z]+) quieter,/.exec(text);
        expect(pair, `${year}-${month}`).not.toBeNull();
        expect(pair![2], `${year}-${month}`).not.toBe(pair![1]);
        expect(Object.entries(counts).filter(([, n]) => n === fewest).map(([e]) => e.replace(/\s*\(.*$/, "")), `${year}-${month}`).toContain(pair![2]);
        const leans = /lean on (.+?), the side of you/.exec(reading.glance.goesWell)?.[1];
        const tires = /when (.+?) is asked of you/.exec(reading.glance.watchOut)?.[1];
        expect(tires, `${year}-${month}`).not.toBe(leans);
      }
    }
    expect(full).toBeGreaterThan(10);
  });
});

// ---- generation on the mock provider ----

describe("generation on the mock provider", () => {
  it("writes the tarot teaser, reading and follow-up, the code-owned parts over the draft", async () => {
    const teaser = await generateTarotTeaserIntl(mockProvider, THREE);
    expect(teaser.data.firstCard.heading).toBe(`${THREE.cards[0]!.position}: ${THREE.cards[0]!.name}`);
    expect(teaser.data.cards.map((c) => c.cardId)).toEqual(THREE.cards.map((c) => c.cardId));
    expect(teaser.data.lockedToc.length).toBe(teaser.data.tocTotal! - teaser.data.tocOpen!);
    const written = [teaser.data.firstCard, teaser.data.secondCard!];
    const reading = await generateTarotReadingIntl(mockProvider, THREE, {}, written);
    expect(reading.data.cards[0]!.body).toBe(written[0]!.body);
    expect(reading.data.connection.heading).toBe(tarotHeadingsEn(THREE).connection);
    const answer = await generateTarotFollowUpIntl(mockProvider, THREE, reading.data, [], "What if I say no once this week?");
    expect(answer.data.answer.length).toBeGreaterThan(0);
  });

  it("writes the saju teaser, reading and follow-up with the code-owned headings", async () => {
    const facts = SAJU.singapore!();
    const teaser = await generateSajuTeaserIntl(mockProvider, facts);
    expect(teaser.data.lockedToc).toEqual([...SAJU_LOCKED_TOC_EN]);
    const reading = await generateSajuReadingIntl(mockProvider, facts);
    expect(reading.data.sections.map((s) => s.heading)).toEqual([...SAJU_HEADINGS_EN]);
    const answer = await generateSajuFollowUpIntl(mockProvider, facts, reading.data, [], "How can I use this year well?");
    expect(answer.data.kind).toBe("clarify");
  });
});

// ---- the meaning judge (judgeIntl.ts): a paid standard reading only ----

/** The mock provider, with the judge's calls counted apart from the generation's. */
function judgeCounting() {
  const judged: string[] = [];
  const judgedUsers: string[] = [];
  const provider: ReadingProvider = {
    name: "mock",
    async generate<T>(task: GenerationTask<T>, attempt: number, feedback?: string[], hooks?: GenerationHooks) {
      if (task.system === JUDGE_SYSTEM_EN) {
        judged.push(task.name);
        judgedUsers.push(task.user);
      }
      return mockProvider.generate(task, attempt, feedback, hooks);
    },
  };
  return { provider, judged, judgedUsers };
}

describe("the meaning judge on the standard readings", () => {
  it("(e) a free tarot or saju teaser, reading and follow-up never asks the judge", async () => {
    const { provider, judged } = judgeCounting();
    const teaser = await generateTarotTeaserIntl(provider, THREE);
    const reading = await generateTarotReadingIntl(provider, THREE, {}, [teaser.data.firstCard, teaser.data.secondCard!]);
    await generateTarotFollowUpIntl(provider, THREE, reading.data, [], "What if I say no once this week?");
    const facts = SAJU.singapore!();
    await generateSajuTeaserIntl(provider, facts);
    const saju = await generateSajuReadingIntl(provider, facts);
    await generateSajuFollowUpIntl(provider, facts, saju.data, [], "How can I use this year well?");
    expect(judged).toEqual([]);
  });

  it("a paid tarot or saju reading asks the judge once and still takes one attempt", async () => {
    const { provider, judged } = judgeCounting();
    const seen: number[] = [];
    const teaser = await generateTarotTeaserIntl(provider, THREE);
    await generateTarotReadingIntl(provider, THREE, { paid: true, onAttempt: (n) => seen.push(n) }, [teaser.data.firstCard, teaser.data.secondCard!]);
    await generateSajuReadingIntl(provider, SAJU.singapore!(), { paid: true, onAttempt: (n) => seen.push(n) });
    expect(judged).toEqual(["tarot-reading", "saju-reading"]);
    expect(seen).toEqual([1, 1]);
  });

  it("(N2) a free teaser handed hooks that carry a judge and paid still never asks the judge", async () => {
    const { provider, judged } = judgeCounting();
    const hooks: GenerationHooksIntl = { ...judgedHooksIntl(provider, "tarot-reading", { reading: "a tarot reading" }), paid: true };
    await generateTarotTeaserIntl(provider, THREE, hooks);
    expect(judged).toEqual([]);
  });

  it("(S3) a paid tarot reading's judge reads the teaser's written cards, the text the validator checked", async () => {
    const { provider, judgedUsers } = judgeCounting();
    const teaser = await generateTarotTeaserIntl(provider, THREE);
    await generateTarotReadingIntl(provider, THREE, { paid: true }, [teaser.data.firstCard, teaser.data.secondCard!]);
    expect(judgedUsers).toHaveLength(1);
    expect(judgedUsers[0]).toContain(`cards.0.body: ${teaser.data.firstCard.body}`);
    expect(judgedUsers[0]).toContain(`cards.1.body: ${teaser.data.secondCard!.body}`);
  });
});

// ---- the regeneration policy (lib/ai/provider.ts generateValidated, in English) ----

type Draft = { answer: string; kind: "clarify" };
const draft = (answer: string): Draft => ({ kind: "clarify", answer });

/** A provider that hands back `drafts` in turn and records what it was given. */
function scripted(drafts: Array<Draft | GenerationError>) {
  const calls: Array<{ user: string; attempt: number; feedback?: string[]; care?: boolean }> = [];
  const provider: ReadingProvider = {
    name: "mock",
    async generate<T>(task: GenerationTask<T>, attempt: number, feedback?: string[], hooks: GenerationHooks = {}) {
      calls.push({ user: task.user, attempt, feedback, care: hooks.care });
      const next = drafts[calls.length - 1]!;
      if (next instanceof GenerationError) throw next;
      return { data: next as T, usage: [] };
    },
  };
  return { provider, calls };
}
const TASK: GenerationTask<Draft> = {
  name: "followup", system: "system", user: "<task>followup</task>", schema: FollowUpAnswerIntlSchema as never, effort: "low", maxTokens: 100, mock: () => draft(""),
};
const checks = (findings: Record<string, string[]>) => (d: Draft) => findings[d.answer] ?? [];

describe("generateValidatedIntl", () => {
  it("regenerates a hard finding with English feedback in the user turn, and gives the provider no feedback of its own", async () => {
    const { provider, calls } = scripted([draft("bad"), draft("good")]);
    const result = await generateValidatedIntl(provider, TASK, checks({ bad: ["[KV-08] No scores."] }));
    expect(result).toMatchObject({ data: draft("good"), attempts: 2 });
    expect(calls[0]!.user).toBe(TASK.user);
    expect(calls[1]!.feedback).toBeUndefined();
    expect(calls[1]!.user).toContain(FEEDBACK_LEAD_EN);
    expect(calls[1]!.user).toContain("[KV-08] No scores.");
    expect(calls[1]!.user).toMatch(/present tense/);
    expect(hangulIn(calls[1]!.user)).toEqual([]);
  });

  it("keeps a draft with one or two soft findings, regenerates for KV-54, and keeps a soft-only draft when the regeneration fails", async () => {
    const two = scripted([draft("soft")]);
    expect(await generateValidatedIntl(two.provider, TASK, checks({ soft: ["[style] [KV-21] a", "[style] [KV-22] b"] }))).toMatchObject({ attempts: 1 });
    const tells = scripted([draft("tells"), draft("bad")]);
    const kept = await generateValidatedIntl(tells.provider, TASK, checks({ tells: ["[style] [KV-54] machine-written"], bad: ["[KV-08] No scores."] }));
    expect(kept).toMatchObject({ data: draft("tells"), attempts: 2 });
    const three = scripted([draft("three"), draft("good")]);
    expect(await generateValidatedIntl(three.provider, TASK, checks({ three: ["[style] [KV-21] a", "[style] [KV-22] b", "[style] [KV-23] c"] }))).toMatchObject({ attempts: 2 });
    const voice = scripted([draft("voice")]);
    expect(await generateValidatedIntl(voice.provider, TASK, checks({ voice: ["[style] [KW-01] a", "[style] [KW-02] b", "[style] [KV-81] c"] }))).toMatchObject({ attempts: 1 });
  });

  describe("the picture findings soft for want of a card reference (review vf4 A1, A2) neither regenerate nor go into the feedback", () => {
    // the real soft findings of card sections whose sentences name no card and no picture (validateIntl.ts cardSectionViolationsIntl)
    const unreferenced = () => {
      const out: string[] = [];
      for (const [id, line] of [
        ["major-07-chariot", "Two white horses pull the chariot forward."],
        ["major-14-temperance", "A woman pours water between two cups."],
      ] as const) {
        const card = starlogCardEn("Now", id);
        cardSectionViolationsIntl("Now", line, card, out, [card]);
      }
      return out.filter((v) => v.startsWith("[style] "));
    };
    const ordinary = ["[style] [KV-21] a", "[style] [KV-22] b", "[style] [KV-23] c"];

    it("(a) a draft with three or more of them and nothing else is kept on the first attempt", async () => {
      const picture = unreferenced();
      expect(picture.length).toBeGreaterThanOrEqual(3);
      for (const id of ["KV-28", "EN-06", "EN-07"]) expect(picture.some((v) => v.startsWith(`[style] [${id}]`)), id).toBe(true);
      const { provider, calls } = scripted([draft("picture")]);
      expect(await generateValidatedIntl(provider, TASK, checks({ picture }))).toMatchObject({ data: draft("picture"), attempts: 1 });
      expect(calls).toHaveLength(1);
    });

    it("(b) three ordinary soft findings still regenerate, and the picture ones do not make up a count of two", async () => {
      const three = scripted([draft("three"), draft("good")]);
      expect(await generateValidatedIntl(three.provider, TASK, checks({ three: [...ordinary, ...unreferenced()] }))).toMatchObject({ data: draft("good"), attempts: 2 });
      const two = scripted([draft("two")]);
      expect(await generateValidatedIntl(two.provider, TASK, checks({ two: [...ordinary.slice(0, 2), ...unreferenced()] }))).toMatchObject({ attempts: 1 });
    });

    it("(c) a regeneration for a hard finding feeds back the hard and the ordinary soft findings, never the picture ones", async () => {
      const picture = unreferenced();
      const { provider, calls } = scripted([draft("bad"), draft("good")]);
      expect(await generateValidatedIntl(provider, TASK, checks({ bad: ["[KV-08] No scores.", ordinary[0]!, ...picture] }))).toMatchObject({ attempts: 2 });
      expect(calls[1]!.user).toContain("- [KV-08] No scores.");
      expect(calls[1]!.user).toContain(`- ${ordinary[0]}`);
      for (const v of picture) expect(calls[1]!.user).not.toContain(v);
      expect(calls[1]!.user).not.toMatch(/\[(?:KV-28|EN-06|EN-07)\]/);
    });

    it("(e) KV-29's soft finding, the same kind in text about several cards, is left out of the count and the feedback (review vf5 P3)", async () => {
      const kv29: string[] = [];
      sharedMisdescriptionViolationsIntl(
        "Gather everyone around the kitchen table this week. Take an umbrella if it is raining.",
        [starlogCardEn("Now", "cups-10"), starlogCardEn("Now", "major-16-tower")],
        kv29,
      );
      expect(kv29).toEqual([expect.stringMatching(/^\[style\] \[KV-29\] /)]);
      const two = scripted([draft("two")]);
      expect(await generateValidatedIntl(two.provider, TASK, checks({ two: [...ordinary.slice(0, 2), ...kv29] }))).toMatchObject({ attempts: 1 });
      const { provider, calls } = scripted([draft("bad"), draft("good")]);
      expect(await generateValidatedIntl(provider, TASK, checks({ bad: ["[KV-08] No scores.", ...kv29] }))).toMatchObject({ attempts: 2 });
      expect(calls[1]!.user).toContain("- [KV-08] No scores.");
      expect(calls[1]!.user).not.toContain("[KV-29]");
    });

    it("(d) KV-54 regenerates as before, and its feedback leaves the picture ones out", async () => {
      const { provider, calls } = scripted([draft("tells"), draft("good")]);
      const tells = "[style] [KV-54] machine-written";
      expect(await generateValidatedIntl(provider, TASK, checks({ tells: [tells, ...unreferenced()] }))).toMatchObject({ data: draft("good"), attempts: 2 });
      expect(calls[1]!.user).toContain(`- ${tells}`);
      expect(calls[1]!.user).not.toMatch(/\[(?:KV-28|EN-06|EN-07)\]/);
    });
  });

  it("fails as QUALITY with the hard findings only after two unusable drafts", async () => {
    const { provider } = scripted([draft("bad"), draft("bad")]);
    const error = await generateValidatedIntl(provider, TASK, checks({ bad: ["[KV-08] No scores.", "[style] [KV-21] a"] })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GenerationError);
    expect((error as GenerationError).code).toBe("QUALITY");
    expect((error as GenerationError).detail).toEqual(["[KV-08] No scores."]);
  });

  it("feeds back a cut-off or schema failure in English, never the provider's Korean line", async () => {
    const { provider, calls } = scripted([new GenerationError("QUALITY", ["출력 형식이 맞지 않았어요"]), draft("good")]);
    await generateValidatedIntl(provider, TASK, checks({}));
    expect(calls[1]!.user).toContain(OUTPUT_CUT_OFF_EN);
    expect(hangulIn(calls[1]!.user)).toEqual([]);
  });

  it("feeds back the schema paths a draft missed, in English (review M3)", async () => {
    // the provider's schema line (lib/ai/anthropic.ts), written with escapes: the paths follow the colon
    const schemaLine = "\uCD9C\uB825 JSON\uC774 \uC2A4\uD0A4\uB9C8\uC640 \uB9DE\uC9C0 \uC54A\uC544\uC694: cards.0.body, verdict";
    const { provider, calls } = scripted([new GenerationError("QUALITY", [schemaLine]), draft("good")]);
    await generateValidatedIntl(provider, TASK, checks({}));
    expect(calls[1]!.user).toContain("did not fit the schema at: cards.0.body, verdict.");
    expect(hangulIn(calls[1]!.user)).toEqual([]);
  });

  it("regenerates on the same task object, so a max_tokens cap the provider raised for it stays raised (review M2)", async () => {
    // as lib/ai/anthropic.ts does: a cut-off raises the cap for this task object, and its regeneration reads it back
    const raised = new WeakMap<object, number>();
    const seen: Array<{ task: object; cap: number }> = [];
    const provider: ReadingProvider = {
      name: "mock",
      async generate<T>(task: GenerationTask<T>) {
        seen.push({ task, cap: raised.get(task) ?? task.maxTokens });
        if (seen.length === 1) {
          raised.set(task, task.maxTokens * 2);
          throw new GenerationError("QUALITY", ["cut off"]);
        }
        return { data: draft("good") as T, usage: [] };
      },
    };
    await generateValidatedIntl(provider, TASK, checks({}));
    expect(seen.map((s) => s.cap)).toEqual([100, 200]);
    expect(seen[1]!.task).toBe(seen[0]!.task);
    expect(TASK.user).toBe("<task>followup</task>");
  });

  it("writes with care in English: the care block rides on the user turn, the provider never adds its Korean one, and KC-01 is checked", async () => {
    const { provider, calls } = scripted([draft("You may want to hurt yourself."), draft("Rest a little.")]);
    const result = await generateValidatedIntl(provider, TASK, checks({}), { care: true });
    expect(result).toMatchObject({ data: draft("Rest a little."), attempts: 2 });
    expect(calls[0]!.user).toContain(CARE_PROMPT_EN);
    expect(calls.every((c) => c.care !== true)).toBe(true);
    expect(calls[1]!.user).toContain("[KC-01]");
  });

  it("returns the kept draft instead of starting a regeneration that cannot finish before the deadline", async () => {
    const { provider, calls } = scripted([draft("three"), draft("good")]);
    const result = await generateValidatedIntl(provider, TASK, checks({ three: ["[style] [KV-21] a", "[style] [KV-22] b", "[style] [KV-23] c"] }), { deadline: Date.now() - 1 });
    expect(result).toMatchObject({ data: draft("three"), attempts: 1 });
    expect(calls.length).toBe(1);
  });
});

// ---- KW-10: the prompt's example sentences copied (voice.ts exampleReuse, in English) ----

const example = SAJU_VOICE_EXAMPLES_EN[0]!;
const copied = example.replace(/\[[^\]]*\]/g, "Yang Fire (丙)");

rule(
  "KW-10",
  (text: string) => {
    const out: string[] = [];
    exampleReuseViolationsIntl([text], out);
    return out;
  },
  `Your chart has its own shape. ${copied} That is where to start.`,
  "Your Day Master is Yang Fire (丙), a sun over open ground, so warmth reaches the people near you before your words do.",
);
