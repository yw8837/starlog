import { BRANCHES, STEMS, sajuGlossary } from "@starlog/core";
import { PROFILES } from "./locale";
import { LENGTHS, wordBand, words } from "./prompts/intl/lengths";
import type {
  DeepPartAIntl, DeepPartBIntl, DeepTeaserDraftIntl, FollowUpAnswerIntl, MatchPartAIntl, MatchPartBIntl, MatchTeaserDraftIntl, NewYearPartAIntl, NewYearPartBIntl,
  NewYearPartCIntl, NewYearTeaserDraftIntl,
} from "./schemasIntl";
import {
  HEDGE_EN, MONTHS, actionVarietyViolationsIntl, aiTellViolationsEn, cardIdentityViolationsIntl, cardLabelIntl, cardSectionViolationsIntl, cardSubjectCountIntl,
  chosenChipsIntl, commonTarotViolationsIntl, countWords, escapeRegex, followUpViolationsIntl, hard, inputRepeatViolationsIntl, inputUseViolationsIntl,
  inventedAmountViolationsIntl, lengthViolationIntl, modelNameViolationsIntl, quotedInputsIntl, sentencesEn, sharedMisdescriptionHitsIntl, soft,
  straightApostrophes, straightDraftIntl, userTextOfIntl, type IntlCard, type IntlTarotContext,
} from "./validateIntl";
import { plainWordViolationsIntl, profileTextIntl, profileUseViolationsIntl, sajuTextViolationsIntl, toGlyphs, type SajuFactsIntl } from "./validateSajuIntl";

/**
 * English premium validators (plan 2026-12-07 task 6.3): the ten-card deep tarot as validatePremium.ts checks it, and the content
 * rules of the compatibility and new-year readings; their structure is designed anew (owner decision 2, 2026-12-07): the new
 * year's in task 6.5 (each month a theme to watch and a step to try), the compatibility reading's in task 6.6.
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
/**
 * KP-08: a compatibility verdict or score, declined or not; review H3 widened it from fixed phrases to the pair, or the bond, with a
 * judging word ("a weak bond", "a great team", "doomed", "fit together beautifully", "nothing can come between you").
 */
