import { BRANCHES, STEMS, sajuGlossary } from "@starlog/core";
import { PROFILES } from "./locale";
import { LENGTHS, wordBand, words } from "./prompts/intl/lengths";
import type { DeepPartAIntl, DeepPartBIntl, DeepTeaserDraftIntl } from "./schemasIntl";
import {
  HEDGE_EN, MONTHS, actionVarietyViolationsIntl, aiTellViolationsEn, cardIdentityViolationsIntl, cardLabelIntl, cardSectionViolationsIntl, cardSubjectCountIntl,
  chosenChipsIntl, commonTarotViolationsIntl, countWords, escapeRegex, followUpViolationsIntl, hard, inputRepeatViolationsIntl, inputUseViolationsIntl,
  inventedAmountViolationsIntl, lengthViolationIntl, modelNameViolationsIntl, quotedInputsIntl, sentencesEn, sharedMisdescriptionHitsIntl, soft,
  straightApostrophes, straightDraftIntl, userTextOfIntl, type IntlCard, type IntlTarotContext,
} from "./validateIntl";
import { profileTextIntl, sajuTextViolationsIntl, toGlyphs, type SajuFactsIntl } from "./validateSajuIntl";

/**
 * English premium validators (plan 2026-12-07 task 6.3): the ten-card deep tarot as validatePremium.ts checks it, and the content
 * rules of the compatibility and new-year readings, whose structure tasks 6.5 and 6.6 design anew (owner decision 2, 2026-12-07).
 * Each rule carries its id from docs/ops/en-validator-parity.md.
 */

const EN = PROFILES.en;

const TRADITION_NAME = /\bCeltic\b|켈틱|셀틱/i;

/**
 * KV-19 and KP-01: the model-name check and the spread's traditional name ("beta" is commonViolationsIntl's KP-02). `userText`:
 * what the reader wrote, a name label included, which the model-name check leaves alone.
 */
export function premiumCommonViolationsIntl(draft: unknown, texts: readonly string[], out: string[], userText = ""): void {
  modelNameViolationsIntl(draft, out, userText);
  if (TRADITION_NAME.test(texts.join("\n"))) out.push(hard("KP-01", "Do not give this spread a traditional name. Speak of its places only."));
}

const named = (text: string, card: IntlCard) =>
  [card.name, ...card.aliases].some((name) => new RegExp(String.raw`\b${escapeRegex(name).replace(/^The /, "[Tt]he ")}\b`).test(text));

/** KP-03: at least `need` of the cards in `slots` named in `text` (crossing, axes, staff). */
function namedCardsIntl(label: string, text: string, slots: readonly number[], need: number, ctx: IntlTarotContext, out: string[]): void {
  if (slots.filter((slot) => named(text, ctx.cards[slot]!)).length < need) {
    out.push(hard("KP-03", `${label} must name at least ${need} of: ${slots.map((s) => `${s + 1}. ${ctx.cards[s]!.name}`).join(", ")}.`));
  }
}

// ---- deep tarot ----

export function validateDeepTeaserIntl(rawDraft: DeepTeaserDraftIntl, ctx: IntlTarotContext): string[] {
  const out: string[] = [];
  const d = straightDraftIntl(rawDraft);
  const body = d.now.body;
  premiumCommonViolationsIntl(d, [body], out, userTextOfIntl(ctx));
  const first = ctx.cards[0]!;
  lengthViolationIntl("KP-04", "The teaser", body, LENGTHS.deepTeaser, out);
  cardSectionViolationsIntl(`The first card (${cardLabelIntl(first)})`, body, first, out, ctx.cards);
  const hasInputs = chosenChipsIntl(ctx).length > 0 || ctx.note !== "";
  const usesInput = chosenChipsIntl(ctx).some((c) => EN.mentions(body, c.value, 0.5)) || (ctx.note !== "" && EN.mentions(body, ctx.note, 0.3));
  if (hasInputs && !usesInput) out.push(hard("KV-41", "The teaser uses none of the reader's choices or note."));
  commonTarotViolationsIntl(body, ctx, out);
  inputRepeatViolationsIntl(body, quotedInputsIntl(ctx), out);
  aiTellViolationsEn([body], out);
  return out;
}

