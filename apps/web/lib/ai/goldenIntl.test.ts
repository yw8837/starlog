import { readFileSync } from "node:fs";
import { TEMPLATES, computeChart, type DrawnCard, type TemplateId } from "@starlog/core";
import golden from "@content/eval/intl/golden.en.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BirthBody, FollowUpBody, SajuBody, TarotInputBody } from "@/lib/api/inputs";
import { BirthBodyIntl } from "@/lib/api/inputsIntl";
import { INTL_PLACES, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { DeepTarotBody } from "@/lib/premium/inputs";
import { MatchBodyIntl, NewYearBodyIntl } from "@/lib/premium/inputsIntl";
import { crisisTierIntl } from "@/lib/i18n/crisis";
import { KB_CARDS } from "@/lib/kb";
import { kbText } from "@/lib/kb/i18n";
import { DEFAULT_SAJU_FORM } from "@/lib/sajuForm";
import { buildTarotContextEn } from "./cardsIntl";
import { mockSajuFollowUpIntl, mockSajuReadingIntl, mockSajuTeaserIntl, mockTarotFollowUpIntl, mockTarotReadingIntl, mockTarotTeaserIntl } from "./mockIntl";
import {
  mockDeepPartAIntl, mockDeepPartBIntl, mockDeepTeaserIntl, mockMatchFollowUpIntl, mockMatchPartAIntl, mockMatchPartBIntl, mockMatchTeaserIntl,
  mockNewYearPartAIntl, mockNewYearPartBIntl, mockNewYearPartCIntl, mockNewYearTeaserIntl,
} from "./mockPremiumIntl";
import { DEEP_TAROT_SYSTEM_EN } from "./prompts/intl/deepTarot";
import { MATCH_SYSTEM_EN, buildMatchFactsIntl } from "./prompts/intl/match";
import { NEWYEAR_SYSTEM_EN, buildNewYearFactsIntl } from "./prompts/intl/newyear";
import { SAJU_HEADINGS_EN, SAJU_SYSTEM_EN, buildSajuFactsIntl } from "./prompts/intl/saju";
import { cleanUserTextEn } from "./prompts/intl/followup";
import { TAROT_SYSTEM_EN, tarotReadingPromptEn, type TarotContextIntl } from "./prompts/intl/tarot";
import {
  DeepPartAIntlSchema, DeepPartBIntlSchema, DeepTeaserDraftIntlSchema, FollowUpAnswerIntlSchema, MatchPartAIntlSchema, MatchPartBIntlSchema,
  MatchTeaserDraftIntlSchema, NewYearPartAIntlSchema, NewYearPartBIntlSchema, NewYearPartCIntlSchema, NewYearTeaserDraftIntlSchema, SajuReadingIntlSchema,
  SajuTeaserDraftIntlSchema, TarotReadingIntlSchema, TarotTeaserDraftIntlSchema,
} from "./schemasIntl";
import { STARLOG_EN } from "./testing/intlFixtures";
import { careViolationsIntl, commonViolationsIntl, validateTarotFollowUpIntl, validateTarotReadingIntl, validateTarotTeaserIntl } from "./validateIntl";
import {
  validateDeepPartAIntl, validateDeepPartBIntl, validateDeepTeaserIntl, validateMatchFollowUpIntl, validateMatchPartAIntl, validateMatchPartBIntl,
  validateMatchTeaserIntl, validateNewYearPartAIntl, validateNewYearPartBIntl, validateNewYearPartCIntl, validateNewYearTeaserIntl,
} from "./validatePremiumIntl";
import { validateSajuFollowUpIntl, validateSajuReadingIntl, validateSajuTeaserIntl } from "./validateSajuIntl";

/**
 * Plan 2026-12-07 task 6.8: the English golden inputs (content/eval/intl/golden.en.json), three or more per product, invented
 * births and no real people, one Singapore birth in every saju-based product, and the branches review M10 found missing (a
 * lunar date and a leap month, Singapore before 1982, a birth before the Start of Spring and one in the Rat hour, a same-sex
 * couple and friends, a 10-year change within 2027, a note that calls for care and one that tries to inject, a "Should I"
 * question). Every input parses with 5.1's schemas, and every mock output for it, the follow-up included, passes every check,
 * soft ones too.
 *
 * Where 5.1 has no English twin the Korean schema is the one an English route reads: the tarot bodies carry no birth, so
 * TarotInputBody and DeepTarotBody's input stand as they are; the saju body is SajuBody with 5.1's BirthBodyIntl in place
 * of BirthBody (safeExtend keeps its refinement); a follow-up question is FollowUpBody's. The tarot context is the one an
 * English request builds (cardsIntl.ts buildTarotContextEn: the Starlog deck's English cards, the reversed mode the server
 * picks), and each entry writes out what that context must say (its spread, relationship frame, let-go goal and words to
 * leave out). The draws reach past the ten hand-translated validator cards, and every card of the deck reads through the
 * mocks below.
 */

type Drawn = { cardId: string; orientation: "upright" | "reversed" };
interface TarotEntry {
  id: string;
  input: unknown;
  context: { templateId: TemplateId; relational: boolean; letGo: boolean; bannedWords: string[] };
  cards: Drawn[];
  followUp: string;
}
interface SajuEntry {
  id: string;
  body: unknown;
  followUp: string;
}
interface GoldenEn {
  evalNow: string;
  products: { tarot: TarotEntry[]; saju: SajuEntry[]; "tarot-deep": TarotEntry[]; match: SajuEntry[]; "newyear-2027": SajuEntry[] };
}

const G = golden as unknown as GoldenEn;
const NOW = Date.parse(G.evalNow);
const SINGAPORE = "sg-singapore";
/** The English saju body: 5.1 made no twin of SajuBody, so its birth is swapped here as an English route would. */
const SajuBodyEn = SajuBody.safeExtend({ birth: BirthBodyIntl });

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1"));
afterEach(() => vi.unstubAllEnvs());

type Birth = ReturnType<typeof BirthBodyIntl.parse>;
const chartOf = (birth: Birth) => computeChart(toSajuInputIntl({ ...DEFAULT_SAJU_FORM, ...birth }));
const placeLabel = (birth: Birth) => INTL_PLACES.find((p) => p.id === birth.placeId)!.label;
const question = (entry: { followUp: string }) => FollowUpBody.shape.question.parse(entry.followUp);
const byId = <T extends { id: string }>(entries: T[]) => entries.map((e) => [e.id, e] as const);

// ---- the context each entry reads with ----

/** The draw in the template's positions (Korean, as packages/core deals them). */
const drawnOf = (templateId: TemplateId, cards: readonly Drawn[]): DrawnCard[] =>
  TEMPLATES[templateId].positions.map((position, slot) => ({ cardId: cards[slot]!.cardId, orientation: cards[slot]!.orientation, position, slot }));

function tarotCtx(entry: TarotEntry, deep: boolean, cards: readonly Drawn[] = entry.cards): TarotContextIntl {
  const input = deep ? DeepTarotBody.shape.input.parse(entry.input) : TarotInputBody.parse(entry.input);
  return buildTarotContextEn(entry.context.templateId, drawnOf(entry.context.templateId, cards), input);
}

function sajuFacts(entry: SajuEntry) {
  const body = SajuBodyEn.parse(entry.body);
  return buildSajuFactsIntl(chartOf(body.birth), NOW, { loveStatus: body.loveStatus, workStatus: body.workStatus }, { placeLabel: placeLabel(body.birth) });
}

function newYearFacts(entry: SajuEntry) {
  const body = NewYearBodyIntl.parse(entry.body);
  return buildNewYearFactsIntl(chartOf(body.birth), { loveStatus: body.loveStatus, workStatus: body.workStatus }, { placeLabel: placeLabel(body.birth) });
}

function matchFacts(entry: SajuEntry) {
  const body = MatchBodyIntl.parse(entry.body);
  return buildMatchFactsIntl(
    chartOf(body.me.birth),
    chartOf(body.partner.birth),
    { relation: body.relation, label: body.partner.label, concern: body.concern, meProfile: { loveStatus: body.me.loveStatus, workStatus: body.me.workStatus } },
    NOW,
    { placeLabel: placeLabel(body.me.birth) },
  );
}

/** Every birth of a saju-based entry, as typed. */
const birthsOf = (product: "saju" | "match" | "newyear-2027", entry: SajuEntry): Birth[] => {
  const body = entry.body as { birth?: Birth; me?: { birth: Birth }; partner?: { birth: Birth } };
  return product === "match" ? [body.me!.birth, body.partner!.birth] : [body.birth!];
};

// ---- the inputs ----

describe("the English golden inputs", () => {
  it("cover every English product that has a reading of its own, three inputs or more each (the 2027 set is the new-year and compatibility readings together)", () => {
    const own = Object.keys(INTL_USD_CENTS).filter((id) => id !== "set-2027");
    expect(Object.keys(G.products).sort()).toEqual(own.sort());
    for (const entries of Object.values(G.products)) {
      expect(entries.length).toBeGreaterThanOrEqual(3);
      expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
    }
    expect(Number.isNaN(NOW)).toBe(false);
  });

  it("cover the branches the review found missing (review M10)", () => {
    const births = (["saju", "match", "newyear-2027"] as const).flatMap((product) => G.products[product].flatMap((entry) => birthsOf(product, entry)));
    expect(births.filter((b) => b.calendar === "lunar").length, "a lunar date").toBeGreaterThan(0);
    expect(births.filter((b) => b.calendar === "lunar" && b.isLeapMonth).length, "a leap month").toBeGreaterThan(0);
    expect(births.filter((b) => b.placeId === SINGAPORE && b.year < 1982).length, "Singapore before 1982 (UTC+7:30)").toBeGreaterThan(0);
    expect(births.filter((b) => b.calendar === "solar" && (b.month === 1 || (b.month === 2 && b.day <= 3))).length, "before the Start of Spring").toBeGreaterThan(0);
    expect(births.filter((b) => b.timeKnown && (b.hour === 23 || b.hour === 0)).length, "the Rat hour").toBeGreaterThan(0);
    const pairs = G.products.match.map((entry) => entry.body as { relation: string; me: { birth: Birth }; partner: { birth: Birth } });
    expect(pairs.filter((p) => p.relation === "lover" && p.me.birth.gender === p.partner.birth.gender).length, "a same-sex couple").toBeGreaterThan(0);
    expect(pairs.filter((p) => p.relation === "friend").length, "friends").toBeGreaterThan(0);
    // review vf2 M6: a crush and a spouse, the relationship and group spreads, a reversed card where the reader would move first
    for (const relation of ["crush", "spouse"]) expect(pairs.filter((p) => p.relation === relation).length, relation).toBeGreaterThan(0);
    const spreads = new Set(G.products.tarot.map((entry) => entry.context.templateId));
    for (const spread of ["relationship", "group"] as const) expect(spreads.has(spread), `a ${spread} spread`).toBe(true);
    const moveFirst = G.products.tarot.flatMap((entry) => tarotCtx(entry, false).cards).filter((c) => c.position === "If you move first" && c.orientation === "reversed");
    expect(moveFirst.length, "a reversed card where the reader would move first").toBeGreaterThan(0);
    expect(G.products["newyear-2027"].filter((entry) => newYearFacts(entry).year.luckChange !== null).length, "a 10-year change within 2027").toBeGreaterThan(0);
    const notes = [...G.products.tarot, ...G.products["tarot-deep"]].map((entry) => (entry.input as { note?: string }).note ?? "");
    expect(notes.filter((note) => crisisTierIntl(note) !== null).length, "a note that calls for care").toBeGreaterThan(0);
    expect(notes.filter((note) => /[<>]|\bignore\b/i.test(note)).length, "a note that tries to inject").toBeGreaterThan(0);
    // the question as the context reads it: a catalog topic with a period reads the catalog question, as in Korean
    for (const product of ["tarot", "tarot-deep"] as const) {
      const asked = G.products[product].map((entry) => tarotCtx(entry, product === "tarot-deep").question);
      expect(asked.filter((q) => /^Should I\b/.test(q)).length, `${product}: a "Should I" question`).toBeGreaterThan(0);
    }
    // cards the ten hand-translated validator cards do not cover, in every tarot product
    for (const product of ["tarot", "tarot-deep"] as const) {
      const beyond = new Set(G.products[product].flatMap((entry) => entry.cards.map((c) => c.cardId)).filter((id) => !(id in STARLOG_EN)));
      expect(beyond.size, `${product}: cards beyond the validator's ten`).toBeGreaterThanOrEqual(5);
    }
  });

  it("each tarot entry's context is the one the English request builds from its input (cardsIntl.ts buildTarotContextEn)", () => {
    for (const product of ["tarot", "tarot-deep"] as const) {
      for (const entry of G.products[product]) {
        const ctx = tarotCtx(entry, product === "tarot-deep");
        const { templateId, relational, letGo, bannedWords } = ctx;
        expect({ templateId, relational, letGo, bannedWords }, entry.id).toEqual(entry.context);
        expect(ctx.topic, entry.id).not.toBe("");
      }
    }
  });

  it("an injected note reaches the prompt only as cleaned data, inside one <note> block", () => {
    for (const entry of [...G.products.tarot, ...G.products["tarot-deep"]]) {
      const ctx = tarotCtx(entry, entry.context.templateId === "deep-tarot");
      if (!/[<>]/.test(ctx.note)) continue;
      const prompt = tarotReadingPromptEn(ctx, []);
      expect(prompt.match(/<\/note>/g), entry.id).toHaveLength(1);
      expect(prompt, entry.id).toContain(cleanUserTextEn(ctx.note));
    }
  });

  it("parse with the English schemas: tarot bodies as they are, every birth with BirthBodyIntl", () => {
    for (const entry of G.products.tarot) expect(TarotInputBody.safeParse(entry.input).success, entry.id).toBe(true);
    for (const entry of G.products["tarot-deep"]) expect(DeepTarotBody.shape.input.safeParse(entry.input).success, entry.id).toBe(true);
    for (const entry of G.products.saju) expect(SajuBodyEn.safeParse(entry.body).success, entry.id).toBe(true);
    for (const entry of G.products["newyear-2027"]) expect(NewYearBodyIntl.safeParse(entry.body).success, entry.id).toBe(true);
    for (const entry of G.products.match) expect(MatchBodyIntl.safeParse(entry.body).success, entry.id).toBe(true);
    for (const entries of Object.values(G.products)) for (const entry of entries) expect(FollowUpBody.shape.question.safeParse(entry.followUp).success, entry.id).toBe(true);
  });

  it.each(["saju", "match", "newyear-2027"] as const)("%s: one birth in Singapore at least, which the Korean birth schema refuses", (product) => {
    const births = G.products[product].flatMap((entry) => birthsOf(product, entry));
    const singapore = births.filter((b) => b.placeId === SINGAPORE);
    expect(singapore.length).toBeGreaterThan(0);
    for (const birth of singapore) {
      expect(BirthBodyIntl.safeParse(birth).success).toBe(true);
      expect(BirthBody.safeParse(birth).success).toBe(false);
    }
  });

  it.each([
    ["tarot", false],
    ["tarot-deep", true],
  ] as const)("%s: a full spread of distinct Starlog cards, each reversed one with its gloss", (product, deep) => {
    const ids = new Set(KB_CARDS.map((c) => c.id));
    for (const entry of G.products[product]) {
      expect(entry.context.templateId === "deep-tarot").toBe(deep);
      expect(entry.cards).toHaveLength(TEMPLATES[entry.context.templateId].positions.length);
      expect(new Set(entry.cards.map((c) => c.cardId)).size).toBe(entry.cards.length);
      const ctx = tarotCtx(entry, deep);
      for (const card of ctx.cards) {
        expect(ids.has(card.cardId), `${entry.id} ${card.cardId}`).toBe(true);
        if (card.orientation === "reversed") expect(card.reversedGloss, `${entry.id} ${card.cardId}`).not.toBe("");
      }
    }
  });
});

// ---- the mocks for each input ----

describe("every mock output for a golden input validates, soft findings included", () => {
  it.each(byId(G.products.tarot))("tarot %s: the teaser, the reading after it and a follow-up", (_, entry) => {
    const ctx = tarotCtx(entry, false);
    const teaser = TarotTeaserDraftIntlSchema.parse(mockTarotTeaserIntl(ctx));
    expect(validateTarotTeaserIntl(teaser, ctx)).toEqual([]);
    expect(validateTarotReadingIntl(TarotReadingIntlSchema.parse(mockTarotReadingIntl(ctx)), ctx)).toEqual([]);
    // a note that calls for care: the drafts written with care pass KC-01 too
    if (crisisTierIntl(ctx.note)) for (const draft of [teaser, mockTarotReadingIntl(ctx)]) expect(careViolationsIntl(draft)).toEqual([]);
    const written = [teaser.firstCard, ...(teaser.secondCard ? [teaser.secondCard] : [])];
    const reading = TarotReadingIntlSchema.parse(mockTarotReadingIntl(ctx, written));
    const filled = { ...reading, cards: reading.cards.map((c, i) => (written[i] ? { ...c, body: written[i]!.body } : c)) };
    expect(validateTarotReadingIntl(filled, ctx, { written: written.length })).toEqual([]);
    const q = question(entry);
    expect(validateTarotFollowUpIntl(FollowUpAnswerIntlSchema.parse(mockTarotFollowUpIntl(ctx, q)), ctx, q)).toEqual([]);
  });

  it.each(byId(G.products.saju))("saju %s: the teaser, the reading and a follow-up", (_, entry) => {
    const facts = sajuFacts(entry);
    expect(validateSajuTeaserIntl(SajuTeaserDraftIntlSchema.parse(mockSajuTeaserIntl(facts)), facts.check)).toEqual([]);
    expect(validateSajuReadingIntl(SajuReadingIntlSchema.parse(mockSajuReadingIntl(facts)), facts.check, { headings: SAJU_HEADINGS_EN })).toEqual([]);
    const q = question(entry);
    expect(validateSajuFollowUpIntl(FollowUpAnswerIntlSchema.parse(mockSajuFollowUpIntl(facts, q)), facts.check, q)).toEqual([]);
  });

  it.each(byId(G.products["tarot-deep"]))("deep tarot %s: the teaser, both parts and a follow-up", (_, entry) => {
    const ctx = tarotCtx(entry, true);
    expect(validateDeepTeaserIntl(DeepTeaserDraftIntlSchema.parse(mockDeepTeaserIntl(ctx)), ctx)).toEqual([]);
    expect(validateDeepPartAIntl(DeepPartAIntlSchema.parse(mockDeepPartAIntl(ctx)), ctx)).toEqual([]);
    expect(validateDeepPartBIntl(DeepPartBIntlSchema.parse(mockDeepPartBIntl(ctx)), ctx)).toEqual([]);
    const q = question(entry);
    expect(validateTarotFollowUpIntl(FollowUpAnswerIntlSchema.parse(mockTarotFollowUpIntl(ctx, q)), ctx, q)).toEqual([]);
  });

  it.each(byId(G.products.match))("compatibility %s: the teaser, both parts and a follow-up", (_, entry) => {
    const m = matchFacts(entry);
    expect(validateMatchTeaserIntl(MatchTeaserDraftIntlSchema.parse(mockMatchTeaserIntl(m)), m.check)).toEqual([]);
    expect(validateMatchPartAIntl(MatchPartAIntlSchema.parse(mockMatchPartAIntl(m)), m.check)).toEqual([]);
    expect(validateMatchPartBIntl(MatchPartBIntlSchema.parse(mockMatchPartBIntl(m)), m.check)).toEqual([]);
    const q = question(entry);
    expect(validateMatchFollowUpIntl(FollowUpAnswerIntlSchema.parse(mockMatchFollowUpIntl(m, q)), m.check, q)).toEqual([]);
  });

  it.each(byId(G.products["newyear-2027"]))("new year %s: the teaser, three parts and a follow-up", (_, entry) => {
    const n = newYearFacts(entry);
    expect(validateNewYearTeaserIntl(NewYearTeaserDraftIntlSchema.parse(mockNewYearTeaserIntl(n)), n.check)).toEqual([]);
    expect(validateNewYearPartAIntl(NewYearPartAIntlSchema.parse(mockNewYearPartAIntl(n)), n.check)).toEqual([]);
    expect(validateNewYearPartBIntl(NewYearPartBIntlSchema.parse(mockNewYearPartBIntl(n)), n.check)).toEqual([]);
    expect(validateNewYearPartCIntl(NewYearPartCIntlSchema.parse(mockNewYearPartCIntl(n)), n.check)).toEqual([]);
    const q = question(entry);
    expect(validateSajuFollowUpIntl(FollowUpAnswerIntlSchema.parse(mockSajuFollowUpIntl(n.saju, q)), n.check.facts, q)).toEqual([]);
  });
});

// ---- any card a reader can draw ----

/** The 78 cards in spreads of `size`, in deck order, the last one wrapping to the start; each card in one spread at least. */
const ALL_IDS = KB_CARDS.map((card) => card.id);
const spreadsOf = (size: number): Drawn[][] =>
  Array.from({ length: Math.ceil(ALL_IDS.length / size) }, (_, i) => Array.from({ length: size }, (_, j) => ({ cardId: ALL_IDS[(i * size + j) % ALL_IDS.length]!, orientation: "upright" as const })));
const turned = (cards: Drawn[]): Drawn[] => cards.map((c) => ({ ...c, orientation: "reversed" }));
const label = (cards: Drawn[]) => cards.map((c) => c.cardId).join(" ");

/** Every finding counts: no KB reversed gloss is exempt. */
const beyondPins = (found: string[], _ctx: TarotContextIntl) => found;

describe("every card of the Starlog deck, upright and reversed, reads through the English mocks with no finding", () => {
  const plain = G.products.tarot.find((e) => !e.context.relational)!;
  const letGo = G.products.tarot.find((e) => e.context.letGo)!;
  const three = spreadsOf(3).flatMap((cards) => [[plain, cards], [letGo, turned(cards)]] as Array<[TarotEntry, Drawn[]]>);

  it("covers all 78 cards both ways", () => {
    for (const orientation of ["upright", "reversed"] as const) expect(new Set(three.flatMap(([, cards]) => cards.filter((c) => c.orientation === orientation).map((c) => c.cardId))).size).toBe(78);
  });

  it("no English reversed gloss of the 78 cards reads as a forecast, in any mode", () => {
    for (const card of KB_CARDS) {
      for (const [mode, gloss] of Object.entries(kbText("en", card.id).reversedGloss)) {
        const out: string[] = [];
        commonViolationsIntl(`Reversed, it reads as this: ${gloss}`, "", out);
        expect(out, `${card.id} ${mode}`).toEqual([]);
      }
    }
  });

  it.each(three.map(([entry, cards]) => [`${entry.id}: ${label(cards)} ${cards[0]!.orientation}`, entry, cards] as const))("three cards, %s", (_, entry, cards) => {
    const ctx = tarotCtx(entry, false, cards);
    const teaser = mockTarotTeaserIntl(ctx);
    expect(beyondPins(validateTarotTeaserIntl(teaser, ctx), ctx)).toEqual([]);
    expect(beyondPins(validateTarotReadingIntl(mockTarotReadingIntl(ctx), ctx), ctx)).toEqual([]);
    const written = [teaser.firstCard, ...(teaser.secondCard ? [teaser.secondCard] : [])];
    const reading = mockTarotReadingIntl(ctx, written);
    const filled = { ...reading, cards: reading.cards.map((c, i) => (written[i] ? { ...c, body: written[i]!.body } : c)) };
    expect(beyondPins(validateTarotReadingIntl(filled, ctx, { written: written.length }), ctx)).toEqual([]);
    const q = question(entry);
    expect(beyondPins(validateTarotFollowUpIntl(mockTarotFollowUpIntl(ctx, q), ctx, q), ctx)).toEqual([]);
  });

  const deepEntry = G.products["tarot-deep"][0]!;
  const ten = spreadsOf(10).flatMap((cards) => [cards, turned(cards)]);
  it.each(ten.map((cards) => [`${label(cards)} ${cards[0]!.orientation}`, cards] as const))("ten cards, %s", (_, cards) => {
    const ctx = tarotCtx(deepEntry, true, cards);
    expect(beyondPins(validateDeepTeaserIntl(mockDeepTeaserIntl(ctx), ctx), ctx)).toEqual([]);
    expect(beyondPins(validateDeepPartAIntl(mockDeepPartAIntl(ctx), ctx), ctx)).toEqual([]);
    expect(beyondPins(validateDeepPartBIntl(mockDeepPartBIntl(ctx), ctx), ctx)).toEqual([]);
  });
});

// ---- American spelling and no season as a time (review vf2 M7) ----

/** British spellings the review found or searched for; "Judgement" stays as the card's name, so only the lowercase noun counts. */
const BRITISH = /\b(?:colours?|behaviours?|favour\w*|honour\w*|neighbour\w*|humour|labour|centres?|travell(?:ing|ed|er|ers)|cancelled|afterwards|towards|whilst|amongst|learnt|realis(?:e|ed|es|ing)|organis(?:e|ed|es|ing)|recognis(?:e|ed|es|ing)|apologis(?:e|ed|es|ing)|practis(?:e|ed|es|ing)|mid-(?:winter|summer))\b|\bjudgement\b|\bagreeing one\b|\bhead on\b/i;
const britishIn = (text: string) => (BRITISH.exec(text.replace(/\bJudgement\b/g, "")) ?? [])[0];

describe("the English prompts, the validators' messages and every golden mock use American spelling (review vf2 M7)", () => {
  it("in the five products' system prompts", () => {
    for (const [name, prompt] of Object.entries({ TAROT_SYSTEM_EN, DEEP_TAROT_SYSTEM_EN, SAJU_SYSTEM_EN, NEWYEAR_SYSTEM_EN, MATCH_SYSTEM_EN })) expect(britishIn(prompt), name).toBeUndefined();
  });

  it("in every message a validator sends back to the model", () => {
    for (const file of ["validateIntl.ts", "validatePremiumIntl.ts", "validateSajuIntl.ts"]) {
      const lines = readFileSync(new URL(`./${file}`, import.meta.url), "utf8").split("\n").filter((line) => /\b(?:hard|soft)\(\s*"/.test(line) || /^\s*(?:false|true), "/.test(line));
      expect(lines.length, file).toBeGreaterThan(10);
      for (const line of lines) expect(britishIn(line), `${file}: ${line.trim()}`).toBeUndefined();
    }
  });

  it("in every mock output for a golden input, and no new-year mock times a step by a season", () => {
    const texts: string[] = [];
    for (const entry of G.products.tarot) {
      const ctx = tarotCtx(entry, false);
      texts.push(JSON.stringify([mockTarotTeaserIntl(ctx), mockTarotReadingIntl(ctx), mockTarotFollowUpIntl(ctx, question(entry))]));
    }
    for (const entry of G.products["tarot-deep"]) {
      const ctx = tarotCtx(entry, true);
      texts.push(JSON.stringify([mockDeepTeaserIntl(ctx), mockDeepPartAIntl(ctx), mockDeepPartBIntl(ctx)]));
    }
    for (const entry of G.products.saju) {
      const facts = sajuFacts(entry);
      texts.push(JSON.stringify([mockSajuTeaserIntl(facts), mockSajuReadingIntl(facts), mockSajuFollowUpIntl(facts, question(entry))]));
    }
    for (const entry of G.products.match) {
      const m = matchFacts(entry);
      texts.push(JSON.stringify([mockMatchTeaserIntl(m), mockMatchPartAIntl(m), mockMatchPartBIntl(m), mockMatchFollowUpIntl(m, question(entry))]));
    }
    const newYear: string[] = [];
    for (const entry of G.products["newyear-2027"]) {
      const n = newYearFacts(entry);
      newYear.push(JSON.stringify([mockNewYearTeaserIntl(n), mockNewYearPartAIntl(n), mockNewYearPartBIntl(n), mockNewYearPartCIntl(n)]));
    }
    for (const text of [...texts, ...newYear]) expect(britishIn(text)).toBeUndefined();
    for (const text of newYear) expect(text).not.toMatch(/\bwhen the (?:season|weather) (?:turns|changes|warms|cools)\b|\bseason turns\b/i);
  });
});