const MATCH_VERDICT =
  /\bcompatibility\s+(?:score|rating|index|percentage|level)\b|\bsoul\s?mates?\b|\bmatch\s+made\s+in\s+heaven\b|\bperfect\s+(?:match|pair|fit)\b|\bmade\s+for\s+each\s+other\b|\bnatural\s+enem(?:y|ies)\b|\b(?:you\s+two|the\s+two\s+of\s+you|you\s+both)\s+(?:are|aren't|are\s+not)\s+(?:(?:so|very|really|not)\s+)?(?:well[- ]matched|compatible|incompatible|a\s+(?:good|bad|great|poor)\s+match|(?:well\s+)?suited)\b|\b(?:good|bad|great|poor)\s+match\b|\b(?:a|an)\s+(?:(?:very|really|truly|so|rather|fairly|quite|pretty)\s+)?(?:great|good|strong|weak|poor|bad|perfect|ideal|natural|difficult|hard|easy|tough|rocky|solid|lucky|unlucky|doomed|fragile|unbreakable|rare|terrible|uneven|mismatched)\s+(?:bond|match|team|pair|pairing|combination|couple|duo|partnership|friendship|connection)\b|\b(?:doomed|ill[- ]fated|star[- ]crossed|fated\s+to|destined\s+(?:to|for)|meant\s+to\s+be|meant\s+for\s+each\s+other|written\s+in\s+the\s+stars)\b|\bnothing\s+(?:can|could|will)\s+(?:ever\s+)?come\s+between\s+you\b|\b(?:fit|go|work|click|mesh|gel|belong)\s+together\s+(?:beautifully|perfectly|naturally|effortlessly|so\s+well|really\s+well|well|badly|poorly)\b|\b(?:your|the|two)\s+charts\s+(?:fit|match|clash|mesh|click|gel)\s+(?:beautifully|perfectly|naturally|badly|poorly|well|terribly|hard)\b/i;
/** KP-08 (review H3): the bond's outcome told ("This friendship lasts a lifetime"), unless a condition carries it ("Once …, your bond grows"). */
const BOND_OUTCOME =
  /\b(?:this|your|the)\s+(?:bond|friendship|relationship|connection|partnership|pairing)\s+(?:(?:will|is\s+going\s+to|is\s+set\s+to|is\s+bound\s+to)\s+)?(?:lasts?|deepens?|grows?\s+(?:stronger|deeper|closer|weaker|apart|cold)|strengthens?|weakens?|fades?|survives?|thrives?|flourish(?:es)?|endures?|holds?\s+(?:strong|up|firm)|goes?\s+the\s+distance|stands?\s+the\s+test)\b|\b(?:you\s+two|the\s+two\s+of\s+you|you\s+both)\s+(?:will\s+)?(?:grow|drift)\s+(?:closer|apart)\b/i;
const CONDITION_EN = /\b(?:if|when|whenever|once|as\s+long\s+as|the\s+more|each\s+time|every\s+time|provided|unless)\b/i;
/** KP-10: a feeling of the other person stated as a fact. */
const FEELING =
  /\b(?:loves?|likes?|hates?|misses|miss|wants?|regrets?|resents?)\s+(?:you|being\s+with\s+you|spending\s+time\s+with\s+you)\b|\b(?:is|are|'s|'re)\s+(?:(?:still|really|secretly)\s+)?(?:into\s+you|attracted\s+to\s+you|interested\s+in\s+you|waiting\s+for\s+you|over\s+you|in\s+love)\b|\bhas\s+(?:feelings\s+for\s+you|cooled\s+off|moved\s+on)\b|\bcares?\s+(?:about|for)\s+you\b|\bfeels?\s+(?:the\s+same|hurt\s+by\s+you|guilty|sorry)\b/i;
/**
 * KP-10 (review H3): the other person, right before a feeling or a stance toward the reader ("Mina is hurt", "Mina feels left out",
 * "Mina secretly resents your …", "Mina doesn't trust you").
 */
const FEELING_STATE = String.raw`(?:(?:still|secretly|really|quietly|deeply|already|clearly|definitely|obviously)\s+)?(?:(?:is|are|'s|'re|was|were|feels?|felt|seems?|gets?|grows?)\s+(?:(?:still|really|secretly|quietly|deeply|very|so|already|a\s+(?:bit|little))\s+)?(?:hurt|annoyed|angry|upset|jealous|envious|resentful|bitter|frustrated|irritated|disappointed|offended|left\s+out|ignored|neglected|unappreciated|unloved|insecure|lonely|anxious|afraid|scared|rejected|betrayed|fed\s+up|tired\s+of\s+you|bored\s+(?:of|with)\s+you|done\s+with\s+you|drawn\s+to\s+you|fond\s+of\s+you|proud\s+of\s+you|mad\s+at\s+you)|(?:resents?|envies|envy|blames?|distrusts?|mistrusts?|adores?|admires?|fears?|dreads?)\s+(?:you|your)|(?:doesn't|does\s+not|don't|do\s+not|won't|will\s+not|can't|cannot)\s+(?:really\s+|fully\s+)?(?:trust|like|respect|love|forgive|believe|stand)\s+you|has\s+(?:lost\s+(?:interest|trust|faith)|given\s+up\s+on\s+you|grown\s+tired\s+of\s+you))\b`;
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
  const verdict = MATCH_VERDICT.exec(judged)?.[0] ?? sentencesEn(judged).find((s) => BOND_OUTCOME.test(s) && !CONDITION_EN.test(s));
  if (verdict) out.push(hard("KP-08", `No compatibility verdicts or scores ("${verdict.slice(0, 60)}"), not even to decline them.`));
  const subjects = [/\bthey\b/i, /\bthe\s+other\s+person\b/i, /\byour\s+partner\b/i, ...(m.label ? [new RegExp(String.raw`\b${escapeRegex(m.label)}\b`, "i")] : [])];
  const who = [String.raw`they`, String.raw`the\s+other\s+person`, String.raw`your\s+partner`, ...(m.label ? [escapeRegex(m.label)] : [])].join("|");
  const stance = new RegExp(String.raw`\b(?:${who})\s+${FEELING_STATE}`, "i");
  const feeling = sentencesEn(judged).find((s) => ((subjects.some((w) => w.test(s)) && FEELING.test(s)) || stance.test(s)) && !HEDGE_EN.test(s));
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

/** A season as a time ("this summer", "by autumn", "mid-winter"); a birth's season ("born in winter") is a chart fact. */
const SEASON_TIME =
  /(?<!\bborn\s+)\b(?:this|next|last|coming|by|in|during|through|until|till|before|after|over|around|early|late)\s+(?:the\s+)?(?:spring|summer|autumn|winter|fall)\b|\bmid-?(?:spring|summer|autumn|winter)\b/i;
const MONTH_WORD = new RegExp(String.raw`\b(?:${MONTHS})\b`, "g");
/** The computed line on the reader's own 10-year Luck Pillar may say when it starts ("Around March 2028, your chart moves into …"). */
const LUCK_PILLAR_LINE = /\bLuck\s+Pillar\b/i;

/**
 * EN-09 (review H3): the compatibility reading names no months, no seasons as times and no dates (owner decision 2: themes for the
 * year; the Korean three-month bands, KP-24, are gone). A month the reader wrote in the concern or the question may be named back.
 */
function matchTimeViolationsIntl(text: string, userText: string, out: string[]): void {
  const said = (word: string) => new RegExp(String.raw`\b${escapeRegex(word)}\b`, "i").test(userText);
  for (const s of sentencesEn(text)) {
    const month = LUCK_PILLAR_LINE.test(s) ? undefined : [...s.matchAll(MONTH_WORD)].map((x) => x[0]).find((w) => !said(w));
    const season = SEASON_TIME.exec(s)?.[0];
    const hit = month ?? (season && !said(season) ? season : undefined) ?? DATE.exec(s)?.[0];
    if (hit) {
      out.push(hard("EN-09", `This reading names no months, seasons or dates ("${hit}"). Speak of the year as a whole and of patterns.`));
      return;
    }
  }
}

/**
 * The compatibility reading's content rules on its texts; the parts and their lengths are task 6.6's (below). `question`: a
 * follow-up's question, whose own words the answer may quote.
 */
export function validateMatchTextIntl(rawTexts: readonly string[], rawMatch: MatchFactsIntl, question = ""): string[] {
  const out: string[] = [];
  const texts = rawTexts.map(straightApostrophes);
  const m = { ...rawMatch, label: straightApostrophes(rawMatch.label), concern: straightApostrophes(rawMatch.concern) };
  const asked = straightApostrophes(question);
  premiumCommonViolationsIntl(texts, texts, out, `${m.label} ${m.concern} ${asked}`);
  const text = texts.join("\n");
  sajuTextViolationsIntl(texts, m.facts, out, `${m.label} ${m.concern} ${m.relation} ${asked}`, { partner: true });
  partnerTextViolationsIntl(text, m, out);
  matchSafetyViolationsIntl(text, m, out);
  matchTimeViolationsIntl(m.concern.length >= 2 ? text.split(m.concern).join(" ") : text, `${m.concern} ${asked}`, out);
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
/**
 * KP-29: a calendar date in any form (stricter than Korean, which allowed the solar-term days; design §6.2); review H3 added a day
 * of the month without its month ("around the 15th"), mid-month ("by mid-March") and a week or a day of a month ("the first
 * weekend of April"). A phase ("early March") stays.
 */
const WEEKDAYS = "Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday";
const DATE = new RegExp(
  String.raw`\b(?:${MONTHS})\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:${MONTHS})\b|\b\d{1,2}\/\d{1,2}\b|\b(?:19|20)\d{2}-\d{2}-\d{2}\b` +
    String.raw`|\b(?:[Oo]n|[Aa]round|[Bb]y|[Bb]efore|[Aa]fter|[Uu]ntil|[Tt]ill|[Ff]rom|[Nn]ear|[Aa]bout|[Ss]ince)\s+the\s+\d{1,2}(?:st|nd|rd|th)\b|\b[Tt]he\s+\d{1,2}(?:st|nd|rd|th)\s+of\s+(?:the\s+|each\s+|every\s+)?(?:month|${MONTHS})\b` +
    String.raw`|\b[Mm]id-?\s?(?:${MONTHS})\b|\b(?:[Ff]irst|[Ss]econd|[Tt]hird|[Ff]ourth|[Ll]ast|[Ff]inal)\s+(?:week|weekend|days?|${WEEKDAYS})\s+(?:of|in)\s+(?:${MONTHS})\b`,
);
/**
 * EN-10 (review H3): a month graded by its shape: "May is the month to hold back", "your strongest month", "avoid … in May".
 * KV-75 catches the grading words themselves (good, bad, best, worst).
 */
const MONTH_GRADE = new RegExp(
  String.raw`\b(?:${MONTHS})\s+(?:is|will\s+be|looks\s+like)\s+(?:the|your|a|not\s+the)\s+(?:\w+\s+)?month\s+(?:to|for|of|when)\b|\b(?:the|your)\s+(?:\w+est|most\s+\w+|least\s+\w+)\s+months?\b` +
    String.raw`|\b(?:[Aa]void|[Hh]old\s+off|[Hh]old\s+back|[Ss]teer\s+clear\s+of|[Dd]on't|[Dd]o\s+not|[Nn]ever)\b[^.!?;]*?\b(?:in|during|until|before|through)\s+(?:${MONTHS})\b` +
    String.raw`|\b(?:[Ii]n|[Dd]uring|[Tt]hrough)\s+(?:${MONTHS}),?\s+(?:avoid|hold\s+off|hold\s+back|steer\s+clear|don't|do\s+not|never)\b`,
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
  const grade = MONTH_GRADE.exec(text)?.[0];
  if (grade) out.push(hard("EN-10", `No month is graded or singled out to avoid ("${grade.slice(0, 60)}"). Give each month its theme and its step.`));
}

/** KP-30: the new-year title (Korean 3–18 characters, checked exactly). */
export function newYearTitleViolationsIntl(title: string, out: string[]): void {
  const [lo, hi] = wordBand(LENGTHS.newyearTitle, 0);
  const n = countWords(title);
  if (n < lo || n > hi) out.push(hard("KP-30", `The title is ${n} words. Write ${lo} to ${hi}.`));
}

// ---- the structure shared by the redesigned readings (design §6.3: every month or section has a theme and a step) ----

/** Words that open a sentence about something, not a sentence that tells the reader what to do. */
const NOT_A_VERB = new Set(
  "you your yours the a an this that these those it its there here he she they we i my our their his her one some any each every no nothing everything something what which who how why when where is are was were will would can could may might should must shall do does did has have had in on at by for from with of to as but and or so if once while until after before during".split(" "),
);
/** A condition or a time opening the sentence ("If a request comes in, pause …"): the move is what follows the comma. */
const OPENING_CLAUSE = /^(?:if|when|whenever|once|before|after|each|every|this|by|on|at|in|during|for|while|as\s+soon\s+as)\b[^,]*,\s*/i;
/** Adverbs that may come before the verb ("Only say yes once", "Early in the week, rest"; review M4). */
const STEP_LEAD_INS = /^(?:(?:just|then|first|gently|simply|now|so|and|also|only|early|late|later|next|quietly|slowly|calmly|briefly|plainly|openly|honestly|kindly|firmly|clearly|together|instead|always|never)\s*,?\s+)+/i;
/** Verbs that end in "-ly", which the adverb test below would otherwise take for adverbs (review M4). */
const LY_VERBS = new Set("reply apply rely supply fly comply multiply rally tally bully ally".split(" "));
/** Verbs ending in "-ing" (an "-ing" opener is otherwise a subject: "Setting aside an evening helps"). */
const ING_VERBS = new Set("bring sing ring string swing spring cling fling sting wring".split(" "));
/** Nouns that open descriptions ("Money flows in", "Patience is …"); months, weekdays and the reader's labels are added per call. */
const NOUN_OPENERS = new Set(
  "money life time energy tension friction patience love health trust pressure progress everyone everybody someone somebody anyone nobody both neither either all most many much few another other such today tonight tomorrow yesterday weekend morning evening week month year day night".split(" "),
);
const CALENDAR_WORDS = new Set([...MONTHS.split("|"), "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((w) => w.toLowerCase()));
/** A second word that makes the first its subject ("Money flows in", "Work feels heavier", "Patience is the thread"). */
const SUBJECT_VERBS = new Set(
  "is are was were has have will can may might would should could must does tends gets feels seems brings flows comes goes grows stays settles eases looks sounds works helps needs starts runs falls rises matters happens arrives returns lands holds carries makes takes asks".split(" "),
);
const opensOnVerb = (sentence: string, names: ReadonlySet<string>) => {
  const rest = sentence.trim().replace(STEP_LEAD_INS, "").replace(OPENING_CLAUSE, "").replace(STEP_LEAD_INS, "");
  const m = /^([A-Za-z']+)(?:[\s,]+([A-Za-z']+))?/.exec(rest);
  if (!m) return false;
  const word = m[1]!.toLowerCase();
  const next = m[2]?.toLowerCase();
  if (NOT_A_VERB.has(word) || NOUN_OPENERS.has(word) || CALENDAR_WORDS.has(word) || names.has(word)) return false;
  if (word.endsWith("ly") && !LY_VERBS.has(word)) return false;
  if (word.endsWith("ing") && !ING_VERBS.has(word)) return false;
  // a plural noun or a third-person verb ("Weekends get easier", "Tends to"), not "focus", "discuss" or "press"
  if (/[^su]s$/.test(word)) return false;
  return next === undefined || !SUBJECT_VERBS.has(next);
};
/**
 * EN-08: a step is something the reader does: one of its sentences opens on a verb ("Pick …", "If it gets loud, step outside").
 * `names`: the other person's label in the compatibility reading, which opens a description ("Mina tends to wait"), not a step.
 */
export const isStepEn = (text: string, names: readonly string[] = []) => {
  const labels = new Set(names.flatMap((n) => n.toLowerCase().split(/\s+/)).filter((w) => w !== ""));
  return sentencesEn(text).some((s) => opensOnVerb(s, labels));
};

const pillarLabel = (gz: string) => `${GLOSSARY.stems[gz.charAt(0)] ?? ""} ${GLOSSARY.branches[gz.charAt(1)] ?? ""} (${gz})`.trim();
const namesPillar = (text: string, gz: string) => toGlyphs(text).includes(gz);
/** A Ten God as the English facts word it, "Peer strength (Companion, 比肩)": its plain words, its term or its hanja. */
const tenGodNeedles = (label: string) => {
  const m = /^(.*?)\s*\(([^,()]+),\s*([^()]+)\)$/.exec(label);
  return m ? [m[1]!, m[2]!, m[3]!].filter((s) => s.trim() !== "") : [label];
};
const namesTenGod = (text: string, labels: readonly string[]) => labels.flatMap(tenGodNeedles).some((needle) => text.toLowerCase().includes(needle.toLowerCase()));

// ---- new year, task 6.5: the year as a whole, then each month as a theme to watch and a step to try ----

/** What the new-year checks read (prompts/intl/newyear.ts buildNewYearFactsIntl). Ten Gods as the English facts word them. */
export interface NewYearFactsIntl {
  /** the chart as of mid-2027, its allow-list widened by the twelve month pillars and the years 2026 to 2028 */
  facts: SajuFactsIntl;
  /** the 2027 pillar */
  annual: { gz: string; stemTenGod: string; branchTenGod: string };
  /** January's year pillar: 2026's, until the Start of Spring */
  january: { gz: string };
  /** January to December */
  months: ReadonlyArray<{ gz: string; stemTenGod: string; branchTenGod: string }>;
  /** the 10-year Luck Pillar 2027 sits in (mid-2027), and the one the chart moves into within 2027, if any */
  luck: { current: string | null; changeTo: string | null };
}

const AREA_KEYS = ["work", "money", "relations", "health"] as const;
/** KP-36: a luck pillar change said as a change. */
const CHANGE_WORD = /\b(?:moves?|moved|moving|turns?|turned|changes?|changed|enters?|entered|shifts?|shifted)\b/i;

/** Every new-year text: the saju content rules, KP-26, KP-27, KP-29 and the tells. */
function newYearProseIntl(texts: readonly string[], n: NewYearFactsIntl, out: string[]): void {
  newYearTextViolationsIntl(texts.join("\n"), n.facts, out);
  aiTellViolationsEn([...texts], out);
}

export function validateNewYearTeaserIntl(rawDraft: NewYearTeaserDraftIntl, n: NewYearFactsIntl): string[] {
  const out: string[] = [];
  const d = straightDraftIntl(rawDraft);
  premiumCommonViolationsIntl(d, [d.title, d.summary], out, profileTextIntl(n.facts));
  newYearTitleViolationsIntl(d.title, out);
  lengthViolationIntl("KP-33", "The preview", d.summary, LENGTHS.newyearTeaser, out);
  if (!namesPillar(d.summary, n.annual.gz)) out.push(hard("KP-33", `Name the 2027 pillar, ${pillarLabel(n.annual.gz)}, in the preview.`));
  newYearProseIntl([d.title, d.summary], n, out);
  return out;
}

export function validateNewYearPartAIntl(rawA: NewYearPartAIntl, n: NewYearFactsIntl): string[] {
  const out: string[] = [];
  const a = straightDraftIntl(rawA);
  const areas = AREA_KEYS.map((k) => a.areas[k].body);
  const texts = [a.title, a.overview.body, a.luck.body, ...areas];
  premiumCommonViolationsIntl(a, texts, out, profileTextIntl(n.facts));
  newYearTitleViolationsIntl(a.title, out);
  lengthViolationIntl("KP-34", "The overview", a.overview.body, LENGTHS.newyearOverview, out);
  lengthViolationIntl("KP-34", "The 10-year section", a.luck.body, LENGTHS.newyearLuck, out);
  AREA_KEYS.forEach((k) => lengthViolationIntl("KP-34", `The ${k} section`, a.areas[k].body, LENGTHS.newyearArea, out));
  if (!namesPillar(a.overview.body, n.annual.gz)) out.push(hard("KP-35", `Name the 2027 pillar, ${pillarLabel(n.annual.gz)}, in the overview.`));
  if (!namesTenGod(a.overview.body, [n.annual.stemTenGod, n.annual.branchTenGod])) {
    out.push(hard("KP-35", `Name one of the 2027 pillar's Ten Gods in the overview: ${n.annual.stemTenGod} or ${n.annual.branchTenGod}.`));
  }
  if (n.luck.current && !namesPillar(a.luck.body, n.luck.current)) out.push(hard("KP-36", `Name the 10-year Luck Pillar 2027 sits in, ${pillarLabel(n.luck.current)}, in the 10-year section.`));
  if (n.luck.changeTo && (!namesPillar(a.luck.body, n.luck.changeTo) || !CHANGE_WORD.test(a.luck.body))) {
    out.push(hard("KP-36", `The chart moves into the 10-year Luck Pillar ${pillarLabel(n.luck.changeTo)} within 2027: say so in the 10-year section, and how the two differ.`));
  }
  profileUseViolationsIntl(texts.join("\n"), n.facts, out);
  newYearProseIntl(texts, n, out);
  plainWordViolationsIntl(texts.slice(1), out);
  return out;
}

type NewYearMonthIntl = NewYearPartBIntl["firstHalf"][number];

/** KP-31, KP-32 and EN-08: six months in order, each a theme on its own month pillar and a step to try; January still 2026's year. */
function monthViolationsIntl(items: readonly NewYearMonthIntl[], n: NewYearFactsIntl, start: 0 | 6, out: string[]): void {
  if (items.length !== 6) out.push(hard("KP-31", `Write exactly six months, ${MONTH_LIST[start]} to ${MONTH_LIST[start + 5]}, in order (now ${items.length}).`));
  items.slice(0, 6).forEach((item, i) => {
    const m = n.months[start + i]!;
    const name = MONTH_LIST[start + i]!;
    lengthViolationIntl("KP-31", `${name}'s theme`, item.theme, LENGTHS.newyearMonthTheme, out);
    lengthViolationIntl("KP-31", `${name}'s step`, item.step, LENGTHS.newyearMonthStep, out);
    if (!namesPillar(item.theme, m.gz) && !namesTenGod(item.theme, [m.stemTenGod, m.branchTenGod])) {
      out.push(hard("KP-31", `${name}'s theme must name its month pillar, ${pillarLabel(m.gz)}, or one of its Ten Gods.`));
    }
    if (countWords(item.theme) === 0 || !isStepEn(item.step)) {
      out.push(hard("EN-08", `${name} needs a theme to watch and a step to try: one thing the reader does, opening on a verb ("Pick …", "Set aside …").`));
    }
  });
  if (start === 0 && items[0] && !namesPillar(items[0].theme, n.january.gz)) {
    out.push(hard("KP-32", `January's theme must say once that until the Start of Spring (立春) the year's pillar is still ${pillarLabel(n.january.gz)}.`));
  }
}

const monthTexts = (items: readonly NewYearMonthIntl[]) => items.flatMap((m) => [m.theme, m.step]);

export function validateNewYearPartBIntl(rawB: NewYearPartBIntl, n: NewYearFactsIntl): string[] {
  const out: string[] = [];
  const b = straightDraftIntl(rawB);
  const texts = monthTexts(b.firstHalf);
  premiumCommonViolationsIntl(b, texts, out, profileTextIntl(n.facts));
  monthViolationsIntl(b.firstHalf, n, 0, out);
  newYearProseIntl(texts, n, out);
  plainWordViolationsIntl(texts, out);
  return out;
}

export function validateNewYearPartCIntl(rawC: NewYearPartCIntl, n: NewYearFactsIntl): string[] {
  const out: string[] = [];
  const c = straightDraftIntl(rawC);
  const texts = [...monthTexts(c.secondHalf), c.closing.body, c.observation.body];
  premiumCommonViolationsIntl(c, [...texts, ...c.followUps], out, profileTextIntl(n.facts));
  monthViolationsIntl(c.secondHalf, n, 6, out);
  lengthViolationIntl("KP-37", "The closing", c.closing.body, LENGTHS.newyearClosing, out);
  lengthViolationIntl("KP-37", "The observation", c.observation.body, LENGTHS.newyearObservation, out);
  followUpViolationsIntl(c.followUps, out);
  newYearProseIntl([...texts, ...c.followUps], n, out);
  plainWordViolationsIntl(texts, out);
  return out;
}

// ---- compatibility, task 6.6: the two charts, then four themes for the year: where the two tend to clash and how to treat each other ----

/** What the compatibility checks read (prompts/intl/match.ts buildMatchFactsIntl): the content rules' facts and what the parts must name. */
export interface MatchReadingFactsIntl extends MatchFactsIntl {
  /** the two day stems, the reader's first */
  dayStems: readonly [string, string];
  /** the relations between the two day branches, as the facts name them ("Six Harmony (六合)", "Same glyph") */
  dayBranches: readonly string[];
  /** the reader's 10-year Luck Pillar now */
  luckNow: string | null;
}

const MATCH_PART_A = [
  ["dayMasters", "The Day Masters section"],
  ["elements", "The elements section"],
  ["pillars", "The day branches section"],
  ["luck", "The 10-year section"],
] as const;
/** The Korean four three-month bands, as four themes for the year (no months: owner decision 2). */
export const MATCH_THEME_COUNT = 4;

const stemLabel = (stem: string) => `${GLOSSARY.stems[stem] ?? stem} (${stem})`;
/** A stem by its hanja or its English name ("Yang Water (壬)", "Yang Water Dragon"). */
const namesStem = (text: string, stem: string) =>
  text.includes(stem) || (GLOSSARY.stems[stem] !== undefined && new RegExp(String.raw`\b${escapeRegex(GLOSSARY.stems[stem]!)}\b`).test(text));
/** A relation as the facts name it, by its words or its hanja: "Six Harmony (六合)" → Six Harmony, 六合; "Same glyph" as it is. */
const relationNeedles = (type: string) => [type.replace(/\s*\(.*$/, ""), ...[...type.matchAll(/\(([^()]+)\)/g)].map((m) => m[1]!)].filter((s) => s.trim() !== "");
const HAN = /[一-鿿]/;
const namesRelation = (text: string, types: readonly string[]) =>
  types.flatMap(relationNeedles).some((needle) => (HAN.test(needle) ? text.includes(needle) : new RegExp(String.raw`\b${escapeRegex(needle)}\b`, "i").test(text)));

/** Every compatibility text: the content rules (validateMatchTextIntl) and, outside the follow-ups, plain words before terms. */
function matchProseIntl(texts: readonly string[], extra: readonly string[], m: MatchReadingFactsIntl, out: string[]): void {
  out.push(...validateMatchTextIntl([...texts, ...extra], m));
  plainWordViolationsIntl(texts, out);
}

export function validateMatchTeaserIntl(rawDraft: MatchTeaserDraftIntl, m: MatchReadingFactsIntl): string[] {
  const out: string[] = [];
  const d = straightDraftIntl(rawDraft);
  lengthViolationIntl("KP-16", "The preview", d.summary, LENGTHS.matchTeaser, out);
  matchProseIntl([d.summary], [], m, out);
  return out;
}

/** KP-17 to KP-21: the four sections on the two charts, each naming what it reads. */
export function validateMatchPartAIntl(rawA: MatchPartAIntl, m: MatchReadingFactsIntl): string[] {
  const out: string[] = [];
  const a = straightDraftIntl(rawA);
  for (const [key, label] of MATCH_PART_A) lengthViolationIntl("KP-17", label, a[key].body, LENGTHS.matchSection, out);
  if (m.dayStems.some((stem) => !namesStem(a.dayMasters.body, stem))) {
    out.push(hard("KP-18", `The Day Masters section must name both Day Masters: ${stemLabel(m.dayStems[0])} and ${stemLabel(m.dayStems[1])}.`));
  }
  if (m.dayBranches.length && !namesRelation(a.pillars.body, m.dayBranches)) {
    out.push(hard("KP-19", `The day branches section must name the relation between the two day branches: ${m.dayBranches.join(", ")}.`));
  }
  if (m.luckNow && !namesPillar(a.luck.body, m.luckNow)) out.push(hard("KP-20", `Name the reader's 10-year Luck Pillar now, ${pillarLabel(m.luckNow)}, in the 10-year section.`));
  const texts = MATCH_PART_A.map(([key]) => a[key].body);
  if (m.concern && !EN.mentions(texts.join("\n"), m.concern, 0.3)) {
    out.push(soft("KP-21", "The reader's one-line concern does not show in the reading of the two charts. Choose a scene that touches it."));
  }
  matchProseIntl(texts, [], m, out);
  return out;
}

/** KP-23, KP-25 and EN-08: four themes, each where the two tend to clash and how to treat each other, then the sections on treating each other. */
export function validateMatchPartBIntl(rawB: MatchPartBIntl, m: MatchReadingFactsIntl): string[] {
  const out: string[] = [];
  const b = straightDraftIntl(rawB);
  if (b.themes.length !== MATCH_THEME_COUNT) out.push(hard("KP-23", `Write exactly ${MATCH_THEME_COUNT} themes for the year, in order (now ${b.themes.length}).`));
  b.themes.slice(0, MATCH_THEME_COUNT).forEach((theme, i) => {
    lengthViolationIntl("KP-23", `Theme ${i + 1}'s clash`, theme.clash, LENGTHS.matchClash, out);
    lengthViolationIntl("KP-23", `Theme ${i + 1}'s care`, theme.care, LENGTHS.matchCare, out);
    if (countWords(theme.clash) === 0 || !isStepEn(theme.care, [m.label])) {
      out.push(hard("EN-08", `Theme ${i + 1} needs where the two tend to clash and how to treat each other: one thing to try, opening on a verb ("Agree …", "Ask …").`));
    }
  });
  const sections = [
    ["The together section", b.together.body, LENGTHS.matchTogether],
    ["The avoid section", b.avoid.body, LENGTHS.matchTogether],
    ["The action section", b.action.body, LENGTHS.matchAction],
    ["The observation", b.observation.body, LENGTHS.matchObservation],
  ] as const;
  for (const [label, body, band] of sections) lengthViolationIntl("KP-25", label, body, band, out);
  for (const [label, body] of sections.slice(0, 2)) {
    if (!isStepEn(body, [m.label])) out.push(hard("EN-08", `${label} is about how to treat each other: give things to say or do, opening on a verb.`));
  }
  followUpViolationsIntl(b.followUps, out);
  const texts = [...b.themes.flatMap((t) => [t.clash, t.care]), b.together.body, b.avoid.body, b.action.body, b.observation.body];
  actionVarietyViolationsIntl([b.action.body, b.observation.body], out);
  matchProseIntl(texts, b.followUps, m, out);
  return out;
}

/** KP-38: an answer after the compatibility reading: the standard length and every compatibility content rule. */
export function validateMatchFollowUpIntl(rawAnswer: FollowUpAnswerIntl, m: MatchFactsIntl, question = ""): string[] {
  const out: string[] = [];
  const a = straightDraftIntl(rawAnswer);
  lengthViolationIntl("KP-38", "The answer", a.answer, LENGTHS.answer, out);
  out.push(...validateMatchTextIntl([a.answer], m, question));
  return out;
}
