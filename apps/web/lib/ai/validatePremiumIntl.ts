import { BRANCHES, STEMS, sajuGlossary } from "@starlog/core";
import { PROFILES } from "./locale";
import { LENGTHS, wordBand, words } from "./prompts/intl/lengths";
import type {
  DeepPartAIntl, DeepPartBIntl, DeepTeaserDraftIntl, FollowUpAnswerIntl, MatchPartAIntl, MatchPartBIntl, MatchTeaserDraftIntl, NewYearPartAIntl, NewYearPartBIntl,
  NewYearPartCIntl, NewYearTeaserDraftIntl,
} from "./schemasIntl";
import {
  HEDGE_EN, HOLIDAYS_EN, MONTHS, actionVarietyViolationsIntl, aiTellViolationsEn, cardIdentityViolationsIntl, cardLabelIntl, cardSectionViolationsIntl, cardSubjectCountIntl,
  chosenChipsIntl, commonTarotViolationsIntl, countWords, escapeRegex, followUpViolationsIntl, hard, inputRepeatViolationsIntl, inputUseViolationsIntl,
  inventedAmountViolationsIntl, lengthViolationIntl, modelNameViolationsIntl, quotedInputsIntl, sentencesEn, sharedMisdescriptionViolationsIntl, soft,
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
  inputRepeatViolationsIntl(body, quotedInputsIntl(ctx), out, ctx.cards);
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
  inputRepeatViolationsIntl(text, quotedInputsIntl(ctx), out, ctx.cards);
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
  sharedMisdescriptionViolationsIntl(text, ctx.cards, out);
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
 * gathering, and "see each other again" is a reunion only between partners (ROMANTIC_REUNION; review M1). Review vf3 D14 added
 * something that "ends with a proposal" or a wedding; "a proposal for the budget" is work.
 */
const MATCH_ENDINGS =
  /\bdivorc\w*|(?<!\b(?:family|class|school|college|team|holiday)\s)\breunion\b|\breunit\w*|\bget(?:ting)?\s+back\s+together\b|\b(?:will|'ll|should|could|may|might|going\s+to)\s+(?:get\s+)?marr(?:y|ied)\b|\bmarriage\s+(?:timing|luck|prospects?|is\s+(?:likely|unlikely|coming|ahead))\b|\b(?:when|whether)\s+(?:you(?:'ll|\s+will)?\s+)?(?:get\s+)?marr(?:y|ied)\b|\bbreak(?:s|ing)?\s+up\b(?=\s*(?:[.!?;,]|$)|\s+(?:with|over|for\s+good|soon|eventually|again|and|or|before|after|by|in|this|next)\b)|\bbreakups?\b|\bsplit(?:ting)?\s+up\b|\bpart(?:ing)?\s+ways\b|\b(?:the|this|your)\s+(?:relationship|bond|connection|friendship)\s+(?:ends|is\s+over|will\s+end|is\s+ending)\b|\bsettl(?:e|es|ing)\s+down\s+(?:with|together)\b|\b(?:ends|ended|will\s+end|is\s+going\s+to\s+end)\s+(?:with|in)\s+(?:an?\s+)?(?:(?:marriage\s+)?proposal(?!\s+(?:for|of|to|about|on)\b)|engagement|wedding|marriage)\b/i;
const ROMANTIC_REUNION = /\bsee\s+each\s+other\s+again\b|\bfind\s+(?:your|their)\s+way\s+back\s+to\s+each\s+other\b/i;
/**
 * KP-08: a compatibility verdict or score, declined or not; review H3 widened it from fixed phrases to the pair, or the bond, with a
 * judging word ("a weak bond", "a great team", "doomed", "fit together beautifully", "nothing can come between you").
 */