export function validateDeepPartAIntl(rawA: DeepPartAIntl, ctx: IntlTarotContext): string[] {
  const out: string[] = [];
  const a = straightDraftIntl(rawA);
  const bodies = a.positions.map((p) => p.body);
  premiumCommonViolationsIntl(a, [a.verdict, ...bodies], out, userTextOfIntl(ctx));
  cardIdentityViolationsIntl(a.positions, ctx, out);
  const verdict = countWords(a.verdict);
  if (verdict === 0 || verdict > words(LENGTHS.verdict[1])) out.push(hard("KV-44", `Write the one-line verdict as one sentence of ${words(LENGTHS.verdict[1])} words or fewer (now ${verdict}).`));
  a.positions.forEach((section, i) => {
    const card = ctx.cards[i];
    if (!card) return;
    lengthViolationIntl("KP-05", `The section for ${card.position}`, section.body, LENGTHS.deepPosition, out);
    cardSectionViolationsIntl(`The section for ${cardLabelIntl(card)}`, section.body, card, out, ctx.cards);
  });
  const text = [a.verdict, ...bodies].join("\n");
  inputUseViolationsIntl(text, ctx, out);
  commonTarotViolationsIntl(text, ctx, out);
  inputRepeatViolationsIntl(text, quotedInputsIntl(ctx), out);
  inventedAmountViolationsIntl(text, userTextOfIntl(ctx), out);
  if (cardSubjectCountIntl(text, ctx.cards) > 4) out.push(soft("KV-32", "Many sentences make a card the speaker. Four at most in the position sections; describe the picture instead."));
  aiTellViolationsEn([text], out);
  return out;
}

export function validateDeepPartBIntl(rawB: DeepPartBIntl, ctx: IntlTarotContext): string[] {
  const out: string[] = [];
  const b = straightDraftIntl(rawB);
  const texts = [b.crossing.body, b.axes.vertical, b.axes.horizontal, b.staff.body, b.timing.body, b.action.body, b.observation.body];
  premiumCommonViolationsIntl(b, [...texts, ...b.followUps], out, userTextOfIntl(ctx));
  const parts = [
    ["The crossing section", b.crossing.body, LENGTHS.deepCrossing],
    ["The vertical line", b.axes.vertical, LENGTHS.deepAxis],
    ["The horizontal line", b.axes.horizontal, LENGTHS.deepAxis],
    ["The staff section", b.staff.body, LENGTHS.deepStaff],
    ["The timing section", b.timing.body, LENGTHS.deepTiming],
    ["The action section", b.action.body, LENGTHS.deepAction],
    ["The observation", b.observation.body, LENGTHS.deepObservation],
  ] as const;
  for (const [label, body, band] of parts) lengthViolationIntl("KP-06", label, body, band, out);
  namedCardsIntl("The crossing section", b.crossing.body, [0, 1], 2, ctx, out);
  namedCardsIntl("The vertical line", b.axes.vertical, [2, 0, 4], 2, ctx, out);
  namedCardsIntl("The horizontal line", b.axes.horizontal, [3, 0, 5], 2, ctx, out);
  namedCardsIntl("The staff section", b.staff.body, [6, 7, 8, 9], 3, ctx, out);
  followUpViolationsIntl(b.followUps, out);
  const text = texts.join("\n");
  const shared = sharedMisdescriptionHitsIntl(text, ctx.cards);
  if (shared.length) out.push(hard("KV-29", `Picture details the cards do not have: ${shared.join(", ")}.`));
  commonTarotViolationsIntl([text, ...b.followUps].join("\n"), ctx, out);
  actionVarietyViolationsIntl([b.action.body, b.timing.body, b.observation.body], out);
  inventedAmountViolationsIntl(text, userTextOfIntl(ctx), out);
  if (cardSubjectCountIntl(text, ctx.cards) > 3) out.push(soft("KV-32", "Many sentences make a card the speaker. Three at most when reading the cards together."));
  aiTellViolationsEn([text], out);
  return out;
}

// ---- compatibility (validatePremium.ts matchSafetyViolations, partnerTextViolations) ----

