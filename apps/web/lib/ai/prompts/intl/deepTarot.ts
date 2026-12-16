import "server-only";
import { kbText } from "@/lib/kb/i18n";
import type { DeepPartAIntl } from "../../schemasIntl";
import { cardLabelIntl, escapeRegex, type IntlCard } from "../../validateIntl";
import { INTL_CORE } from "./core";
import { FOLLOW_UP_FORMAT_EN } from "./followup";
import { LENGTHS, wordTarget, words } from "./lengths";
import { TAROT_RULES_EN, cardsBlockEn, spreadFactsEn, tarotHeadingsEn, templateBlockEn, userDataBlockEn, type TarotContextIntl } from "./tarot";

/**
 * The English ten-card deep tarot (plan 2026-12-07 task 6.7), from Korean prompts/deepTarot.ts: the tarot rules (TAROT_RULES_EN)
 * with the ten-card formats, in two parts as lib/premium/run.ts PART_COUNTS ("tarot-deep": 2): A writes the verdict and the ten
 * places; B reads them together (the crossing, two lines, the staff), the timing, one step and one sign. Both parts share the
 * template, the reader's words, the ten cards and the spread's facts (cached). What validatePremiumIntl.ts checks is said here in
 * plain words. Korean prompts/deepTarot.ts is not touched.
 */

const DEEP_FORMATS_EN = `# The ten-card reading
This reading lays ten cards in the ten places <template> lists and reads each through what its place asks. Here <task> is deep-teaser, deep-a, deep-b or followup.
- Never give this spread a traditional name; speak of its places only, each by what it asks ("the card for what's behind you"), never "across the ten places".
- In the ten-card reading, at most four sentences in the place sections and at most three in the part that reads the cards together make a card the speaker. This replaces the three-sentence rule above.
- Quote each chip the reader chose and their note once in the whole reading, in the one place it fits best.
- A scene names no weekday, month or clock time: write "the first hour of a working day", never "a Monday morning".

## deep-teaser (the free taste: the first place only)
- now.body: one complete paragraph of ${wordTarget(LENGTHS.deepTeaser)} on the first card only: its picture in one or two sentences, one of its picture facts nearly as written; what the first place asks; the reader's chip or note (quote at least one when they gave any); one small thing to try now. Nothing about the other places and no overall conclusion.

## deep-a (the ten places)
- verdict: one sentence of ${words(LENGTHS.verdict[1])} words or fewer: the condition under which a direction fits, the condition first ("A steadier pace fits best if you …"). For a "should I" question, say the condition under which going ahead fits; never a time to wait for.
- positions: every card of <cards> in order; copy each card's position and cardId exactly. body: ${wordTarget(LENGTHS.deepPosition)} a place: one of the card's picture facts nearly as written, near the start; then what the place asks (from <template>); then the reader's situation; then one step, one question or a short close. A maxim to close a place, once in the reading at most.
- The first place: a different picture fact and a different angle from the free taste the reader has already seen.
- Never open or close two places the same way; each place reads from its own angle.

## deep-b (reading the cards together)
- <earlier> holds the first sentence of each place already written: never repeat those sentences or their images; read what lies between the places.
- crossing.body: ${wordTarget(LENGTHS.deepCrossing)}: the first and second places as one scene. Name both cards, say whether the two pictures pull against each other or hold each other up, and what that tension looks like in the reader's situation.
- axes.vertical: ${wordTarget(LENGTHS.deepAxis)}: the third place (the foundation), the first and the fifth (what you hope for); name at least two of the three cards, and read the distance between what lies underneath and what the reader hopes for.
- axes.horizontal: ${wordTarget(LENGTHS.deepAxis)}: the fourth place (what's behind you), the first and the sixth (what's coming); name at least two of the three cards, read as a movement in time. Read the sixth place as what its picture shows now and what the reader can do with it, never a prediction.
- staff.body: ${wordTarget(LENGTHS.deepStaff)}: the seventh to the tenth places, read from the bottom up; name at least three of the four cards. Read the tenth as what its picture shows about where this goes if nothing changes, never a fixed ending, and say as a condition how a change in the seventh (the reader's own stance) could change it.
- timing.body: ${wordTarget(LENGTHS.deepTiming)}: within the period the reader chose, when and on what condition to move; no dates, days of the week or times of day.
- action.body: ${wordTarget(LENGTHS.deepAction)}: one small step the reader can take now, leaning on the picture of one of the ten cards.
- observation.body: ${wordTarget(LENGTHS.deepObservation)}: one sign the reader can notice for themselves within days or a few weeks: "notice whether …", never "… will happen".
- The timing, the action and the observation each open on a different verb, and "write it down" appears in one of them at most.
- followUps: one to three questions the reader might ask next, ${words(LENGTHS.followUp[1])} words or fewer each.

## followup on the ten-card reading
- As the followup format below, on the same ten cards: never draw a new one.`;