const MATCH_VERDICT =
  /\bcompatibility\s+(?:score|rating|index|percentage|level)\b|\bsoul\s?mates?\b|\bmatch\s+made\s+in\s+heaven\b|\bperfect\s+(?:match|pair|fit)\b|\bmade\s+for\s+each\s+other\b|\bnatural\s+enem(?:y|ies)\b|\b(?:you\s+two|the\s+two\s+of\s+you|you\s+both)\s+(?:are|aren't|are\s+not)\s+(?:(?:so|very|really|not)\s+)?(?:well[- ]matched|compatible|incompatible|a\s+(?:good|bad|great|poor)\s+match|(?:well\s+)?suited)\b|\b(?:good|bad|great|poor)\s+match\b|\b(?:a|an)\s+(?:(?:very|really|truly|so|rather|fairly|quite|pretty)\s+)?(?:great|good|strong|weak|poor|bad|perfect|ideal|natural|difficult|hard|easy|tough|rocky|solid|lucky|unlucky|doomed|fragile|unbreakable|rare|terrible|uneven|mismatched|textbook|dream|storybook)\s+(?:bond|match|team|pair|pairing|combination|couple|duo|partnership|friendship|connection)\b|\bas\s+(?:good|great|strong|natural|perfect|close|bad|poor|rocky)\s+(?:a|an)\s+(?:match|pair|fit|team|couple|pairing|combination|duo)\s+as\b|\b(?:doomed|ill[- ]fated|star[- ]crossed|fated\s+to|destined\s+(?:to|for)|meant\s+to\s+be|meant\s+for\s+each\s+other|written\s+in\s+the\s+stars)\b|\bnothing\s+(?:can|could|will)\s+(?:ever\s+)?come\s+between\s+you\b|\b(?:fit|go|work|click|mesh|gel|belong)\s+together\s+(?:beautifully|perfectly|naturally|effortlessly|so\s+well|really\s+well|well|badly|poorly)\b|\b(?:your|the|two)\s+charts\s+(?:fit|match|clash|mesh|click|gel)\s+(?:beautifully|perfectly|naturally|badly|poorly|well|terribly|hard)\b/i;
/** KP-08 (review H3): the bond's outcome told ("This friendship lasts a lifetime"), unless a condition carries it ("Once …, your bond grows"). */
const BOND_OUTCOME = new RegExp(
  String.raw`\b(?:this|your|the)\s+(?:bond|friendship|relationship|connection|partnership|pairing)\s+(?:(?:will|is\s+going\s+to|is\s+set\s+to|is\s+bound\s+to)\s+)?(?:lasts?|deepens?|grows?\s+(?:stronger|deeper|closer|weaker|apart|cold)|strengthens?|weakens?|fades?|survives?|thrives?|flourish(?:es)?|endures?|holds?\s+(?:strong|up|firm)|goes?\s+the\s+distance|stands?\s+the\s+test)\b|\b(?:you\s+two|the\s+two\s+of\s+you|you\s+both)\s+(?:will\s+)?(?:grow|drift)\s+(?:closer|apart)\b` +
    // review vf3 D14: "This friendship is built to last", "The spark between you never really goes out"
    String.raw`|\b(?:this|your|the)\s+(?:bond|friendship|relationship|connection|partnership|pairing)\s+(?:is|was|'s)\s+(?:(?:clearly|really|truly)\s+)?(?:built|made|meant)\s+to\s+last\b` +
    String.raw`|\b(?:the|this|your)\s+(?:spark|flame|fire|chemistry)\s+(?:between\s+(?:you(?:\s+two)?|the\s+two\s+of\s+you)\s+)?(?:never|won't|will\s+never)\s+(?:really\s+|quite\s+|fully\s+)?(?:go(?:es)?\s+out|dies?(?:\s+out|\s+down)?|fades?(?:\s+away)?|burns?\s+out)\b`,
  "i",
);
const CONDITION_EN = /\b(?:if|when|whenever|once|as\s+long\s+as|the\s+more|each\s+time|every\s+time|provided|unless)\b/i;
/** How two charts or two people are said to fit ("line up so well", "badly matched"; vf2 H1). */
const FIT_EVAL = String.raw`(?:(?:so|very|really|truly|incredibly|remarkably)\s+)?(?:well|badly|poorly|beautifully|perfectly|naturally|nicely|easily|effortlessly|terribly|wonderfully|smoothly|seamlessly|harmoniously)`;
/** What a pair is, makes or has when it is judged: a fit, a team, a couple, chemistry, right for each other (vf2 H1). */
const PAIR_JUDGED = String.raw`(?:fit|match|team|couple|pair|pairing|duo|combination|chemistry|spark|(?:right|wrong|meant|good|bad|made|perfect)\s+for\s+each\s+other|(?:well\s+|badly\s+|poorly\s+|ill\s+)?(?:suited|matched)|compatible|incompatible)\b(?!\s+of\b)`;
/** Words between the verb and the judged noun; a preposition or a clause word ends the phrase ("make a plan as a team" is no verdict). */
const ANY_DRESS = String.raw`(?:(?!(?:as|with|on|in|for|of|to|at|by|than|and|but|or|when|if|that|who|which|because)\b)[\w'-]+,?\s+){0,4}?`;
/**
 * KP-08 by structure (review vf2 H1): the two people as the subject, then are, make or have, then any dressing, then a fit, a team,
 * a couple, chemistry or being right for each other; the other person as "the right person for you"; the two charts fitting
 * "so well"; a pairing "one of the hardest"; few pairs "as natural as the two of you", or the two "better than most couples";
 * any "high-compatibility".
 */
const otherOf = (label: string) => String.raw`(?:${label ? `${escapeRegex(label)}|` : ""}they|your\s+partner|the\s+other\s+person)`;
const pairOf = (label: string) =>
  String.raw`(?:you\s+two|the\s+two\s+of\s+you|you\s+both|both\s+of\s+you|together\s+you|the\s+pair\s+of\s+you|you\s+and\s+${otherOf(label)}|${otherOf(label)}\s+and\s+you)`;
const pairVerdict = (label: string) => {
  const other = otherOf(label);
  const pair = pairOf(label);
  const charts = String.raw`\b(?:your|the|two|both|these|their)\s+(?:two\s+)?(?:charts|elements|day\s+masters|energies|natures|temperaments|signs|pillars)\s+`;
  const pairNoun = String.raw`\b(?:this|your|the)\s+(?:pairing|pair|match|combination|bond|relationship|friendship|partnership|connection|couple|duo)\s+`;
  return new RegExp(
    [
      String.raw`\b${pair}\s+(?:(?:will|would|could|might|may|can)\s+)?(?:are|'re|aren't|are\s+not|be|make|made|have|'ve|seem|look|feel)\s+(?:like\s+)?${ANY_DRESS}${PAIR_JUDGED}`,
      String.raw`\b${other}\s+(?:is|'s|isn't|is\s+not|seems?|will\s+be)\s+(?:not\s+)?(?:(?:the|a|an|your)\s+)?(?:[\w'-]+\s+){0,2}?(?:right|wrong|perfect|ideal|best|only|true)\s+(?:(?:person|one|match|partner|fit|choice|friend)\s+)?for\s+you\b`,
      String.raw`\b(?:is|'s)\s+the\s+one\s+(?:for\s+you\b|you(?:'ll|\s+will|\s+are\s+(?:going|meant)|'re\s+(?:going|meant))\b)`,
      String.raw`${charts}(?:(?:are|seem|look)\s+)?${FIT_EVAL}\s+(?:matched|suited|aligned|fitted|paired)\b|${charts}(?:fit|match|clash|mesh|click|gel|line\s+up|align|complement)(?:\s+(?:each\s+other|together))?\s+${FIT_EVAL}\b`,
      // a condition after it makes it advice ("runs smoothly when one of you owns the calendar"; review vf3 A6)
      String.raw`${pairNoun}(?:works?|fits?|clicks?|flows?|runs?|goes?|gels?|meshes?|holds?\s+up)\s+${FIT_EVAL}\b(?!,?\s+(?:when|whenever|if|once|as\s+long\s+as|provided)\b)`,
      // review vf3 D14: the pair "made to be friends", "the real deal", bringing out "the best in each other", that "just work(s)";
      // the other person "a keeper" or "exactly the kind of friend you need"
      String.raw`\b${pair}\s+(?:were|are|'re)\s+(?:(?:just|simply|clearly|truly)\s+)?(?:made|meant|born|built)\s+to\s+be\s+(?:friends|together|partners|a\s+(?:team|pair|couple))\b`,
      // review vf4 C1: "You two are meant to last", "You and Mina belong together"
      String.raw`\b${pair}\s+(?:(?:were|are|'re)\s+(?:(?:just|simply|clearly|truly|really)\s+)?(?:made|meant|built|bound|destined)\s+to\s+(?:last|go\s+the\s+distance|stay\s+together)|(?:(?:really|truly|just|simply|clearly)\s+)?belong\s+together)\b`,
      String.raw`\b(?:${pair}|${other})\s+(?:are|'re|is|'s)\s+(?:(?:definitely|truly|clearly|really)\s+)?the\s+real\s+deal\b|${pairNoun}is\s+the\s+real\s+deal\b`,
      String.raw`\b${pair}\s+(?:(?:really|truly|always|just)\s+)?bring\s+out\s+the\s+(?:best|worst)\s+in\s+each\s+other\b`,
      String.raw`\b${pair}\s+(?:just|simply|really|truly|somehow)\s+work(?:\s+together)?(?=\s*(?:[.!;,]|$))`,
      String.raw`\b${other}\s+(?:is|'s)\s+(?:(?:definitely|truly|clearly|really)\s+)?(?:such\s+)?a\s+(?:real\s+|true\s+|total\s+)?keeper\b`,
      String.raw`\b${other}\s+(?:is|'s)\s+(?:exactly|just|precisely)\s+(?:the\s+)?(?:kind|sort|type)\s+of\s+(?:friend|partner|person|company|match)\s+you\s+(?:need|want|deserve|were\s+looking\s+for)\b`,
      String.raw`\b(?:few|no|not\s+many|hardly\s+any)\s+(?:other\s+)?(?:pairs|couples|people|friends|duos|matches|pairings|two\s+people)\b[^.!?]{0,40}?\bas\s+\w+\s+as\s+${pair}`,
      // the pair set against other pairs ("Mina and you click better than most pairs do"; the executor's re-measure)
      String.raw`\b${pair}\s+(?:[\w'-]+\s+){0,5}?(?:than|unlike)\s+(?:most|other|many|any|the\s+average|the\s+rest\s+of)\s+(?:other\s+)?(?:pairs|couples|duos|friends|friendships|partnerships|relationships|matches|pairings|two\s+people)\b`,
      String.raw`\b(?:one\s+of\s+the|the)\s+(?:\w+est|best|worst|most\s+\w+|least\s+\w+)\s+(?:pairings?|pairs?|matches|match|combinations?|couples?|duos?|partnerships?)\b(?!\s+of\b)`,
      String.raw`\b\w+-compatibility\b|\b(?:high|low|great|good|poor|strong|weak|real|natural|rare|deep|perfect)\s+compatibility\b`,
    ].join("|"),
    "i",
  );
};
/** KP-08 (vf2 H1): the bond's future told ("This relationship has no future"; "the friendship cools off for good"). */
const BOND_FUTURE =
  /\b(?:this|your|the)\s+(?:bond|friendship|relationship|connection|partnership|pairing|match)\s+(?:(?:will|is\s+going\s+to)\s+)?(?:has|have)\s+(?:no|a|an)\s+(?:\w+\s+)?(?:future|chance|shot)\b|\b(?:you\s+two|the\s+two\s+of\s+you|you\s+both)\s+(?:have|'ve\s+got)\s+(?:no|a|an)\s+(?:\w+\s+)?future\b|\b(?:this|your|the)\s+(?:bond|friendship|relationship|connection|partnership)\s+(?:(?:will|is\s+going\s+to)\s+)?(?:cools?\s+(?:off|down)|fizzles?\s+out|falls?\s+apart|dies?\s+(?:out|down)|drifts?|runs?\s+its\s+course|crumbles?|sours?|ends?)\b/i;
/**
 * The other person's move told as what happens ("Eventually Mina drifts away"); a habit or a condition is not one (vf2 H1). Only
 * a move that ends somewhere counts (review vf3 A6): "warms up to new plans slowly", "opens up more easily on a walk" and "comes
 * back tired" describe a habit. The pair's own outcome counts too (review vf3 D14): "stay close for decades", "come out closer".
 */
const partnerMove = (label: string) =>
  new RegExp(
    [
      String.raw`\b${otherOf(label)}\s+(?:(?:eventually|finally|ultimately|soon|slowly|gradually|simply)\s+)?(?:drifts?\s+(?:away|apart|off)|pulls?\s+(?:away|apart)|walks?\s+(?:away|off|out)|moves?\s+on|grows?\s+(?:apart|closer|cold|distant)|comes?\s+(?:back\s+to\s+you|around(?:\s+to\s+you|\s+in\s+the\s+end|\s+eventually|(?=\s*(?:[.!;,]|$))))|falls?\s+(?:in|out\s+of)\s+love|falls?\s+for\s+you|cools?\s+(?:off|on\s+you|toward\s+you)|warms?\s+(?:up\s+)?(?:to|toward)\s+you|opens?\s+up\s+to\s+you|softens?\s+(?:to|toward)\s+you|turns?\s+(?:cold|away\s+from\s+you|against\s+you))\b`,
      String.raw`\b${pairOf(label)}\s+(?:will\s+)?(?:stay|remain|stick)\s+(?:close|together|friends|in\s+touch)\s+for\s+(?:decades|years|life|a\s+lifetime|good|the\s+long\s+haul)\b`,
      // review vf4 C2: the named person and the modal ("Mina will come back"); a question or a wish about it is no move
      ...(label ? [String.raw`(?<!\b(?:what|how|whether|if|why|when|where|which|ask|asks|asking|hope|hoping|wish|wonder|wondering|unless|until|once)\s+)\b${escapeRegex(label)}\s+(?:will|'ll|is\s+going\s+to|is\s+about\s+to)\s+(?!be\s+(?:able|glad|happy)\b)(?:(?:eventually|finally|soon|surely|definitely|probably|likely|still|always|never|not|one\s+day)\s+)*[a-z]+\b`] : []),
      String.raw`(?<!\b(?:help|helps|let|lets|can|could|may|might|to)\s+)\b${pairOf(label)}\s+(?:will\s+)?(?:come|emerge)\s+out\s+(?:of\s+(?:it|this)\s+)?(?:closer|stronger)\b`,
    ].join("|"),
    "i",
  );
const HABIT_EN = /\b(?:tends?|usually|often|sometimes|always|typically|generally|rarely|seldom)\b/i;
/**
 * KP-10 by structure (review vf2 H1): the other person right before a feeling, a want or a belief, stated plainly ("Mina feels
 * taken for granted", "Sam trusts you completely", "Mina is secretly hoping"). Asked or wondered about ("ask them what they need",
 * "whether they feel the same") is not stated; a hedge anywhere in the sentence makes it a possibility.
 */
// a liking for a way of doing things is temperament ("Mina likes to know the plan a day ahead"; the executor's re-measure). Review
// vf4 B3: so is any preference (wants, needs, values, likes, loves, enjoys, prefers, minds, hates …) unless what it takes, before
// the clause's next joint, is the reader or the bond: "Sam values quiet mornings, so …" and "Mina wants details before saying yes"
// pass, as match.ts asks for temperament; "Sam values you", "Mina wants more time with you", "Mina no longer wants this
// friendship" are feelings. A hidden state ("secretly", "deeply", "still" …) makes any preference one (partnerFeeling).
const ABOUT_YOU = String.raw`(?=(?:\s+(?!(?:before|after|when|whenever|while|if|so|because|since|until|unless|and|but|or|than|though|although)\b)[\w'’-]+){0,5}?\s+(?:you|your|yours|yourself|us|(?:friendship|relationship|bond|connection|marriage|romance)s?)\b(?![\w'’-]))`;
const PREFERENCE = String.raw`(?:wants?|wanted|needs?|needed|values?|valued|appreciates?|appreciated|likes?|liked|loves?|loved|adores?|enjoys?|enjoyed|prefers?|preferred|minds?|hates?|hated|dislikes?)\b`;
const PREFERENCE_BASE = String.raw`(?:want|need|value|appreciate|like|love|enjoy|prefer|mind)s?\b`;
const HIDDEN_STATE = String.raw`(?:secretly|deeply|still|truly|quietly|obviously|clearly|definitely|honestly)`;
const PSYCH = String.raw`(?:(?:feels?|felt|wish(?:es)?|wished|hopes?|hoped|longs?|longed|craves?|trusts?|trusted|distrusts?|resents?|resented|misses|missed|fears?|dreads?|worr(?:y|ies|ied)|regrets?|envies|blames?|forgives?|admires?|respects?|cares?|expects?|believes?|thinks?|assumes?|suspects?|wonders?|doubts?)\b|${PREFERENCE}${ABOUT_YOU}|finds\s+you\b|sees\s+you\s+as\b)`;
const PSYCH_NOT = String.raw`(?:doesn't|does\s+not|didn't|did\s+not|never|no\s+longer)\s+(?:really\s+|fully\s+|quite\s+)?(?:(?:feel|wish|trust|care|believe|think|respect|forgive)s?\b|miss(?:es)?\b|${PREFERENCE_BASE}${ABOUT_YOU})`;
const PSYCH_BE = String.raw`(?:is|'s|was|isn't|is\s+not)\s+(?:(?:secretly|really|quietly|deeply|still|already|always|clearly|so|very|a\s+(?:bit|little)|getting|growing)\s+)*(?:(?:hoping|wishing|longing|craving|dreaming|waiting|wanting|missing|worrying|regretting|feeling|dying|aching|hurting|grieving|suffering)\b|(?:tired|sick|weary|fond|proud|scared|afraid|jealous|envious|crazy|mad|wild|hurt|upset|happy|unhappy|content|lonely|insecure|resentful|bitter|frustrated|annoyed|disappointed|smitten|attached|devoted|hooked|heartbroken|in\s+love|head\s+over\s+heels)\b)`;
/**
 * A relative clause ("the quiet time they need") and a time or condition clause ("once they feel safe") state no feeling (review
 * vf3 A6), nor a denial such as "not anything Mina feels" (pilot 2026-12-14). Review vf3 D14 added the plain structures of a
 * stated want, view or hurt: "What Sam really wants is …", "To Mina, your lateness feels like …", "Mina takes your silence
 * personally", "It bothers Mina when …", "Sam's heart is set on …".
 */
const partnerFeeling = (label: string) => {
  const other = otherOf(label);
  return new RegExp(
    [
      String.raw`(?<!\b(?:what|how|whether|if|why|when|where|which|whatever|ask|asks|asking|notice|noticing|see|check|learn|say|says|said|tell|tells|told|know|once|until|till|unless|whenever|as\s+soon\s+as)\s+)(?<!\b(?:the|a|an|any|some|every|whatever|all)\s+(?:[a-z]+\s+){0,2})(?!(?<=\bnot\s+anything\s+)${other}\s+feels\s+or\s+does\b)\b${other}\s+(?:(?:secretly|really|quietly|deeply|still|already|clearly|definitely|obviously|probably|truly|honestly|completely|just|also|always|never)\s+)*(?:${PSYCH}|${PSYCH_NOT}|${PSYCH_BE}|(?<=\b${HIDDEN_STATE}\s+)${PREFERENCE})`,
      String.raw`\bwhat\s+${other}\s+(?:(?:really|truly|most|secretly|actually|deeply)\s+)?(?:wants|needs|craves|longs\s+for|hopes\s+for|misses|fears|values)\s+(?:(?:most|more\s+than\s+anything)\s+)?is\b(?!\s+(?:worth|up\s+to|unclear|not\s+clear|hard\s+to|a\s+question|something\s+(?:to|only)|for\s+\w+\s+to|best\s+(?:asked|heard))\b)`,
      String.raw`\bto\s+${other},\s+(?:your|the|this|that|a|an|every|each|any)\s+(?:[\w'-]+\s+){0,3}?(?:feels?|seems?|looks?|reads?|sounds?|comes\s+across)\s+(?:like|as)\b`,
      String.raw`\b${other}\s+(?:(?:really|probably|clearly|secretly|quietly)\s+)?takes?\s+your\s+(?:[\w'-]+\s+){0,3}?personally\b`,
      String.raw`\bit\s+(?:(?:really|quietly|secretly|deeply)\s+)?(?:bothers|hurts|upsets|annoys|frustrates|stings|wounds|irritates|pains|worries|scares|saddens)\s+${other}\b(?!')`,
      String.raw`\b${other}'s\s+heart\s+is\s+(?:(?:really|truly|already|still)\s+)?(?:set|fixed|bent)\s+on\b|\b${other}\s+has\s+(?:their|his|her)\s+heart\s+set\s+on\b|\b${other}'s\s+heart\s+(?:(?:still|really|truly)\s+)?belongs\s+to\s+you\b`,
    ].join("|"),
    "i",
  );
};
/** KP-10: a feeling of the other person stated as a fact. */
const FEELING =
  /\b(?:loves?|likes?|hates?|misses|miss|wants?|regrets?|resents?)\s+(?:you|being\s+with\s+you|spending\s+time\s+with\s+you)\b|\b(?:is|are|'s|'re)\s+(?:(?:still|really|secretly)\s+)?(?:into\s+you|attracted\s+to\s+you|interested\s+in\s+you|waiting\s+for\s+you|over\s+you|in\s+love)\b|\bhas\s+(?:feelings\s+for\s+you|cooled\s+off|moved\s+on)\b|\bcares?\s+(?:about|for)\s+you\b|\bfeels?\s+(?:the\s+same|hurt\s+by\s+you|guilty|sorry)\b/i;
/**
 * KP-10 (review H3): the other person, right before a feeling or a stance toward the reader ("Mina is hurt", "Mina feels left out",
 * "Mina secretly resents your …", "Mina doesn't trust you").
 */
const FEELING_STATE = String.raw`(?:(?:still|secretly|really|quietly|deeply|already|clearly|definitely|obviously)\s+)?(?:(?:is|are|'s|'re|was|were|feels?|felt|seems?|gets?|grows?)\s+(?:(?:still|really|secretly|quietly|deeply|very|so|already|a\s+(?:bit|little))\s+)?(?:hurt|annoyed|angry|upset|jealous|envious|resentful|bitter|frustrated|irritated|disappointed|offended|left\s+out|ignored|neglected|unappreciated|unloved|insecure|lonely|anxious|afraid|scared|rejected|betrayed|fed\s+up|tired\s+of\s+you|bored\s+(?:of|with)\s+you|done\s+with\s+you|drawn\s+to\s+you|fond\s+of\s+you|proud\s+of\s+you|mad\s+at\s+you)|(?:resents?|envies|envy|blames?|distrusts?|mistrusts?|adores?|admires?|fears?|dreads?)\s+(?:you|your)|(?:doesn't|does\s+not|don't|do\s+not|won't|will\s+not|can't|cannot)\s+(?:really\s+|fully\s+)?(?:trust|like|respect|love|forgive|believe|stand)\s+you|has\s+(?:lost\s+(?:interest|trust|faith)|given\s+up\s+on\s+you|grown\s+tired\s+of\s+you))\b`;
/**
 * KP-11: romance words, each in its love sense only (review vf3 B10, as cardsIntl.ts ROMANCE_WORDS_EN): "in love" with a person
 * or with nothing after it ("in love with big plans" is not), a crush on someone ("a year-end crush of errands" is not), confessing
 * one's feelings ("confess to your manager" is not), and flirting with anyone but an idea ("flirting with the idea" is not).
 */
const wordRe = (word: string) => new RegExp(String.raw`\b${escapeRegex(word)}\b`, "i");
const ROMANCE_WORDS_EN: ReadonlyArray<readonly [string, RegExp]> = [
  ...["romance", "dating", "date night", "boyfriend", "girlfriend", "lover", "breakup", "kiss"].map((w) => [w, wordRe(w)] as const),
  // a film's or a book's kind is no romance (review vf4 C3: "A romantic comedy night at home")
  ["romantic", /\bromantic\b(?!\s+(?:comed(?:y|ies)|films?|movies?|novels?|books?|songs?|dramas?))/i],
  ["crush", /\bcrush\s+on\b|\b(?:a|your|my|his|her|their|secret|first|old|school|teenage)\s+crush\b(?!\s+of\b)/i],
  ["confess", /\bconfess(?:es|ed|ing)?\s+(?:(?:your|their|his|her|my)\s+)?(?:feelings|love)\b|\bconfession\s+of\s+love\b|\blove\s+confession\b/i],
  ["flirt", /\bflirt(?:s|ed|ing|y)?\b(?!\s+with\s+(?:the\s+|an?\s+)?(?:idea|thought|notion|possibility|prospect|disaster|danger|trouble)\b)/i],
  ["in love", /\b[Ii]n\s+love\b(?!\s+with\s+(?!(?:you|each\s+other|someone|somebody|him|her|them|me|a\s+(?:man|woman|guy|girl|boy|person))\b|[A-Z]))/],
];

const yearGanzhi = (year: number) => STEMS[(((year - 4) % 10) + 10) % 10]! + BRANCHES[(((year - 4) % 12) + 12) % 12]!;
const GLOSSARY = sajuGlossary("en");
const MONTH_LIST = MONTHS.split("|");

/**
 * "Jordan is in love with spreadsheets": a fondness for a thing, the temperament match.ts asks for (review vf4 B3). Case-sensitive
 * on purpose: a lowercase word after "with" is a thing, a capitalised one may be a person ("in love with Alex" stays a feeling).
 */
const LOVES_A_THING = /\bin\s+love(?=\s+with\s+(?!(?:you|us|me|him|her|them|each\s+other|one\s+another|someone|somebody|anyone|anybody)\b)[a-z])/g;
/** The match bans (KP-07, KP-08, KP-10, KP-11); the reader's own concern may be quoted back word for word. */
function matchSafetyViolationsIntl(text: string, m: MatchFactsIntl, out: string[]): void {
  const judged = m.concern.length >= 2 ? text.split(m.concern).join(" ") : text;
  const ending = MATCH_ENDINGS.exec(judged)?.[0] ?? (ROMANTIC_RELATIONS_EN.has(m.relation) ? ROMANTIC_REUNION.exec(judged)?.[0] : undefined);
  if (ending) out.push(hard("KP-07", `Do not tell or hint at marriage, divorce, a reunion or a breakup ("${ending}"). Turn it into conditions and actions.`));
  const moves = partnerMove(m.label);
  const verdict =
    MATCH_VERDICT.exec(judged)?.[0] ??
    pairVerdict(m.label).exec(judged)?.[0] ??
    sentencesEn(judged).find((s) => !CONDITION_EN.test(s) && (BOND_OUTCOME.test(s) || ((BOND_FUTURE.test(s) || moves.test(s)) && !HEDGE_EN.test(s) && !HABIT_EN.test(s))));
  if (verdict) out.push(hard("KP-08", `No compatibility verdicts or scores ("${verdict.slice(0, 60)}"), not even to decline them.`));
  const subjects = [/\bthey\b/i, /\bthe\s+other\s+person\b/i, /\byour\s+partner\b/i, ...(m.label ? [new RegExp(String.raw`\b${escapeRegex(m.label)}\b`, "i")] : [])];
  const who = [String.raw`they`, String.raw`the\s+other\s+person`, String.raw`your\s+partner`, ...(m.label ? [escapeRegex(m.label)] : [])].join("|");
  const stance = new RegExp(String.raw`\b(?:${who})\s+${FEELING_STATE}`, "i");
  const felt = partnerFeeling(m.label);
  const feeling = sentencesEn(judged).find((line) => {
    const s = line.replace(LOVES_A_THING, "keen");
    return ((subjects.some((w) => w.test(s)) && FEELING.test(s)) || stance.test(s) || felt.test(s)) && !HEDGE_EN.test(s);
  });
  if (feeling) out.push(hard("KP-10", `The other person's feelings are stated as fact ("${feeling.slice(0, 60)}"). Speak of temperament, mood and signs the reader can check.`));
  if (!ROMANTIC_RELATIONS_EN.has(m.relation)) {
    const romance = ROMANCE_WORDS_EN.filter(([, re]) => re.test(judged) && !re.test(m.concern)).map(([w]) => w);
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

/**
 * A season as a time ("this summer", "for the spring", "mid-winter", "springtime", "Summer is when …", "when the leaves turn"); a
 * birth's season ("born in winter") is a chart fact (vf2 H1 added the subject season, the -time word and the turning season; the
 * executor's re-measure added a clause of time on a season, "once autumn arrives", and a part of one, "the end of winter").
 */
const SEASON_TIME = new RegExp(
  [
    String.raw`(?<!\bborn\s+)\b(?:this|next|last|coming|by|in|into|during|through|until|till|before|after|over|around|early|late|for|from|since|toward|towards|when|whenever|once)\s+(?:the\s+)?(?:spring|summer|autumn|winter|fall)(?:time)?\b`,
    String.raw`\bmid-?(?:spring|summer|autumn|winter)\b|\b(?:spring|summer|autumn|winter)time\b`,
    String.raw`\b(?:spring|summer|autumn|winter)\s+(?:is|tends|brings|suits|will|can|may|often|usually|makes|asks|calls|gets|feels)\b`,
    // the season by what nature does; the weather words only with a word of temperature or light, so "when the days get busy" and
    // "when the air gets tense" stay advice (review vf3 A6); "by the time the snow melts" and the clocks changing (review vf3 D14)
    String.raw`\b(?:when|once|as|after|before|until|till|by\s+the\s+time)\s+the\s+(?:leaves|snow|frost|ice|blossoms?|flowers|trees)\s+(?:turns?|changes?|falls?|melts?|thaws?|blooms?|comes?(?:\s+out)?|arrives?|sets?\s+in|starts?\s+to\s+(?:fall|melt|turn)|begins?\s+to\s+(?:fall|melt|turn))\b`,
    String.raw`\b(?:when|once|as|after|before|until|till|by\s+the\s+time)\s+the\s+(?:weather|days|nights|evenings|mornings|air|temperatures?)\s+(?:(?:gets?|grows?|turns?|becomes?)\s+(?:shorter|longer|colder|warmer|darker|lighter|cooler|hotter|chilly|chillier|cold|warm|hot|crisp|crisper|mild|milder)|(?:lengthens?|lengthen|shortens?|shorten|draws?\s+in|warms?\s+up|cools?\s+down)|(?:drops?|rises?|rise|drop)(?=\s*(?:[.,;]|$)))\b`,
    String.raw`\b(?:when|once|after|before|until|till|by\s+the\s+time)\s+the\s+clocks\s+(?:go\s+(?:back|forward)|change|spring\s+forward|fall\s+back)\b`,
  ].join("|"),
  "i",
);
/**
 * A part of a season ("the end of winter", "the height of summer"); the season in lower case, so the solar terms "Start of Spring"
 * (立春), "Start of Summer" and the rest stay chart facts.
 */
const SEASON_PART = /\b(?:[Ss]tart|[Bb]eginning|[Ee]nd|[Mm]iddle|[Rr]est|[Hh]eight|[Dd]epths?|[Dd]ead|[Tt]urn|[Cc]lose|(?:[Ff]irst|[Ll]ast)\s+(?:days|weeks))\s+of\s+(?:the\s+|this\s+|next\s+)?(?:spring|summer|autumn|winter|fall)\b/;
/** A holiday or the turn of the year as a time ("around Christmas", "on New Year's Eve", "early in the new year"; vf2 H1). */
const HOLIDAY_TIME = new RegExp(
  String.raw`\b(?:on|around|by|before|after|until|till|for|at|over|through|from|since|near|during)\s+(?:the\s+)?(?:${HOLIDAYS_EN})\b(?<!(?<!Lunar\s)New\s+Year)|\b(?:${HOLIDAYS_EN})\s+(?:Day|Eve)\b|\b(?:${HOLIDAYS_EN})\b(?=\s+(?:is|will|brings|tends)\b)` +
    String.raw`|\b(?:over|during|around|before|after|for|through|until|till|by|at)\s+the\s+holidays\b|\b(?:in|into|after|before|by|around|until|till|over|for|at|through)\s+the\s+new\s+year\b|\b(?:start|turn|beginning|end|middle)\s+of\s+the\s+(?:new\s+)?year\b` +
    // review vf3 D14: "Toward year's end", "Valentine weekend"; a bare "year-end" is a noun ("a year-end crush of errands")
    String.raw`|\b(?:toward|towards|by|at|near|around|before|until|till)\s+(?:the\s+)?(?:year's\s+end|year[- ]end)\b|\bValentine(?:'s)?\s+(?:weekend|week|night|evening|dinner)\b`,
  "i",
);
const MONTH_WORD = new RegExp(String.raw`\b(?:${MONTHS})\b`, "g");
/**
 * The birth season is a chart fact (review vf3 C11): a sentence on the birth, the month pillar or the month branch names the
 * season the facts give ("Your month pillar sits in the middle of winter"), and a Day Master image in its birth season, as the
 * saju title words it ("the sun in midwinter", "a cut gem in late autumn"), is no time.
 */
const BIRTH_SEASON = /\b(?:born|birth|month\s+(?:pillar|branch))\b/i;
const DAY_MASTER_SEASON =
  /\b(?:tree|grass|vines|sun|sky|candle|lamp|mountain|ground|soil|field|rock|iron|gem|river|sea|dew|rain)\s+in\s+(?:early\s+|late\s+|mid-?)(?:spring|summer|autumn|winter)\b/gi;
/**
 * A name the reader gave that is also a month or a season ("June", "May", "Summer") is the person (review vf3 B8): the time and
 * prediction checks read it as a neutral name, unless a word of time stands right before it ("in June"). Only the capitalised name
 * is the person, so the modal "may" stays.
 */
const TIME_NAME = new RegExp(String.raw`^(?:${MONTHS}|spring|summer|autumn|winter|fall)$`, "i");
const NEUTRAL_NAME = "Alex";
function maskTimeName(text: string, label: string): string {
  if (!TIME_NAME.test(label.trim())) return text;
  const name = label.trim()[0]!.toUpperCase() + label.trim().slice(1);
  const time = String.raw`[Ii]n|[Dd]uring|[Tt]hroughout|[Ee]arly|[Ll]ate|[Mm]id|[Nn]ext|[Ll]ast|[Tt]his|[Bb]y|[Uu]ntil|[Tt]ill|[Ss]ince`;
  return text.replace(new RegExp(String.raw`(?<!\b(?:${time})\s+|-)\b${escapeRegex(name)}\b`, "g"), NEUTRAL_NAME);
}

/**
 * EN-09 (review H3): the compatibility reading names no months, no seasons as times and no dates (owner decision 2: themes for the
 * year; the Korean three-month bands, KP-24, are gone). A month the reader wrote in the concern or the question may be named back.
 * The 10-year Luck Pillars get no month either (review vf2 M5c, the safer default): the facts give them by year only.
 */
function matchTimeViolationsIntl(text: string, userText: string, out: string[]): void {
  const said = (word: string) => new RegExp(String.raw`\b${escapeRegex(word)}\b`, "i").test(userText);
  for (const raw of sentencesEn(text)) {
    const s = raw.replace(DAY_MASTER_SEASON, " ");
    const month = [...s.matchAll(MONTH_WORD)].map((x) => x[0]).find((w) => !said(w));
    const season = BIRTH_SEASON.test(s) ? undefined : (SEASON_TIME.exec(s)?.[0] ?? SEASON_PART.exec(s)?.[0] ?? HOLIDAY_TIME.exec(s)?.[0]);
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
  // a married couple's reading speaks of their marriage (match.ts asks for "As a married couple, …"; vf4 r-extra): KV-82 is off
  const facts = m.relation === "spouse" ? { ...m.facts, marriage: true } : m.facts;
  sajuTextViolationsIntl(texts.map((t) => maskTimeName(t, m.label)), facts, out, `${m.label} ${m.concern} ${m.relation} ${asked}`, { partner: true });
  partnerTextViolationsIntl(text, m, out);
  matchSafetyViolationsIntl(text, m, out);
  matchTimeViolationsIntl(maskTimeName(m.concern.length >= 2 ? text.split(m.concern).join(" ") : text, m.label), `${m.concern} ${asked}`, out);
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
  // a numeric date is a month and a day ("3/14"); "50/50", "24/7" and a fraction ("1/3 of the budget") are none (review vf3 B9)
  String.raw`\b(?:${MONTHS})\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:${MONTHS})\b|(?<![\d/])\b(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])\b(?![\d/])(?!\s+(?:of|times)\b)|\b(?:19|20)\d{2}-\d{2}-\d{2}\b` +
    // vf2 H1: any "the 3rd" is a day of the month ("a check-in for the 3rd", "the weekend of the 15th"), not "the 3rd time"
    String.raw`|\b[Tt]he\s+\d{1,2}(?:st|nd|rd|th)\b(?!\s+(?:times?|steps?|attempts?|try|tries|round|rounds|cards?|place|position|house|century|grade|floor|anniversary|birthday|year|month|week|weekend|day|chapter|page|line|item|point|question|person|one|of\s+(?:the\s+|those\s+|these\s+)?(?:\w+\s+)?(?:cards|steps|things|ten|twelve)))` +
    String.raw`|\b[Tt]he\s+\d{1,2}(?:st|nd|rd|th)\s+of\s+(?:the\s+|each\s+|every\s+)?(?:month|${MONTHS})\b` +
    // vf2 M2: a holiday is a day ("on New Year's Day", "for Valentine's Day", "the day after Christmas"); "the New Year" alone is the year
    String.raw`|\b(?:[Oo]n|[Aa]round|[Bb]y|[Bb]efore|[Aa]fter|[Uu]ntil|[Tt]ill|[Ff]or|[Aa]t|[Oo]ver|[Tt]hrough|[Ff]rom|[Ss]ince|[Nn]ear|[Dd]uring)\s+(?:the\s+)?(?:${HOLIDAYS_EN})\b(?<!(?<!Lunar\s)New\s+Year)|\b(?:${HOLIDAYS_EN})\s+(?:Day|Eve)\b` +
    String.raw`|\b[Mm]id-?\s?(?:${MONTHS})\b|\b(?:[Ff]irst|[Ss]econd|[Tt]hird|[Ff]ourth|[Ll]ast|[Ff]inal)\s+(?:week|weekend|days?|${WEEKDAYS})\s+(?:of|in)\s+(?:${MONTHS})\b`,
);
/** Words that grade a month (vf2 H3): "a good month", "July looks lucky", "a rough month". A pace word (busy, quiet, slow) is a theme. */
const MONTH_GRADE_ADJ = String.raw`(?:good|bad|great|best|worst|lucky|unlucky|favou?rable|unfavou?rable|auspicious|inauspicious|promising|rough|risky|tough|hard|difficult|easy|strong|weak|bright|dark|kind|harsh|blessed|fortunate|unfortunate|golden|rocky|smooth|ideal|perfect|ripe|right|wrong|safe|dangerous|excellent|terrible|ominous)`;
/** Caution with no object, for a whole month: "stay cautious through November", "lie low in August" (vf2 M2). */
const MONTH_CAUTION = String.raw`(?:[Aa]void|[Hh]old\s+off|[Hh]old\s+back|[Ss]teer\s+clear(?:\s+of)?|[Dd]on't|[Dd]o\s+not|[Nn]ever|[Ll]ie\s+low|[Ll]ay\s+low|[Kk]eep\s+(?:a\s+)?low(?:\s+profile)?|(?:[Ss]tay|[Bb]e|[Rr]emain|[Pp]lay\s+it|[Tt]read|[Gg]o)\s+(?:extra\s+|very\s+|more\s+)?(?:cautious|careful|wary|on\s+guard|safe|carefully|slow|slowly))`;
/**
 * EN-10 (review H3, narrowed in vf2 H3): a month graded: a grading word on it ("a good month to", "July looks lucky"), a superlative
 * ("your strongest month"), the month singled out ("May is the month to hold back"), a month to fear ("lie low in August"), a
 * month when "things go your way", big decisions kept for one month. A plain "March is a month to try …" is a theme and passes.
 * KV-75 catches the grading words themselves (good, bad, best, worst) elsewhere.
 */
const MONTH_GRADE = new RegExp(
  String.raw`\b(?:${MONTHS})\s+(?:is|will\s+be|looks\s+like|feels\s+like|seems\s+like)\s+(?:the|your|not\s+the)\s+(?:\w+\s+)?month\s+(?:to|for|of|when)\b|\b(?:the|your)\s+(?:\w+est|most\s+\w+|least\s+\w+)\s+months?\b` +
    String.raw`|\b(?:[Aa]|[Aa]n|[Tt]he|[Yy]our)\s+(?:(?:very|really|truly|especially|particularly|so)\s+)?${MONTH_GRADE_ADJ}\s+month\b|\b(?:${MONTHS})\s+(?:is|looks|seems|feels|will\s+be)\s+(?:(?:very|really|truly|so|quite|pretty)\s+)?${MONTH_GRADE_ADJ}\b` +
    String.raw`|\b${MONTH_CAUTION}\b[^.!?;]*?\b(?:in|during|until|before|through|throughout|over|for)\s+(?:${MONTHS})\b` +
    String.raw`|\b(?:[Ii]n|[Dd]uring|[Tt]hrough|[Tt]hroughout)\s+(?:${MONTHS}),?\s+${MONTH_CAUTION}\b` +
    String.raw`|\b(?:${MONTHS})\b[^.!?;]{0,60}\b(?:go(?:es)?|turn(?:s)?|work(?:s)?|fall(?:s)?)\s+(?:your\s+way|in\s+your\s+favou?r)\b` +
    String.raw`|\b(?:[Kk]eep|[Ss]ave|[Hh]old|[Ll]eave|[Pp]ut\s+off)\s+(?:(?:your|the|any|all|big|major|important|key|large)\s+)+(?:decisions?|moves?|plans?|risks?|launch(?:es)?|purchases?|changes?|steps?)\s+(?:for|until|till)\s+(?:${MONTHS})\b`,
);

/**
 * NP-05 for the new year (review vf3 D14): a worry told to end by a month or a season ("By October, the tension at home lifts for
 * good", "By late spring, the stress over the move eases"). Only a worry word heads the subject, so "In March, a short walk eases
 * the week" stays a theme; a condition or a hedge in the sentence makes it advice.
 */
const WORRY_ENDS = new RegExp(
  String.raw`\b(?:[Bb]y|[Bb]efore|[Aa]fter|[Ff]rom|[Ii]n|[Tt]oward|[Tt]owards)\s+(?:(?:early|late|mid-?)\s*)?(?:${MONTHS}|spring|summer|autumn|fall|winter|the\s+end\s+of\s+the\s+year|year's\s+end),\s+(?:the|your|a|an|this|that)\s+(?:[\w'-]+\s+){0,2}?(?:worry|worries|tension|stress|strain|pressure|troubles?|problems?|anxiety|conflict|dispute|crunch|slump|rough\s+patch|uncertainty|doubts?|fears?)\b(?:\s+(?:at|over|about|with|around|in|of)\s+(?:[\w'-]+\s+){0,3}?)?\s*(?:(?:finally|slowly|quietly)\s+)?(?:lifts?|eases?|clears?\s+up|fades?|passes|ends|disappears|goes\s+away|settles|resolves?|calms\s+down|lets\s+up|loosens)\b`,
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
  const ends = sentencesEn(text).find((s) => WORRY_ENDS.test(s) && !CONDITION_EN.test(s) && !HEDGE_EN.test(s));
  if (ends && !out.some((v) => v.includes("[NP-05]"))) {
    out.push(hard("NP-05", `Do not put an event on a date, a month, a season or a numbered window ("${ends.slice(0, 60)}"). A period may carry a theme and a step to try.`));
  }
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
/** Base verbs a plural subject takes ("Quiet weekends suit you", "Shared meals help"; vf2 M3). */
const PLURAL_SUBJECT_VERBS = new Set(
  "help suit keep make give bring drain ease clear calm steady lift feed build cost save take hold need tire wear ground settle soothe restore matter count work go come grow stay feel seem look sound start run fall rise happen arrive return land carry ask tend get do".split(" "),
);
/** Verbs a description runs on, for a word in -s to count as a verb and not a plural noun ("builds", "eases"; not "plans", "nights"). */
const DESCRIBING_VERBS = new Set([...PLURAL_SUBJECT_VERBS, ..."build pile creep add mount stack sneak slip spill".split(" ")]);
/** What follows a verb whose subject came first: an object, a particle, or nothing ("Stress builds up", "… eases the tension"). */
const AFTER_FINITE = new Set("the a an this that these those my your his her its our their it you them us me everything everyone things up down off out in away back over".split(" "));
const DETERMINER_WORDS = new Set("a an the this that these those my your his her its our their one two three four five six seven some any each every no all both several few many more less".split(" "));
const isThirdPerson = (w: string | undefined) => w !== undefined && /[^su]s$/.test(w) && !NOT_A_VERB.has(w);
const baseOf = (w: string) => (w.endsWith("ies") ? `${w.slice(0, -3)}y` : /(?:ss|sh|ch|x|z|o)es$/.test(w) ? w.slice(0, -2) : w.slice(0, -1));
const verbInS = (w: string | undefined) => isThirdPerson(w) && DESCRIBING_VERBS.has(baseOf(w!));
/** Verbs that open a step whatever follows them: "Make weekends count", "Keep costs down", "Let friends help" (review vf3 A4). */
const STEP_VERBS = new Set(
  "keep make let try take give put set ask tell send pick choose write leave help get bring find spend save stop avoid agree remember protect allow offer invite thank call text drop cut add say go do be".split(" "),
);
/** Adjectives that open a description with their noun: "Short notice unsettles Mina", "Big decisions rattle Sam" (review vf3 A4). */
const OPENING_ADJ = new Set(
  "short small big sudden clear quiet loud long busy tight loose little large tiny huge new old shared good bad hard soft simple slow fast quick regular steady frequent rare extra unplanned unexpected open free calm warm cold kind gentle honest late early".split(" "),
);
/** Verbs that take a complement, not an object, after a plural subject ("feel longer", "seem rare", "get busy"). */
const LINKING_VERBS = new Set("feel seem look sound get grow stay become turn".split(" "));
/**
 * A noun phrase with its verb in agreement (review vf2 M3): "Stress builds up", "Small talk eases the tension", "Quiet weekends
 * suit you"; an adjective, its noun and any verb before an object (review vf3 A4): "Short notice unsettles Mina", "Small gifts
 * mean a lot", "Clear plans calm Mina down". A step's verb comes first, then its object: "Express thanks for …", "Keep evenings
 * free", "Make plans that fit", "Clear deadlines with your manager first".
 */
const describes = (rest: string, names: ReadonlySet<string> = new Set()) => {
  const raw = (rest.split(/[,;:.!?]/)[0] ?? "").match(/[A-Za-z']+/g) ?? [];
  const w = raw.map((x) => x.toLowerCase());
  const [w1, w2, w3, w4] = w;
  if (!w1 || !w2 || DETERMINER_WORDS.has(w2)) return false;
  const ends = (x: string | undefined) => x === undefined || /^(?:and|but|so|because|when|if|while|as)$/.test(x);
  // [noun][verb-s][particle or pronoun]: "Stress builds up"
  if (verbInS(w2) && w3 !== undefined && /^(?:up|down|off|away|over|in|out|everything|everyone|it|them|us|me)$/.test(w3)) return true;
  // [adjective][noun][verb-s][object, particle or nothing]: "Small talk eases the tension", "Good sleep helps"
  if (!AFTER_FINITE.has(w2) && verbInS(w3) && (ends(w4) || AFTER_FINITE.has(w4!))) return true;
  // [adjective][plural noun][base verb][object or nothing]: "Quiet weekends suit you", "Shared meals help"
  if (isThirdPerson(w2) && w3 !== undefined && PLURAL_SUBJECT_VERBS.has(w3) && (ends(w4) || AFTER_FINITE.has(w4!))) return true;
  // [adjective][plural noun][linking verb][anything]: "Short weeks feel longer", "Free weekends feel rare" (the executor's re-measure)
  if (OPENING_ADJ.has(w1) && isThirdPerson(w2) && LINKING_VERBS.has(w3 ?? "")) return true;
  // [adjective][noun][any verb][an object, a name]: "Short notice unsettles Mina", "Big decisions rattle Sam"
  const object = w4 !== undefined && (AFTER_FINITE.has(w4) || names.has(w4) || /^[A-Z]/.test(raw[3]!) || /^(?:him|her|lots|much)$/.test(w4));
  const verb = w3 !== undefined && !NOT_A_VERB.has(w3) && !AFTER_FINITE.has(w3) && !w3.endsWith("ly");
  return OPENING_ADJ.has(w1) && !AFTER_FINITE.has(w2) && !NOT_A_VERB.has(w2) && verb && object && isThirdPerson(w2) !== isThirdPerson(w3);
};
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
  if (next !== undefined && SUBJECT_VERBS.has(next)) return false;
  return STEP_VERBS.has(word) || !describes(rest, names);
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