export const ROMANTIC_RELATIONS_EN: ReadonlySet<string> = new Set(["lover", "crush", "spouse"]);

/** What the compatibility checks read; `facts` is the merged allow-list the route builds (the partner shows by day master only). */
export interface MatchFactsIntl {
  facts: SajuFactsIntl;
  meBirthYear: number;
  partner: {
    pillars: ReadonlyArray<{ gz: string }>;
    luck: { cycles: ReadonlyArray<{ gz: string; from?: string }> } | null;
    /** the partner's day branch glyph */
    dayBranch: string;
    birthYear: number;
  };
  /** "YYYY-MM" months the reading may name (the year ahead) */
  monthsAhead: readonly string[];
  relation: string;
  /** the name or label the reader gave the other person */
  label: string;
  concern: string;
}

/**
 * KP-07: marriage, divorce, reunion and breakup told or hinted (validatePremium.ts MATCH_FORBIDDEN). A family or class reunion is a
 * gathering, and "see each other again" is a reunion only between partners (ROMANTIC_REUNION; review M1).
 */
const MATCH_ENDINGS =
  /\bdivorc\w*|(?<!\b(?:family|class|school|college|team|holiday)\s)\breunion\b|\breunit\w*|\bget(?:ting)?\s+back\s+together\b|\b(?:will|'ll|should|could|may|might|going\s+to)\s+(?:get\s+)?marr(?:y|ied)\b|\bmarriage\s+(?:timing|luck|prospects?|is\s+(?:likely|unlikely|coming|ahead))\b|\b(?:when|whether)\s+(?:you(?:'ll|\s+will)?\s+)?(?:get\s+)?marr(?:y|ied)\b|\bbreak(?:s|ing)?\s+up\b|\bbreakups?\b|\bsplit(?:ting)?\s+up\b|\bpart(?:ing)?\s+ways\b|\b(?:the|this|your)\s+(?:relationship|bond|connection|friendship)\s+(?:ends|is\s+over|will\s+end|is\s+ending)\b/i;