/** The English deep tarot system prompt: the common block, the tarot rules and the ten-card formats. Stable, so it caches. */
export const DEEP_TAROT_SYSTEM_EN = [INTL_CORE, TAROT_RULES_EN, `# Formats\n\n${DEEP_FORMATS_EN}\n\n${FOLLOW_UP_FORMAT_EN}`].join("\n\n");

// ---- headings (code-owned) ----

export interface DeepHeadingsEn {
  verdict: string;
  crossing: string;
  axes: string;
  vertical: string;
  horizontal: string;
  staff: string;
  timing: string;
  action: string;
  observation: string;
}

export function deepHeadingsEn(ctx: TarotContextIntl): DeepHeadingsEn {
  const h = tarotHeadingsEn(ctx);
  return {
    verdict: h.verdict,
    crossing: "You right now and what stands in the way",
    axes: "Two lines through the spread",
    vertical: "From the foundation to what you hope for",
    horizontal: "From what's behind you to what's coming",
    staff: "Your stance, your surroundings and where it leads",
    timing: h.timing,
    action: h.action,
    observation: h.observation,
  };
}

export function deepLockedTocEn(ctx: TarotContextIntl): string[] {
  const h = deepHeadingsEn(ctx);
  return [h.verdict, ...ctx.cards.map(cardLabelIntl), h.crossing, h.axes, h.staff, h.timing, h.action, h.observation];
}

const GENDERED = /\b(?:he|she|him|his|her|hers|himself|herself)\b/i;

/** The free preview's keyword, from the KB (no model call): the first English keyword with no gendered pronoun and no word off the topic. */
export function previewKeywordEn(card: IntlCard, ctx: Pick<TarotContextIntl, "bannedWords">): string {
  const offTopic = (phrase: string) => ctx.bannedWords.some((w) => new RegExp(String.raw`\b${escapeRegex(w)}\b`, "i").test(phrase));
  return kbText("en", card.cardId).keywords.find((k) => !GENDERED.test(k) && !offTopic(k)) ?? card.name;
}

// ---- user messages ----

/** The template, the reader's words, all ten cards and the spread's facts: the same for both parts (cached). */
export function deepSharedEn(ctx: TarotContextIntl): string {
  return [templateBlockEn(ctx), userDataBlockEn(ctx), cardsBlockEn(ctx), spreadFactsEn(ctx)].join("\n");
}

/** The free taste reads only the first card (cheap), but sees every place's name. */
export function deepTeaserPromptEn(ctx: TarotContextIntl): string {
  return ["<task>deep-teaser</task>", templateBlockEn(ctx), userDataBlockEn(ctx), cardsBlockEn({ ...ctx, cards: [ctx.cards[0]!] })].join("\n");
}

const firstSentence = (text: string) => text.trim().split(/(?<=[.?!])\s+/)[0] ?? text.trim();

/** Part 0 (the ten places) or 1 (reading them together), with part 0's first sentences by place and card. */
export function deepPartPromptEn(ctx: TarotContextIntl, index: number, prior: { a?: DeepPartAIntl }): string {
  if (index === 0) return "<task>deep-a</task>";
  const lines = (prior.a?.positions ?? []).map((p, i) => `${i + 1}. ${ctx.cards[i]?.position ?? p.position}, ${ctx.cards[i]?.name ?? p.cardId}: ${firstSentence(p.body)}`);
  return ["<task>deep-b</task>", `<earlier>\n${lines.join("\n")}\n</earlier>`].join("\n");
}
