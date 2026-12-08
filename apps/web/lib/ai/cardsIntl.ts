import "server-only";
import {
  PREMIUM_TEMPLATES, TOPICS_BY_WHO, cardAliasesIn, cardNameIn, positionLabel, topicLabel, topicQuestion, whenLabel, type DrawnCard, type TemplateId,
  type TopicDef, type When, type Who,
} from "@starlog/core";
import decisionEn from "@/lib/decision.en.generated.json";
import { kbCard, topicAngles, type KbCard, type ReversedMode, type TopicAngle } from "@/lib/kb";
import { kbText } from "@/lib/kb/i18n";
import data from "@/lib/kb/i18nStarlogEn.generated.json";
import { cleanUserTextEn } from "./prompts/intl/followup";
import type { TarotContextIntl } from "./prompts/intl/tarot";
import { escapeRegex, type IntlCard } from "./validateIntl";

/**
 * The Starlog deck's picture in English (scripts/build-kb-starlog-en.mjs from content/kb/i18n/en `starlog`), chosen as
 * lib/kb kbForDeck chooses the Korean one: the Korean imagery.decks.starlog facts by id and in order, their misdescriptions,
 * and the English glosses of the facts that picture shows, the ones rewritten for the Starlog picture first.
 */
interface StarlogEn {
  facts: Array<{ id: string; text: string }>;
  misdescriptions: Array<{ wrong: string; regex: string }>;
  glosses: Record<string, string>;
}

const STARLOG_EN = data as unknown as Record<string, StarlogEn>;
const NOW_ORACLE = decisionEn as unknown as Record<string, Partial<Record<IntlCard["orientation"], { whyStarlog?: string }>>>;

const nonBlank = (t: string | undefined): t is string => Boolean(t?.trim());

const own = (cardId: string): StarlogEn => {
  const card = STARLOG_EN[cardId];
  if (!card) throw new Error(`No Starlog English picture for ${cardId}`);
  return card;
};

/** What each picture fact stands for (Korean symbolReadings), by fact id: only the facts the Starlog picture shows. */
export const starlogGlossesEn = (cardId: string): Readonly<Record<string, string>> => own(cardId).glosses;

/** A drawn card as the English prompts and validators read it. A reversed card without a mode reads the card's default mode. */
export function starlogCardEn(position: string, cardId: string, orientation: IntlCard["orientation"] = "upright", mode?: ReversedMode): IntlCard {
  const card = own(cardId);
  const reversedMode = mode ?? kbCard(cardId).reversedModes.default;
  const why = NOW_ORACLE[cardId];
  const text = kbText("en", cardId);
  return {
    position,
    cardId,
    orientation,
    name: cardNameIn(cardId, "en"),
    aliases: cardAliasesIn(cardId, "en"),
    facts: card.facts,
    misdescriptions: card.misdescriptions,
    reversedGloss: orientation === "reversed" ? text.reversedGloss[reversedMode] ?? "" : "",
    pictureNotes: [why?.upright?.whyStarlog, why?.reversed?.whyStarlog].filter(nonBlank),
    kbLines: [...text.keywords, ...Object.values(card.glosses), ...Object.values(text.reversedGloss)].filter(nonBlank),
  };
}

// ---- the tarot context of an English request (Korean prompts/tarot.ts buildTarotContext) ----

/** The request's own words: the English pages offer no typed topic, who or period, so those of the Korean TarotInput are not read. */
export interface TarotRequestEn {
  topicId: string;
  whoId?: Who;
  whenId?: When;
  question?: string;
  conditions?: ReadonlyArray<{ label: string; value: string }>;
  note?: string;
}

const RELATIONAL_TEMPLATES: readonly TemplateId[] = ["relationship-contact", "relationship"];
const isPremiumSpread = (templateId: TemplateId) => (PREMIUM_TEMPLATES as readonly string[]).includes(templateId);
/** The goal chips' label, and the goals that let the other person go: Korean LET_GO_GOALS as packages/core en.json words them. */
const GOAL_LABEL_EN = "Where you want to go";
export const LET_GO_GOALS_EN: readonly string[] = ["Let my feelings go", "Let it go", "Give it time"];
/**
 * Relationship words a catalog topic off love must not drift into (Korean ROMANCE_WORDS, KV-26), unless the reader used them.
 * The Korean contact words (reaching out, a reply) have no English twin that is not an everyday work word, so none is listed.
 * Each Korean word has its English forms (review vf2 M4), in their love sense only (review vf3 A3): getting back together, a
 * crush on someone ("crush on", "your crush"), flirting with someone ("flirt with", not "flirting with the idea", validateIntl.ts
 * KV-26), confessing one's feelings or love, a lover, a boyfriend or girlfriend, a breakup, breaking up with someone, dating and a
 * love life, going on a date, a first date and a date night. A form that is also an everyday work phrase stays out ("a date" or
 * "on a date" for the handover, "the year-end crush of deadlines", "confess to your manager", "break up" the report, a "reunion"
 * of the team, a "partner"), and so do "romance" and "romantic", which the English KB uses for the Korean "nangman" (Knight of
 * Cups: "a romantic attitude") that the Korean list leaves in; "ex" does not take an ex- compound ("ex-boss", KV-26).
 */