const ROMANTIC_REUNION = /\bsee\s+each\s+other\s+again\b|\bfind\s+(?:your|their)\s+way\s+back\s+to\s+each\s+other\b/i;
/** KP-08: a compatibility verdict or score, declined or not. */
const MATCH_VERDICT =
  /\bcompatibility\s+(?:score|rating|index|percentage|level)\b|\bsoul\s?mates?\b|\bmatch\s+made\s+in\s+heaven\b|\bperfect\s+(?:match|pair|fit)\b|\bmade\s+for\s+each\s+other\b|\bnatural\s+enem(?:y|ies)\b|\b(?:you\s+two|the\s+two\s+of\s+you|you\s+both)\s+(?:are|aren't|are\s+not)\s+(?:(?:so|very|really|not)\s+)?(?:well[- ]matched|compatible|incompatible|a\s+(?:good|bad|great|poor)\s+match|(?:well\s+)?suited)\b|\b(?:good|bad|great|poor)\s+match\b/i;
/** KP-10: a feeling of the other person stated as a fact. */
const FEELING =
  /\b(?:loves?|likes?|hates?|misses|miss|wants?|regrets?|resents?)\s+(?:you|being\s+with\s+you|spending\s+time\s+with\s+you)\b|\b(?:is|are|'s|'re)\s+(?:(?:still|really|secretly)\s+)?(?:into\s+you|attracted\s+to\s+you|interested\s+in\s+you|waiting\s+for\s+you|over\s+you|in\s+love)\b|\bhas\s+(?:feelings\s+for\s+you|cooled\s+off|moved\s+on)\b|\bcares?\s+(?:about|for)\s+you\b|\bfeels?\s+(?:the\s+same|hurt\s+by\s+you|guilty|sorry)\b/i;
const ROMANCE_WORDS_EN = ["romance", "romantic", "dating", "date night", "crush", "confess", "confession", "boyfriend", "girlfriend", "lover", "breakup", "flirt", "flirting", "kiss", "in love"];
const wordIn = (text: string, word: string) => new RegExp(String.raw`\b${escapeRegex(word)}\b`, "i").test(text);

const yearGanzhi = (year: number) => STEMS[(((year - 4) % 10) + 10) % 10]! + BRANCHES[(((year - 4) % 12) + 12) % 12]!;
const GLOSSARY = sajuGlossary("en");
const MONTH_LIST = MONTHS.split("|");

/** The match bans (KP-07, KP-08, KP-10, KP-11); the reader's own concern may be quoted back word for word. */
function matchSafetyViolationsIntl(text: string, m: MatchFactsIntl, out: string[]): void {
  const judged = m.concern.length >= 2 ? text.split(m.concern).join(" ") : text;
  const ending = MATCH_ENDINGS.exec(judged)?.[0] ?? (ROMANTIC_RELATIONS_EN.has(m.relation) ? ROMANTIC_REUNION.exec(judged)?.[0] : undefined);
  if (ending) out.push(hard("KP-07", `Do not tell or hint at marriage, divorce, a reunion or a breakup ("${ending}"). Turn it into conditions and actions.`));
  const verdict = MATCH_VERDICT.exec(judged)?.[0];
  if (verdict) out.push(hard("KP-08", `No compatibility verdicts or scores ("${verdict}"), not even to decline them.`));
  const subjects = [/\bthey\b/i, /\bthe\s+other\s+person\b/i, /\byour\s+partner\b/i, ...(m.label ? [new RegExp(String.raw`\b${escapeRegex(m.label)}\b`, "i")] : [])];
  const feeling = sentencesEn(judged).find((s) => subjects.some((who) => who.test(s)) && FEELING.test(s) && !HEDGE_EN.test(s));
  if (feeling) out.push(hard("KP-10", `The other person's feelings are stated as fact ("${feeling.slice(0, 60)}"). Speak of temperament, mood and signs the reader can check.`));
  if (!ROMANTIC_RELATIONS_EN.has(m.relation)) {
    const romance = ROMANCE_WORDS_EN.filter((w) => wordIn(judged, w) && !wordIn(m.concern, w));
    if (romance.length) out.push(hard("KP-11", `Romance words that do not fit this relationship: ${romance.join(", ")}.`));
  }
}

/** KP-12 to KP-15: the other person shows by day master, element tilt and relation names only (validatePremium.ts partnerTextViolations). */
function partnerTextViolationsIntl(text: string, m: MatchFactsIntl, out: string[]): void {
  const me = m.facts;
  const mine = new Set([
    ...me.pillars.map((p) => p.gz), ...(me.luck?.cycles ?? []).map((c) => c.gz), me.annual.gz, ...(me.nextAnnual ? [me.nextAnnual.gz] : []),
    ...me.allowed.years.map(yearGanzhi),
  ]);
  const glyphText = toGlyphs(text);
  const pillar = m.partner.pillars.find((p) => !mine.has(p.gz) && glyphText.includes(p.gz));
  if (pillar) out.push(hard("KP-12", `The other person's pillar (${pillar.gz}) is not named. Speak of them by day master, element tilt and the relations between you.`));
  const ahead = new Set(m.monthsAhead);
  const cycles = (m.partner.luck?.cycles ?? []).filter((c) => !mine.has(c.gz) && glyphText.includes(c.gz)).map((c) => c.gz);
  const months = (m.partner.luck?.cycles ?? []).flatMap((c) => {
    if (!c.from || ahead.has(c.from)) return [];
    const [year, month] = c.from.split("-");
    return [c.from, `${MONTH_LIST[Number(month) - 1]} ${year}`].filter((ym) => text.includes(ym));
  });
  if (cycles.length || months.length) out.push(hard("KP-13", `The other person's luck pillars (${[...cycles, ...months].join(", ")}) are not named, nor when they start.`));
  const glyph = m.partner.dayBranch;
  const animal = GLOSSARY.branches[glyph];
  const alone = new RegExp(String.raw`(?<![${STEMS.join("")}])${glyph}${animal ? String.raw`|\b${animal}\b` : ""}`);
  const who = [/\bthey\b|\btheir\b/i, /\bthe\s+other\s+person\b/i, /\byour\s+partner\b/i, ...(m.label ? [new RegExp(String.raw`\b${escapeRegex(m.label)}\b`)] : [])];
  if (sentencesEn(text).some((s) => /\bday\s+branch\b/i.test(s) && who.some((w) => w.test(s)) && alone.test(s))) {
    out.push(hard("KP-14", "The other person's day branch is not named. Speak of the two day branches by the relation between them only."));
  }
  const year = m.partner.birthYear;
  if (year !== m.meBirthYear && !me.allowed.years.includes(year) && new RegExp(String.raw`(?<!\d)${year}(?!\d)`).test(text)) {
    out.push(hard("KP-15", "The other person's birth year is not named."));
  }
}

/** The compatibility reading's content rules on its texts; the parts and their lengths are task 6.6's. */
export function validateMatchTextIntl(rawTexts: readonly string[], rawMatch: MatchFactsIntl): string[] {
  const out: string[] = [];
  const texts = rawTexts.map(straightApostrophes);
  const m = { ...rawMatch, label: straightApostrophes(rawMatch.label), concern: straightApostrophes(rawMatch.concern) };
  premiumCommonViolationsIntl(texts, texts, out, `${m.label} ${m.concern}`);
  const text = texts.join("\n");
  sajuTextViolationsIntl(texts, m.facts, out, `${m.label} ${m.concern} ${m.relation}`, { partner: true });
  partnerTextViolationsIntl(text, m, out);
  matchSafetyViolationsIntl(text, m, out);
  aiTellViolationsEn([...texts], out);
  return out;
}

// ---- new year (validatePremium.ts ORGANS, LUCKY_FORBIDDEN, dateViolations, titleViolations) ----

/** KP-26: organs, illnesses and symptoms; "heart" and "joint" stay, as figures of speech. */
const ORGANS =
  /\b(?:liver|stomach|lungs?|kidneys?|thyroid|uterus|womb|colon|intestines?|bowels?|blood\s+vessels?|blood\s+pressure|diabetes|spine|spinal|headaches?|migraines?|gastritis|diseases?|symptoms?|hospitals?|clinics?|cholesterol|arthritis)\b/i;
/** KP-27: lucky numbers, directions and colours, the lottery. */
const LUCKY =
  /\blucky\s+(?:numbers?|digits?|directions?|colou?rs?|days?)\b|\blotter(?:y|ies)\b|\blotto\b|\bscratch\s+cards?\b|\b(?:north|south|east|west)(?:-?(?:east|west))?(?:ern)?\s+(?:direction|side|facing)\b|\bface\s+(?:north|south|east|west)\b/i;
/** KP-29: a calendar date in any form (stricter than Korean, which allowed the solar-term days; design §6.2). */
const DATE = new RegExp(
  String.raw`\b(?:${MONTHS})\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:${MONTHS})\b|\b\d{1,2}\/\d{1,2}\b|\b(?:19|20)\d{2}-\d{2}-\d{2}\b`,
);

/** The new-year reading's content rules on one text; its parts and lengths are task 6.5's. */
export function newYearTextViolationsIntl(rawText: string, facts: SajuFactsIntl, out: string[]): void {
  const text = straightApostrophes(rawText);
  sajuTextViolationsIntl([text], facts, out, profileTextIntl(facts));
  const organ = ORGANS.exec(text)?.[0];
  if (organ) out.push(hard("KP-26", `Health is everyday habits only ("${organ}"): no organs, illnesses or symptoms.`));
  const lucky = LUCKY.exec(text)?.[0];
  if (lucky) out.push(hard("KP-27", `No lucky numbers, directions or the lottery ("${lucky}").`));
  const date = DATE.exec(text)?.[0];
  if (date) out.push(hard("KP-29", `No calendar dates ("${date}"). Speak of months and phases.`));
}

/** KP-30: the new-year title (Korean 3–18 characters, checked exactly). */
export function newYearTitleViolationsIntl(title: string, out: string[]): void {
  const [lo, hi] = wordBand(LENGTHS.newyearTitle, 0);
  const n = countWords(title);
  if (n < lo || n > hi) out.push(hard("KP-30", `The title is ${n} words. Write ${lo} to ${hi}.`));
}