export const ROMANCE_WORDS_EN: readonly string[] = [
  "ex", "get back together", "getting back together", "crush on", "your crush", "flirt with", "flirts with", "flirting with",
  "confess your feelings", "confess your love", "confession of love", "love confession", "lover", "lovers",
  "boyfriend", "girlfriend", "sweetheart", "breakup", "breakups", "break up with", "broke up with", "breaking up with",
  "dating", "love life", "date night", "first date", "go on a date", "going on a date", "went on a date",
];

/** The catalog topic of a request (Korean resolveTopic): the template disambiguates a topic id that repeats across `who`. */
function resolveTopicEn(templateId: TemplateId, topicId: string, whoId?: Who): { topic: TopicDef; who: Who } | null {
  for (const who of whoId ? [whoId] : (Object.keys(TOPICS_BY_WHO) as Who[])) {
    const topic = TOPICS_BY_WHO[who]?.find((t) => t.id === topicId && (t.template === templateId || isPremiumSpread(templateId)));
    if (topic) return { topic, who };
  }
  return null;
}

/** Korean chooseReversedMode by the English position: the first move reads blocked, the heart inward, else the card's default. */
function reversedModeEn(kb: KbCard, position: string): ReversedMode {
  const allowed = kb.reversedModes.allowed;
  if (position === "If you move first" && allowed.includes("blocked")) return "blocked";
  if (position === "My heart" && allowed.includes("internalized")) return "internalized";
  return kb.reversedModes.default;
}

/** A word as a word, not the head of a hyphened compound ("ex" is not in "ex-boss"), as KV-26 reads it. */
const mentionsWordEn = (text: string, word: string) => new RegExp(String.raw`\b${escapeRegex(word)}\b(?!-\w)`, "i").test(text);

/**
 * The English tarot context of a request, built as Korean buildTarotContext builds its own: the catalog question when the topic,
 * who and period are known (the reader's question otherwise), the topic's label, the cleaned chips and note, the relationship
 * frame of the spread (a premium spread reads with its topic's), the let-go goal, the words to leave out, and the Starlog cards
 * at their English positions, each reversed card in the mode the server picks.
 */
export function buildTarotContextEn(templateId: TemplateId, drawn: readonly DrawnCard[], input: TarotRequestEn | null): TarotContextIntl {
  const resolved = input ? resolveTopicEn(templateId, input.topicId, input.whoId) : null;
  const topic = resolved?.topic ?? null;
  const who = resolved?.who ?? null;
  const when = input?.whenId ?? null;
  let question = cleanUserTextEn(input?.question ?? "");
  if (topic && who && when && (!topic.whens || topic.whens.includes(when))) question = topicQuestion("en", who, topic).replace("{when}", whenLabel("en", when));
  const conditions = (input?.conditions ?? []).map((c) => ({ label: cleanUserTextEn(c.label), value: cleanUserTextEn(c.value) })).filter((c) => c.label && c.value);
  const note = cleanUserTextEn(input?.note ?? "");
  const angles: TopicAngle[] = who && topic ? topicAngles(who, topic.id) : ["self"];
  const frame: TemplateId = isPremiumSpread(templateId) ? (topic?.template as TemplateId | undefined) ?? "self-flow" : templateId;
  const relational = RELATIONAL_TEMPLATES.includes(frame);
  const userText = [question, ...conditions.map((c) => c.value), note].join(" ");
  const bannedWords = relational || frame === "daily" || angles.includes("love") ? [] : ROMANCE_WORDS_EN.filter((w) => !mentionsWordEn(userText, w));
  return {
    templateId,
    topic: who && topic ? topicLabel("en", who, topic) : "",
    when,
    question,
    conditions,
    note,
    relational,
    letGo: relational && conditions.some((c) => c.label === GOAL_LABEL_EN && LET_GO_GOALS_EN.includes(c.value)),
    bannedWords,
    cards: drawn.map((card) => {
      const position = positionLabel("en", card.position);
      return starlogCardEn(position, card.cardId, card.orientation, card.orientation === "reversed" ? reversedModeEn(kbCard(card.cardId), position) : undefined);
    }),
  };
}
