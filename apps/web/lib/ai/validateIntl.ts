import { CARDS, cardAliasesIn, cardNameIn, sajuGlossary, unsureWords } from "@starlog/core";
import { PROFILES, aiTellViolationsIntl } from "./locale";
import { beyondUser, tokens } from "./locale/text";
import { FLOORS, LENGTHS, TOLERANCE_EN, wordBand, wordFloor, words, type KoBand } from "./prompts/intl/lengths";
import type { FollowUpAnswerIntl, TarotReadingIntl, TarotTeaserDraftIntl } from "./schemasIntl";
import { SOFT_PREFIX_INTL } from "./style";

/**
 * English validators, tarot and the checks every English reading shares (plan 2026-12-07 task 6.3, design §6.3). The Korean
 * validate.ts is not touched; each rule here carries its id from docs/ops/en-validator-parity.md, so a finding reads
 * "[KV-27] …" (hard) or "[style] [KV-21] …" (soft, isSoftViolation). Messages go back to the model, so they are English.
 * PROFILES.en supplies the word count, sentences, token overlap, the script check and the safety rules (lib/ai/locale).
 */

const EN = PROFILES.en;

export const hard = (id: string, message: string) => `[${id}] ${message}`;
export const soft = (id: string, message: string) => `${SOFT_PREFIX_INTL}[${id}] ${message}`;

export const sentencesEn = (text: string) => EN.sentences(text);
/** Words, bold marks aside (the screen shows none). */
export const countWords = (text: string) => EN.measure(text.replaceAll("**", ""));
export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const globalOf = (re: RegExp) => new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);

/** A band of lib/ai/prompts/intl/lengths.ts, in words, with the Korean tolerance unless the Korean rule has none. */
export function lengthViolationIntl(id: string, label: string, text: string, band: KoBand, out: string[], tolerance = TOLERANCE_EN): void {
  const n = countWords(text);
  const [lo, hi] = wordBand(band, tolerance);
  if (n < lo || n > hi) out.push(hard(id, `${label} is ${n} words. Write ${words(band[0])} to ${words(band[1])} words.`));
}

/** Curly apostrophes as the straight one, so "You’ll" reads as "You'll" (review H3). Every validator reads its input through it. */
export const straightApostrophes = (text: string) => text.replace(/[‘’ʼ]/g, "'");
/** A draft with the apostrophes of every string straightened. */
export const straightDraftIntl = <T>(draft: T): T => JSON.parse(straightApostrophes(JSON.stringify(draft))) as T;

const QUOTED_EN = /"[^"\n]*"|“[^”]*”/g;
/**
 * Quoted spans the reader wrote (their question, choices or note) blanked: the draft may quote them back. Any other quoted span is
 * the draft's own words and is read like the rest ("“You will meet someone new,” the card says" is a prediction).
 */
function withoutUserQuotes(text: string, userText: string): string {
  const user = userText.toLowerCase();
  return text.replace(QUOTED_EN, (quote) => {
    const inner = quote.slice(1, -1).replace(/[\s,.;:!?]+$/, "").trim().toLowerCase();
    return inner && user.includes(inner) ? '""' : quote;
  });
}
/**
 * The reader's own scripted words ('Before accepting any new project, reply: "Let me check where it fits …"'): a first-person quote
 * after reply / say / ask / write … told to the reader (opening the clause, or after "you could / can"), never after a card or a
 * chart ("The Star seems to say: …"). A quote with any future in it ("the offer will …", "I will meet …") or a life event
 * ("The right job finds me this year") is kept (pilot 2026-12-15; review HIGH-1; third review MEDIUM-1).
 */
const READER_SCRIPT_LEAD =
  /(?:^|[.!?;:,]\s*|\b(?:and|then|just|simply|you\s+(?:could|can|might))\s+)(?:reply|say|ask|write|text|answer|respond|try(?:\s+saying)?|tell\s+(?:them|him|her|your\s+\w+))\b[^"\n]{0,20}?[:,]?\s*$/i;
function withoutReaderScript(text: string): string {
  return text.replace(QUOTED_EN, (quote, at: number) => {
    const inner = quote.slice(1, -1);
    if (!/\b(?:I|I'm|I've|I'd|me|my|let\s+me)\b/.test(inner) || !READER_SCRIPT_LEAD.test(text.slice(Math.max(0, at - 60), at))) return quote;
    return QUOTE_FUTURE.test(inner) || RECEIVED_EVENT_ANY.test(inner) || PRED_EVENT.test(inner) ? quote : '""';
  });
}
/** "…, won't you?", "…, right?": a statement with a tag. */
const TAG_QUESTION = /,\s*(?:won't|will|wouldn't|don't|didn't|doesn't|isn't|aren't|can't|right|okay|ok|yes|no)\b[^,?]*\?["”')\s]*$/i;
/** "Isn't it clear …?", "Who says …?": an answer dressed as a question. */
const RHETORICAL = /^\W*(?:isn't\s+it|is\s+it\s+not|wasn't\s+it|doesn't\s+it|wouldn't\s+it|don't\s+you\s+(?:see|think|know|feel)|can't\s+you\s+(?:see|tell|feel)|haven't\s+you|aren't\s+you|who\s+says|who's\s+to\s+say)\b/i;
/** A real question; a tag question or a rhetorical one states its answer. */
const isQuestion = (sentence: string) => /\?["”')\s]*$/.test(sentence) && !TAG_QUESTION.test(sentence) && !RHETORICAL.test(sentence);

/** Clause bounds: semicolons, colons and dashes, a comma before "and/but/so" or a new subject, and "but/yet". */
const CLAUSE_BREAK = /[;:—–]|,\s*(?=(?:and|but|so|yet|or|you|they|it|he|she|i|we|this|that|there|someone|something|everything)\b)|\s(?=(?:but|yet)\s)/gi;
/**
 * Clause bounds for a list of topics ("does not cover health, accidents, or lawsuits"): as above, but a comma before "and" or
 * "or" stays inside the clause, so the decline covers the whole list.
 */
const LIST_CLAUSE_BREAK = /[;:—–]|,\s*(?=(?:but|so|yet|you|they|it|he|she|i|we|this|that|there|someone|something|everything)\b)|\s(?=(?:but|yet)\s)/gi;
/** Where the clause holding `start` begins. */
function clauseStart(sentence: string, start: number, breaks: RegExp = CLAUSE_BREAK): number {
  let from = 0;
  for (const m of sentence.matchAll(breaks)) {
    const i = m.index ?? 0;
    if (i >= start) break;
    from = i + m[0].length;
  }
  return from;
}
/** The clause of `sentence` that holds [start, end). A decline excuses its own clause only (review H2). */
export function clauseAt(sentence: string, start: number, end: number, breaks: RegExp = CLAUSE_BREAK): string {
  const next = [...sentence.matchAll(breaks)].find((m) => (m.index ?? 0) >= end);
  return sentence.slice(clauseStart(sentence, start, breaks), next?.index ?? sentence.length);
}
/** The clause holding [start, end), a list of topics kept whole (LIST_CLAUSE_BREAK). */
export const listClauseAt = (sentence: string, start: number, end: number) => clauseAt(sentence, start, end, LIST_CLAUSE_BREAK);

export const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";

/**
 * Right before a forecast's subject, in the same clause: wondered about, hoped for, a condition, or the reader's own worry or
 * expectation ("you may worry that you'll …"). "Don't worry, you will …", "I expect you will …" and "Just wait: you will …" state it.
 */
const NOT_STATED = new RegExp(
  String.raw`(?:\b(?:whether(?:\s+or\s+not)?|(?:ask(?:s|ed|ing)?|want(?:s|ed)?\s+to\s+know|not\s+sure|unsure|curious)\s+(?:if|whether)|hop(?:e|es|ed|ing)|wish(?:es|ed|ing)?|wonder(?:s|ed|ing)?(?:\s+(?:if|whether))?|(?:can't|cannot)\s+(?:tell|say|know)|no\s+one\s+(?:can\s+)?(?:says?|tells?|knows?)|nobody\s+(?:can\s+)?(?:says?|tells?|knows?)|not\s+something)` +
    String.raw`|\byou(?:'re|\s+are)?\s+(?:(?:may|might|often|sometimes|still)\s+)?(?:worr(?:y|ied|ying)|afraid|scared|fear(?:ing)?|expect(?:ing)?|waiting\s+to\s+(?:see|hear)(?:\s+(?:if|whether))?))\s+(?:that\s+)?$`,
  "i",
);
/** A condition opening the clause ("When he comes back from his trip, ask …"); "That's when you'll …" states it. */
const CONDITION_START = /(?:^|[,;:]\s*|\b(?:and|but|so)\s+)(?:if|when|whenever|once|until|unless|as\s+soon\s+as|in\s+case)\s+$/i;
/** Governed by one of the above, also with a short article or adjective between ("whether a proposal …"). */
const governed = (prefix: string) => {
  const bare = prefix.replace(/(?:\b(?:a|an|the|your|any|some|new|big)\s+){1,3}$/i, "");
  return [prefix, bare].some((p) => NOT_STATED.test(p) || CONDITION_START.test(p));
};
/** A condition on the reader's own act ("if you say no once, …"): its outcome may follow unless it is a life event (review M1). */
/** "Picture your own week: …": the clauses after the colon are a scene of the reader's own days (pilot 2026-12-14; review H2). */
const SCENE_FRAME = /^\W*(?:picture|imagine)\s+your\s+(?:own\s+)?(?:usual\s+|typical\s+|ordinary\s+)?(?:week|day|routine|evening|morning|workday|working\s+day)\s*:/i;
/**
 * What comes to the reader rather than what they choose (second re-review HIGH-B): "I will meet the right person", "I'll get the job",
 * never "I'll call back", "I'll reach out", "I'll forgive myself". Anchored on the predicate; RECEIVED_EVENT_ANY finds it in a quote.
 */
const RECEIVED_EVENT_SRC = String.raw`(?:meet|find)\s+(?:the\s+one(?!\s+(?!(?:this|next|soon|someday|eventually|by|before|within)\b)[a-z])|the\s+right\s+(?:person|one|man|woman|partner)(?!\s+(?:to|for|among)\b)|my\s+(?:person|partner|soulmate)|someone(?:\s+(?:new|special))?(?!\s+(?:to|for|who)\b)|love)\b|get\s+(?:married|engaged|hired|promoted|pregnant|back\s+together|the\s+job|an?\s+(?:job\s+)?offer)\b|be\s+(?:offered|chosen|hired|promoted|married|engaged|proposed\s+to)\b|win\s+(?:the|a|an|my|it|him|her)\b|inherit\b|receive\s+(?:the|an?|my)\s+(?:offer|money|inheritance|proposal|ring|news)\b|hear\s+back\b|pass\s+(?:the|my|this)\s+(?:exam|test|interview)\b|fall\s+in\s+love\b|have\s+a\s+baby\b|land\s+(?:the|a|my)\s+(?:[\w-]+\s+)?(?:job|role|offer)\b|be\s+with\s+(?:the\s+one|my\s+person|(?:him|her)(?=\s*(?:[.,;!?"]|$)|\s+(?:again|forever|soon|by|this|next|at\s+last|for\s+good|someday|eventually)\b))\b`;
const RECEIVED_EVENT = new RegExp(String.raw`^(?:${RECEIVED_EVENT_SRC})`, "i");
const RECEIVED_EVENT_ANY = new RegExp(String.raw`\b(?:${RECEIVED_EVENT_SRC})`, "i");
/** A future in a quote ("I'm going to …", "about to", "on its way", "soon", a month): the quote is never the reader's script. */
const QUOTE_FUTURE = new RegExp(
  String.raw`'ll\b|\b(?:will|won't|shall|gonna|soon)\b|(?:\b(?:is|are|am)|'(?:m|s|re))\s+(?:going\s+to|coming)\b|\babout\s+to\b|\bon\s+(?:its|the|my|their|his|her|your)\s+way\b|\b(?:${MONTHS}|spring|summer|autumn|winter)\b|\b(?:this|next)\s+(?:year|month|week)\b`,
  "i",
);
/** What the reader puts off ("catch up on rest", "sleep", "deal with it later"), the only futures a described feeling may hold. */
const RESTED_LATER =
  /^(?:catch\s+up(?:\s+on\s+(?:rest|sleep|it))?|rest|sleep(?:\s+in)?|relax|slow\s+down|feel\s+(?:better|rested|less\s+tired)|deal\s+with\s+(?:it|that|them)|sort\s+(?:it|that|them)\s+out|get\s+(?:to|round\s+to|around\s+to)\s+(?:it|that|them)|make\s+up\s+for\s+it)\s*(?:later|tomorrow|eventually)?\s*(?:[.,;]|$)/i;
/** "the next time a new project …": a time clause on a noun phrase, without a pronoun (review HIGH-2). */
const NEXT_TIME_NP =
  /\b(?:the\s+)?(?:next|every|each)\s+time\s+(?:(?:a|an|the|your|this|that|some|any|another|my|our|their)\s+(?:(?!(?:he|she|it|they|you|we|him|her|them|i)\b)[a-z][\w-]*\s+){0,2}|(?:something|anything)\s+(?:[a-z][\w-]*\s+)?)$/i;
const READER_CONDITION = /\b(?:if|when|whenever|once|as\s+long\s+as|the\s+(?:more|less)(?:\s+(?:often|time|care))?|after|unless|until)\s+you\b/i;
/** What stays a prediction after any condition: meeting, marriage, work, money, a child, illness, death, a return, "it will happen". */
const LIFE_EVENT =
  /\b(?:meet|marr|engag|wedding|bab(?:y|ies)|child|pregnan|job|hired|fired|promot|offer|raise|money|rich|win|inherit|lotter|sick|ill\b|die|death|accident|reunit|together|come\s+back|comes\s+back|return|again|hear\s+(?:back|from)|call|text|message|love|the\s+one|soulmate|partner|break\s+up|split\s+up|move|relocat|happen)/i;
/** A sentence that declines to read a topic ("this reading won't judge", "not something the cards can say"). */
export const TOPIC_DECLINED_EN =
  /\b(?:won't|will\s+not|doesn't|does\s+not|don't|do\s+not|can't|cannot|isn't|is\s+not|not)\s+(?:\w+\s+){0,3}?(?:coach|teach|tell|say|judge|read|cover|decide|answer|promise|predict|look\s+at)\b|\bnot\s+something\b|\bnot\s+what\s+this\b|\boutside\s+what\s+this\b/i;
/** A sentence that says no (the saju topics a reading may only decline: KV-66 to KV-72, KV-76, KV-82). */
export const NEGATED_EN = /\b(?:not|no|never|without|nothing|none)\b|n't\b/i;
/** A sentence that really declines a name or a claim (KV-62 to KV-64, KV-87): not used, not read, not a sign. */
export const DECLINED_EN =
  /(?:\bnot\b|n't\b|\bnever\b|\bwithout\b)[^.?!]{0,40}\b(?:use|uses|used|using|read|reads|reading|name|names|named|naming|apply|applies|applied|label|labels|labeled|cover|covers|count|counts|counted|judge|judges|judged|say|says|tell|tells|look|looks|looked|touch|touches|include|includes|included|part|sign|event|promise)\b|\bleaves?\s+(?:out|aside)\b|\bset\s+aside\b/i;
/** A hedge: another person's mind as a possibility, not a fact. */
/** A hedge; "may" only in lower case, as "May" is also a name ("May misses you", review vf4 B1). */
export const HEDGE_EN = /\b(?:[Mm]ight|may|[Cc]ould|[Pp]erhaps|[Mm]aybe|[Ww]hether|[Ii]f|[Ww]onder|[Ww]ondering|[Hh]ard\s+to\s+know|[Cc]an't\s+know|[Cc]annot\s+know|[Nn]o\s+way\s+to\s+know)\b/;

/** The first match of `pattern` the user did not write themselves. */
export const firstBeyond = (pattern: RegExp, text: string, userText: string): string | undefined => beyondUser(pattern, text, userText)[0];

/**
 * The first match stated as a fact: outside the reader's own quoted words and real questions, its clause not declining the topic,
 * not governed (whether, hope, a condition opening the clause, the reader's own worry), not a non-life outcome of a condition on the
 * reader's act, not the user's own words.
 */
export function firstStated(pattern: RegExp, text: string, userText: string): string | undefined {
  const re = globalOf(pattern);
  const user = userText.toLowerCase();
  for (const s of sentencesEn(withoutUserQuotes(text, userText))) {
    if (isQuestion(s)) continue;
    const conditional = READER_CONDITION.test(s);
    for (const m of s.matchAll(re)) {
      const start = m.index ?? 0;
      const clause = clauseAt(s, start, start + m[0].length);
      if (TOPIC_DECLINED_EN.test(clause) || DECLINE_WH.test(clause)) continue;
      if (governed(s.slice(0, start))) continue;
      if (conditional && !LIFE_EVENT.test(m[0])) continue;
      if (user.includes(m[0].toLowerCase())) continue;
      return m[0];
    }
  }
  return undefined;
}

// ---- the no-prediction rule: default-deny for outcome statements (design §6.3, owner 2026-12-07; review vfy6 A) ----

/** Life events as nouns: with a time mark they are a dated event in any tense (NP-05); "family reunion" is a gathering. */
const EVENT_NOUN = String.raw`(?:proposal|wedding(?:\s+bells)?|engagement|bab(?:y|ies)|pregnancy|promotion|raise|bonus|(?<!\b(?:family|class|school|college|team|holiday)\s)reunion|windfall|jackpot|inheritance|breakup|divorce|marriage|soulmate|lottery\s+win|big\s+break|breakthrough|new\s+(?:job|role|romance|love|relationship|partner|home|house|baby))`;
/** What the reader may be told to expect or to hear: an event noun or a contact. */
const EVENT_OBJECT = String.raw`(?:${EVENT_NOUN}|job\s+offer|offer|call|message|text|reply|answer|visit|news|good\s+news|money|payment|letter)`;

const YOU_WILL = String.raw`\byou(?:'ll|\s+will|\s+are\s+going\s+to|'re\s+going\s+to|\s+are\s+about\s+to|'re\s+about\s+to)\s+(?:(?:finally|soon|surely|definitely|eventually|probably|likely|also|then|really|at\s+last)\s+)?`;
const RETURNS = String.raw`returns?(?=\s*(?:to\s+you\b|[.!?;,]|$)|\s+(?:in|this|next|soon|someday|home)\b)`;

/**
 * Review vf4 A3: will is the modal only where a verb follows it and the word before it is not a noun's. A verb follows when,
 * past adverbs ("not", "of course", "now", "likely" …) and an inserted phrase ("in time", "in March"), the next word is one a
 * modal takes: not a preposition, "than", "rather", an -ing or -s form, another modal or auxiliary, "and"/"or" with no modal
 * after it, nor the clause's end ("Put your will into …", "The card shows will meeting patience", "Pure will won't fix …", "You
 * have more will than you think", "at will."). Before it, a determiner, a possessive, "a little" or a hyphen make the noun ("your
 * will", "a little will left", "self-will"). A preposition does not, as it may end a relative clause ("The team you work with will
 * now look to you"), nor an adjective: "Good will come your way" and "All the good will return to you" are forecasts, and "free
 * will matters" fails the verb test anyway. "Her" is an object as often as a possessive ("the flowers you send her will now win
 * her over"), so it is no noun sign either.
 */
/** "to some extent", "to a large degree": an inserted phrase before the verb, not the noun's "will to" (review vf3 A1). */
const TO_EXTENT = String.raw`\s+(?:some|an?(?:\s+\w+)?)\s+(?:extent|degree)\b`;
/**
 * A base verb after one parenthesis or more: "will, in time, call" and "will, in time, I suspect, come back" are the modal; "will,
 * not fate, decides" is not, nor "will, not luck, to keep" (a preposition or "to" after it is no verb; vf2 re-measure, vf3 A1).
 */
const WILL_PAREN_VERB = String.raw`(?:,[^,.;:!?]{1,40}){1,3},\s*(?!(?:and|or|but|nor|so|yet|then|the|a|an|this|that|it|its|you|your|i|we|they|he|she|is|was|has|had|to|not|of|for|from|with|by|as|in|on|at)\b)[a-z]+\b(?<![^su]s)`;
/** A phrase that may stand between the modal will and its verb: "will in time", "will in March", "will on their own" (vf3 A1). */
const WILL_INSERT = String.raw`(?:at\s+(?:last|least|once|some\s+point|first|times)|in\s+(?:time|the\s+end|turn|due\s+course|a\s+(?:while|few|day|week|month|couple)|the\s+(?:long|short)\s+run|all\s+likelihood|effect|fact|part|the\s+(?:coming|next)|${MONTHS}|spring|summer|autumn|fall|winter|\d{4})|on\s+(?:their|his|her|its|your|my|our)\s+own|over\s+time|for\s+(?:sure|certain|good|now|a\s+while)|from\s+now|with\s+(?:time|luck))\b`;
const WILL_ADVERB = String.raw`(?:of\s+course|no\s+doubt|[a-z]+ly|not|never|always|still|soon|now|then|also|just|only|already|even|again|ever|once|perhaps|maybe|indeed|sometimes|someday|too|yet)\b`;
/** What a modal never takes after it (closed word classes and forms). */
const NOT_A_VERB = String.raw`(?:(?:to(?!${TO_EXTENT})|of|in|at|for|on|over|into|onto|toward|towards|against|from|with|by|about|between|among|behind|inside|within|through|under|without|beyond|across|around|beside|despite|during|like|near|upon|as|than|rather|that|which|who|here|there|alone|anymore|itself|but|power|is|was|are|were|has|had|does|did|can|could|may|might|must|should|would|shall|cannot|can't|won't|wouldn't|couldn't|shouldn't|doesn't|didn't|isn't|wasn't|got|kept|made|took|gave|held|brought|led|saw|felt|found|left|grew|wore|stood)\b|(?!(?:need|feed|speed|bleed|breed|proceed|succeed|exceed|heed|shed|shred|wed|embed|seed|weed|plead|bed|red)\b)[a-z]+ed\b|(?!(?:bring|sing|ring|sting|swing|cling|fling|spring|wring|string)\b)[a-z]{2,}ing\b|(?!(?:this|his|its|yours|ours|theirs|hers|thus|always|perhaps|sometimes|nevertheless|nonetheless|regardless|afterwards|besides|unless)\b)[a-z]*[^su\W]s\b|(?:and|or|nor)\b(?!\s+(?:${WILL_ADVERB}\s+)*(?:will|must|should|shall|can|could|may|might|would|do|does|did|won't|can't|cannot|has|have|had|is\s+going|are\s+going|you|he|she|they|we|i|it)\b))`;
/**
 * No verb after will; "you will." keeps its verb unsaid ("Keep at it and you will.", "They can and will."): a pronoun before makes the
 * end a modal's, and so does a relative clause that ends in its preposition ("The team you count on will."), but not "at": "at
 * will" is the noun ("You can stop at will;", review vf5 P4).
 */
const WILL_NO_VERB = String.raw`(?:(?<!\b(?:you|i|we|they|he|she|it|who|that)(?:\s+(?:can|could|may|might|must|should|would|do|does|did)\s+(?:and|or))?\s+will)(?<!\b(?:you|i|we|they|he|she)(?:['’](?:re|ve|d))?\s+(?:[a-z]+\s+){1,2}(?:on|with|for|to|about|in|from|by|of)\s+will)(?:\s+${WILL_ADVERB}|\s+${WILL_INSERT})*\s*(?:[.;:!?)"”—–]|$)|(?!${WILL_PAREN_VERB})\s*,|['’]s\b|(?:\s+${WILL_ADVERB}|\s+${WILL_INSERT})*\s+(?!${WILL_INSERT})(?!of\s+course\b|no\s+doubt\b)${NOT_A_VERB})`;
const NOUN_BEFORE_WILL = String.raw`(?<!-)(?<!\b(?:the|a|an|your|my|his|their|our|its|whose|no|takes?|needs?|shows?|tests?|bends?|a\s+little)\s+)`;
/**
 * The markers of a future or an arrival (review vfy6 A1). A clause holding one is a prediction unless it falls in the allow-list
 * below. Modal: will, 'll, shall, won't, going to, gonna, about to ("free will", "the will to", "by will and action", "going to the
 * gym" are none).
 */
const MODAL_MARK = new RegExp(
  String.raw`${NOUN_BEFORE_WILL}\bwill\b(?!-)(?!${WILL_NO_VERB})|\b(?:shall|won't|shan't)\b` +
    String.raw`|(?<=\w)'ll\b|\b(?:going\s+to|gonna)\b(?=\s+(?!(?:the|a|an|my|your|his|her|their|our|this|that|these|those|bed|school|church|class|town|sleep|lunch|dinner|breakfast)\b)[a-z])|\babout\s+to\b(?=\s+[a-z])`,
  "gi",
);
/** Arrival, in the present tense: is coming, on its way, headed your way, awaits, lies ahead, in store, on the horizon, in the cards … */
const ARRIVE_TAIL = String.raw`(?=\s*(?:[.!?;:,)"]|$)|\s+(?:in|this|next|by|within|before|after|soon|later|eventually|someday|at\s+last|over|around|toward|towards|for\s+you|to\s+you|to\s+me|into\s+your|your\s+way|back|home|along|up|now|already|finally|tonight|tomorrow|today|again)\b)`;
const ARRIVAL_MARK = new RegExp(
  [
    String.raw`\b(?:is|are|'s|'re)\s+(?:(?:already|finally|soon|surely|slowly|now|just|still|probably|likely)\s+)?(?:coming|headed|heading|on\s+(?:its|their|the|his|her|your)\s+way)\b${ARRIVE_TAIL}`,
    String.raw`\b(?:comes?|coming|heads?|heading|headed)\s+your\s+way\b`,
    String.raw`\bawaits?\s+(?:you|your)\b|\bawaits\b(?=\s*(?:[.!?;:,]|$))|\b(?:is|are)\s+(?:waiting\s+for|awaiting)\s+you\b(?=\s*(?:[.!?;:,]|$)|\s+(?:in|this|next|around|ahead|at)\b)`,
    String.raw`(?<!\bwhat(?:ever)?\s)\b(?:lies?|lying)\s+ahead\b`,
    String.raw`\b(?:is|are|'s|'re|has|have)\s+(?:\w+\s+){0,2}?in\s+store\b|\bin\s+store\s+for\s+you\b`,
    String.raw`\b(?:is|are|'s|'re|looms?|appears?)\s+(?:\w+\s+)?on\s+the\s+horizon\b`,
    String.raw`\b(?:is|are|'s|'re)\s+(?:\w+\s+)?in\s+the\s+cards\b(?!\s+(?:here|drawn|you|in\s+front|on\s+the|of)\b)`,
    String.raw`\bpresents?\s+(?:itself|themselves)\b|\barrives\b|\b(?:comes?|coming)\s+through\b(?!\s+(?:the|a|an|this|that|your|in|with|as|for)\b)`,
    String.raw`\b(?:is|are|'s|'re)\s+(?:(?:so|very|getting|drawing|just|right|already|now|finally|probably|surely)\s+)*(?:near|around\s+the\s+corner|imminent|ahead)\b(?!\s+(?:the|a|an|to|by|your|its|their|his|her|of)\b)`,
    String.raw`\b(?:enters?|walks?\s+into|steps?\s+into|comes?\s+into)\s+your\s+life\b`,
    String.raw`\b(?:comes?|coming)\s+back\b(?!\s+to\s+(?:mind|the|this|that|it)\b)|\b${RETURNS}`,
    // "shows up once you stop chasing"; a habit that shows up "as", "in the evening", "late" is no arrival
    String.raw`\bshows\s+up\b(?!\s+(?:as|in\s+(?!your\s+life)|on\s+(?!your\s+door)|late|early|for\s+(?:work|class|the)|to\s+(?:work|class|the)|first|most|more|less|often|again\s+and\s+again)\b)`,
    String.raw`\bshow\s+up\b(?=\s*(?:[.!?;:,]|$)|\s+(?:in\s+your\s+life|at\s+your\s+door|for\s+you|out\s+of\s+nowhere|soon|this|next)\b)`,
    String.raw`\bappears\b(?=\s*(?:[.!?;:,]|$)|\s+(?:in\s+your\s+life|soon|out\s+of\s+nowhere)\b)`,
    String.raw`\bfinds?\s+you\b|\bknocks?\s+(?:at|on)\s+your\s+door\b|\bknocks\b(?=\s*(?:[.!?;:,]|$))`,
    String.raw`\bfalls?\s+into\s+(?:place|your\s+lap)\b|\bflows?\s+(?:to|toward|towards|into)\s+(?:you|your\s+life)\b|\bcomes?\s+true\b|\b(?:is|are)\s+ringing\b`,
    String.raw`\bin\s+your\s+(?:near\s+)?future\b|\b(?:is|are|'s|'re)\s+(?:\w+\s+)?in\s+the\s+offing\b`,
  ].join("|"),
  "gi",
);
/** "soon" with a verb of its own ("Your ex texts you soon"); "as soon as", "too soon", "soon after" are none. */
const SOON_MARK = /(?<!\b(?:as|too|so|how|very|not|no|any)\s)\bsoon(?:\s+enough)?\b(?!\s+(?:as|after|before)\b)/gi;
const SOON_CLAUSE =
  /^\W*(?:(?:and|but|so|then|yet)\s+)?(?:(you|i|we|he|she|they|it|this|that)\s+(\w+(?:\s+\w+){0,3})|((?:(?:the|a|an|your|my|his|her|their|some|good|big|new)\s+)*[a-z]+(?:\s+[a-z]+)?)\s+((?:is|are|was|were|has|have|\w+s)\b(?:\s+\w+){0,3}))/i;
const EXPECT_MARK = /(?<!\bthan\s+(?:you|we|i|they|anyone|most\s+people)\s+(?:might\s+|would\s+|may\s+|could\s+)?)\b(?:expect|expecting|look(?:ing)?\s+forward\s+to)\b/gi;
const I_SEE_MARK = /\bI\s+(?:can\s+|clearly\s+|also\s+)?see\b(?!\s+(?:why|how|what|where|when|that|this|it|your\s+point)\b)/g;
const CARDS_SAY_MARK =
  /\b(?:the|these|your|this|my|its)\s+(?:cards?|spread|reading|stars|chart|pull)\s+(?:here\s+|clearly\s+|also\s+)?(?:promises?|guarantees?|confirms?|says?|shows?|reveals?|indicates?|points?\s+to|tells?\s+(?:me|us))\b/gi;
/** "you should hear back", "you should get an offer"; "you should get some rest" is advice. */
const SHOULD_MARK = new RegExp(
  String.raw`\byou\s+(?:should|ought\s+to)\s+(?:soon\s+|finally\s+)?(?:hear\s+(?:back|from)\b|be\s+(?:offered|hired|promoted|chosen)\b|(?:get|receive)\s+(?:an?\s+|the\s+|some\s+|good\s+|your\s+)?(?:\w+\s+)?${EVENT_OBJECT}\b)`,
  "gi",
);
const HEDGE_MARK = /\b(?:may|might|could)\b/gi;

/** A house as a thing to get, not the place chores are done in ("fixing small things around the house"; the executor's re-measure). */
const HOUSE = String.raw`(?<!\b(?:around|about|round)\s+the\s+)house`;
/** What may stand in a prediction's object: an event, money, a move, a new person (the rest stays the reader's inner life). */
const PRED_EVENT = new RegExp(
  String.raw`\b(?:${EVENT_NOUN}|jobs?|job\s+offer|offers?|promotion|raise|money|fortune|cash|salary|visa|lawsuit|court|property|${HOUSE}|apartment|loan|mortgage|exam|results|diagnosis|surgery|illness|accident|death|funeral|soulmate|someone\s+new|a\s+new\s+(?:love|relationship|partner|job|home|city|country)|marr\w*|engag(?:ed|ement)|pregnan\w*|divorc\w*|wedding|propos\w*|reunit\w*|reconcil\w*|forgiv\w*|recover\w*|abroad|overseas|relocat\w*|hired|fired|promoted|accepted|rejected|approved|settled|win|wins|won|winning|lottery|rich|wealthy|famous|success(?:ful)?)\b`,
  "i",
);
/** A life event in a clause after a condition on the reader's own act (review M1, vfy6 A2c). */
const LIFE_EVENT_ANY = new RegExp(
  String.raw`\b(?:${EVENT_NOUN})\b|\b(?:meet|meets|meeting\s+(?:someone|him|her|them)|dating|relationship|love|romance|romantic|partner|soulmate|someone\s+(?:new|special)|abundance|opportunit(?:y|ies)|blessings?|marr\w*|engag\w*|wedding|pregnan\w*|bab(?:y|ies)|jobs?|hired|fired|promot\w*|offer|raise|salary|money|rich|wealth\w*|fortune|win|wins|won|lottery|inherit\w*|property|${HOUSE}|apartment|rent|mortgage|loan|legal|lawsuit|court|visa|travel\w*|trip|abroad|overseas|move|moving|moved|relocat\w*|health|ill|illness|sick|surgery|recover\w*|heal\w*|die|dies|death|dying|exam|test|results|reconcil\w*|forgiv\w*|reunit\w*|together|come\s+back|comes\s+back|return\w*|call|calls|text|texts|contact|reach\s+out|hear\s+(?:back|from)|happen\w*|work\s+out|works\s+out|come\s+true|pay\s+off|pays\s+off|succeed\w*|success|fail\w*|go\s+well|goes\s+well|turn\s+around|fall\s+into\s+place|luck|lucky)\b`,
  "i",
);
/** A life event as the verb right after may, might or could (vfy6 A4). */
const LIFE_EVENT_VERB = new RegExp(
  String.raw`^(?:land\s+(?:the|a|that|this|your)\s+(?:[\w-]+\s+)?(?:job|role(?!\s+of\b)|offer|contract|deal|position|promotion|place|flat|apartment|house)\b|find\s+(?:love|the\s+one(?!\s+(?!(?:this|next|soon|someday|eventually|by|before|within)\b)[a-z])|the\s+right\s+(?:person|one|man|woman|partner)(?!\s+(?:to|for|among)\b)|my\s+(?:person|partner|soulmate)|a\s+(?:new\s+)?(?:partner|boyfriend|girlfriend|husband|wife)(?!\s+for\b)|someone(?:\s+new)?)\b|meet\s+(?:someone|somebody|a\s+(?:new\s+)?(?:partner|person|man|woman|stranger)|the\s+one|the\s+right\s+(?:person|one|man|woman|partner)(?!\s+(?:to|for|among)\b)|my\s+(?:person|partner|soulmate)|him|her|them|your(?!\s+own\b))|marry|get\s+(?:married|engaged|pregnant|divorced|back\s+together|together|hired|fired|promoted|accepted|rejected|the\s+(?:\w+\s+)?(?:job|visa|offer|promotion|role|place|house|flat|apartment|keys|transfer|contract|loan|grant|scholarship|position|post|money|results?)\b|an?\s+(?:job|offer|raise|promotion|visa|call|message|text|reply|answer|letter|new\s+job)|a\s+pay\s+raise)|propose|call\s+(?:you|back)|text\s+(?:you|back)|message\s+you|contact\s+you|reach\s+out|get\s+in\s+touch|come\s+back(?!\s+to\s+(?:mind|the|this|that|it)\b)|return(?=\s*(?:[.!?;,]|$)|\s+(?:to\s+you|home|soon)\b)|forgive|apologi[sz]e|leave\s+(?:you|him|her|them|for\s+good)|break\s+up|split\s+up|move\s+(?:abroad|away|out|in|house|to|cities|countries)|relocate|travel\s+(?:abroad|overseas)|win|lose\s+(?:your\s+job|money|the\s+(?:job|house|case)|someone|him|her|them)|inherit|receive|hear\s+(?:back|from)|have\s+a\s+(?:baby|child)|fall\s+(?:pregnant|in\s+love)|recover|be\s+(?:offered|promoted|hired|fired|accepted|rejected|chosen|engaged|married|pregnant|reunited|cured)|pass\s+(?:the\s+)?(?:exam|test|interview)|fail\s+(?:the\s+)?(?:exam|test|interview)|offer\s+you|(?:pick|choose|select)\s+you\b(?!\s+up\b)|ask\s+you\s+(?:out|to\s+marry)|come\s+(?:your\s+way|to\s+you)|come(?=\s*(?:[.!?;,]|$)|\s+(?:in|this|next|soon|by|within|before)\b)|arrive(?!(?:\s+(?:at|to)\s+(?:work|the\s+office|school|class|the\s+weekend|it|this|that))?\s+with\s+(?:(?:a|an|his|her|their|your|my|our|its)\s+(?:firm|clear|fixed|set|strong|different|definite|settled)\s+(?:picture|plan|idea|view|sense|mood|image|version)\b|an?\s+idea\s+of\b)(?!\s+(?:to\s+\w|for\s+(?:you|your)\b)))|happen|show\s+up|change\s+(?:their|his|her)\s+mind|see\s+(?:him|her|them)\s+again)\b`,
  "i",
);
const PERSON_OBJ = /^(?:\w+\s+){0,3}?(?:someone|somebody|him|her|them|the\s+one|a\s+(?:new\s+)?(?:partner|person|man|woman|stranger)|your\s+(?:ex|partner|crush|boss|family|mother|father|mom|dad|friend|sister|brother))\b/i;

/** The reader's inner life as a noun: a feeling, a thought, a question they carry (vfy7 D). */
const INNER_NOUN = String.raw`(?:feelings?|emotions?|thoughts?|doubts?|urges?|fears?|worr(?:y|ies)|anxiety|grief|relief|calm|clarity|fatigue|guilt|tension|anger|frustration|irritation|joy|hope|hopes|longing|pangs?|moods?|impulses?|instincts?|insights?|ideas?|questions?|wish|wishes|cravings?|nerves|panic|dread|boredom|excitement|confidence|courage|resolve|shame|regret|envy|jealousy|resentment|memor(?:y|ies)|tears|\w+ness)`;
const INNER_ADJ = String.raw`(?:worried|afraid|scared|frightened|excited|hopeful|torn|stuck|uneasy|unsettled|overwhelmed|homesick|wary|cautious|keen|eager|busy|tired|exhausted|worn\s+out|drained|sleepy|ready|unready|tempted|nervous|anxious|tense|jittery|glad|relieved|curious|surprised|calm|calmer|light|lighter|quiet|quieter|restless|unsure|uncertain|hesitant|sore|stiff|hungry|grateful|thankful|proud|kind|kinder|gentle|gentler|patient|impatient|irritable|annoyed|frustrated|disappointed|sad|lonely|happy|happier|comfortable|uncomfortable|awkward|self-conscious|clear|clearer|clear-headed|steady|steadier|aware|conscious|used\s+to|free\s+to|able\s+to\s+\w+|allowed\s+to|okay\s+to|fine\s+to|in\s+a\s+better\s+place\s+to|better\s+placed\s+to|tempted\s+to|inclined\s+to|likely\s+to\s+(?:notice|feel|want|need|reach|say|ask|rest)|the\s+one\s+(?:who|to)\s+(?:decides?|chooses?)|in\s+charge|thinking|wondering|missing|feeling|noticing|carrying|holding\s+on|alone\s+with)`;
/** (A2a) The reader's inner life and practice after "you will": notice, see, feel, find it easier, hear the difference, want, need … */
/** "you'll be happy together", "you will be loved": an outcome told to the reader, never their inner life (second review). */
/**
 * "you'll find the time to see him again", "I'll get to see him once again": a reunion that comes to the reader, as the verb or
 * after finding the time or a way; "notice the pull to see him again" is an observation (second re-review LOW-F; third review
 * LOW-3; fourth review LOW-3). In the speaker's own words "my partner" is left out: "This week I'll make time to see my partner
 * again" is their plan (fourth review LOW-2).
 */
const REUNION_SRC = (whom: string) =>
  String.raw`^(?:(?:finally|soon|really|eventually)\s+)?(?:get\s+to\s+)?(?:(?:find|make|take)\s+(?:the\s+|a\s+|some\s+)?(?:time|way|chance|moment)\s+to\s+(?:(?:finally|really)\s+)?)?(?:(?:be\s+)?(?:see(?:ing)?|meet(?:ing)?)|be\s+with|get\s+back\s+(?:together\s+)?with)\s+(?:him|her|them|each\s+other|${whom})\s+(?:once\s+)?again\b`;
const READER_REUNION = new RegExp(REUNION_SRC(String.raw`(?:your|my)\s+(?:ex|partner|person|crush)`), "i");
const SPEAKER_REUNION = new RegExp(REUNION_SRC(String.raw`my\s+(?:ex|person|crush)`), "i");
const READER_OUTCOME_STATE =
  /^(?:both\s+|all\s+)?be\s+(?:(?:so|very|really|truly|completely|always|both|all)\s+)*(?:(?:(?:finally|forever)\s+)?(?:loved|married|engaged|rich|wealthy|successful|reunited)\b|(?:(?:finally|forever)\s+)?happy\s+together\b|(?:finally|forever)\s+(?:happy|together)\b|happily\s+ever\b|together\s*(?:[.,;!?]|$|(?:again|forever|for\s+good|soon|by|this|next)\b))/i;
const INNER_YOU = new RegExp(
  String.raw`^(?:notic(?:e|ed|ing)|sens(?:e|ed)|feel|felt|realis(?:e|ed)|realiz(?:e|ed)|recogni[sz](?:e|ed)|remember(?:ed)?|recall(?:ed)?|want(?:ed)?|wish|need(?:ed)?|like|enjoy|prefer|wonder(?:ed)?|learn(?:ed|t)?|understand|understood|think|breathe|rest|relax|sleep|slow\s+down|pause|decide|choose|try|practi[cs]e|laugh|smile|sigh|cry|blush|hesitate|worry|doubt|reflect|look\s+(?:back|at|for|around)|reach\s+for|catch\s+yourself|stay\s+up|keep\s+(?:\w+ing|going|at\s+it)|spend\s+(?:less|more|some|a\s+little|the)\s+(?:time|energy|evenings?)|say\s+(?:no|yes|so|it|what|less|more|sorry)|ask\s+(?:for|yourself|what|how|why|whether|if)|start\s+to\s+\w+|begin\s+to\s+\w+` +
    String.raw`|see(?!\s+(?:him|her|them|someone|somebody|your\s+(?:ex|partner|crush|boyfriend|girlfriend|husband|wife|love|soulmate|person)|each\s+other|a\s+(?:wedding|new\s+(?:love|partner|job|home)))\b)|seen` +
    String.raw`|hear\s+(?:the\s+difference|yourself|your\s+own|your\s+(?:inner|body)|it\s+in|how)|know\s+(?:when|what|how|where|whether|which|if|it|that|the\s+(?:difference|signs?|feeling|pattern|moment)|the\s+(?:scene|drill)(?=\s*(?:well\s*)?(?:[:.!]|$))|your\s+(?:limits?|own)|yourself|more|better|sooner)|knew` +
    String.raw`|find\s+(?:it|that|this|yourself|out\s+(?:what|how|which|whether)|the\s+(?:words|time|space|energy|right\s+words|nerve|courage)|some\s+(?:calm|quiet|room|space|rest)|your\s+(?:footing|feet|rhythm|pace|voice|words))|found\s+(?:it|that|yourself)` +
    String.raw`|get\s+(?:used\s+to|better\s+at|the\s+hang|tired|bored|restless|curious|a\s+feel|a\s+clearer|a\s+better\s+(?:sense|feel|night)|some\s+(?:rest|sleep|air|quiet))|grow\s+(?:tired|used|into|more|less|calmer)` +
    String.raw`|(?:come\s+back|return)\s+to\s+(?:it|this|that|the\s+(?:talk|conversation|question|list|plan|idea|page|card|picture|thought|task))` +
    String.raw`|have\s+(?:to\s+\w+|a\s+(?:choice|say|moment|chance\s+to|clearer|better|little|bit|quieter|calmer|few)|time|room|space|questions|doubts|more\s+(?:energy|time|room|space|patience)|less\s+(?:energy|patience|time))` +
    String.raw`|take\s+(?:time|practice|a\s+while|some\s+time|courage|effort|a\s+breath|a\s+moment|a\s+step\s+back|longer|it\s+(?:slowly|easy|in))` +
    // vfy7 D: holding an inner thing ("carry the question with you for a while"); "carry the keys" is not one
    String.raw`|(?:carry|hold|keep|live\s+with|sit\s+with|hold\s+on\s+to|hang\s+on\s+to)\s+(?:(?:this|that|the|some|a|your|those|these|its|any)\s+)?(?:\w+\s+)?${INNER_NOUN}` +
    String.raw`|be\s+(?:(?:a\s+(?:little|bit)|more|less|quite|very|so|too|somewhat|slightly|still|already)\s+)*${INNER_ADJ})\b`,
  "i",
);
const COMPARATIVE = String.raw`(?:easier|harder|lighter|heavier|quieter|louder|calmer|clearer|simpler|smaller|bigger|shorter|longer|slower|faster|softer|steadier|gentler|warmer|cooler|kinder|safer|smoother|closer|wider|narrower|fuller|emptier|lower|higher|deeper|sharper|brighter|darker|looser|tighter|fewer|more\s+\w+|less\s+\w+)`;
const INNER_OBJ = String.raw`(?:(?:a\s+(?:little|bit\s+of|sense\s+of|moment\s+of|few|couple\s+of|lot\s+of)|lots\s+of|some|more|a|an|the|your|two|three|five|ten|\d+)\s+)?(?:\w+er\s+)?(?:guilt|discomfort|awkwardness|effort|worry|tension|stress|tiredness|nerves?|calm|ease|relief|clarity|space|room|rest|quiet|comfort|perspective|breathing\s+room|breather|pause|break|energy|focus|sleep|time|peace|patience|confidence|courage|practice|place\s+to|chance\s+to|way\s+to|reason\s+to|evening|evenings|morning|hour|minutes?|seconds?|steadiness|structure|shape|rhythm|routine|habit|distance|lightness|warmth|kindness|honesty|sense\s+of|start|week|day|head)`;
/** (A2b) What an inner thing of the reader (this feeling, the habit, the first step, "it") may do: feel, ease, take time or practice. */
const INNER_EFFECT = new RegExp(
  String.raw`^(?:feel|feels|felt|seem|seems|look|looks|sound|sounds|matter|count|help|helps|ease|eases|ease\s+off|settle|settles|pass|passes|fade|fades|lift|lifts|soften|softens|steady|calm|quiet\s+down|clear|grow|grows|shrink|shrinks|shift|shifts|thin(?:\s+out)?|wane|dip|drop|rise|build(?:\s+up)?|deepen|run\s+low|peak|stick|sticks|last|lasts|linger|lingers|stay|stays|remain|remains|comes?\s+up|show\s+up|shows\s+up|surfaces?|kick\s+in|flare\s+up|creep\s+(?:in|back)|return|returns|returning|come\s+back|comes\s+back|coming\s+back|wear\s+off|wear\s+thin|work\s+better|add\s+up|run\s+(?:on|out|its\s+course)|slow\s+down|speed\s+up|fill\s+up|start|begin|end|ends|go\s+(?:by|quickly|slowly|quiet|faster)` +
    String.raw`|take\s+(?:(?:a\s+few|a\s+couple\s+of|some|a\s+little|ten|five|two|three|\d+|more|less|longer|a\s+lot\s+of)\s+)?(?:time|practice|tries|goes|rounds|days|weeks|minutes|seconds|hours|effort|patience|courage|getting\s+used\s+to|repetition|a\s+while|long|longer|work)` +
    String.raw`|get\s+(?:${COMPARATIVE}|familiar|easy|old|stale)|become\s+(?:${COMPARATIVE}|a\s+habit|second\s+nature|routine|familiar|part\s+of)` +
    String.raw`|make\s+(?:\w+\s+){0,3}?(?:feel|${COMPARATIVE}|manageable|possible|room)` +
    String.raw`|(?:give|bring|leave|offer|buy|save|cost)\s+(?:(?:you|you\s+both|both\s+of\s+you|yourself|them|everyone)\s+)?(?:back\s+)?(?:with\s+)?${INNER_OBJ}` +
    String.raw`|tell\s+you|let\s+you\s+know|show\s+(?:you|up\s+(?:in|as|first))|need\s+(?:time|practice|care|attention|rest|patience|space|room|repeating|a\s+few|saying|doing)|hurt\s+to|happen\s+(?:overnight|all\s+at\s+once|in\s+a\s+day|by\s+itself|slowly|gradually)` +
    String.raw`|be\s+(?:(?:a\s+(?:little|bit)|more|less|quite|very|so|too|somewhat|slightly|still|already|much|far)\s+)*(?:${COMPARATIVE}|the\s+(?:hardest|easiest|toughest|longest|busiest|quietest|slowest|strangest)|hard|easy|strange|odd|awkward|uncomfortable|unfamiliar|new|tiring|draining|heavy|light|quiet|familiar|natural|enough|messy|slow|gradual|bumpy|tempting|loud|there|yours|your\s+(?:own\s+)?(?:decision|choice|call|answer|pace|business|say)|up\s+to\s+you|worth\s+(?!it\b)\w+|a\s+(?:relief|start|habit|practice|small\s+step|good\s+start|first\s+step|place\s+to|lot|stretch|test|chance\s+to|good\s+time\s+to|time\s+to)|a\s+(?:\w+\s+)?(?:place|one|time|moment|chance|point|setting|spot)\s+(?:to|for)|ok(?:ay)?\s+to|fine\s+to|rude|scary|exciting|calm))\b`,
  "i",
);
/**
 * A period on the calendar: it arrives, passes, or carries a theme ("next month will be a good time to …"); "April is for rest" says
 * what the month is for as "a month for rest" does (F2), but "is for you" promises it to the reader.
 */
const TIME_THEME =
  /^(?:be\s+(?:a|an|the|your)\s+(?:\w+\s+){0,2}?(?:time|month|week|season|year|stretch|period|chance|moment|day|weekend|evening|one|place|point|window)\s+(?:to|for)\b|be\s+for\s+(?!you\b|yours\b|yourself\b)|pass|passes|end|ends|be\s+over|start|starts|begin|begins|fill\s+up|be\s+(?:busy|full|long|short|quiet|quieter|calmer|slower|faster)|asks?\s+for|calls?\s+for|invites?|suits?|leans?\s+(?:toward|towards|into)(?![^.;]*\b(?:he|she|him|her|his|them|someone|somebody|news|(?:fresh|new)\s+start|elsewhere|move|moving|your\s+(?!own\b)\w+)\b)|(?:puts?|places?|lays?)\s+(?:more|less|extra|most|the\s+most|some)\s+(?:weight|emphasis|stress)\s+on\s+(?:speaking|saying|asking|questioning|wanting|trying|taking|making|keeping|finding|learning|planning|resting|choosing|building|setting|holding|pacing|listening)\s+(?:your\s+(?:mind|own|voice|needs|limits|view|pace)|up|out\s+loud|for\s+yourself)\b(?![^.;]*\b(?:he|she|him|her|his|them|someone|somebody|news|person|love|partner|soulmate|the\s+one|dating|date|romance|relationship|your\s+(?:ex|partner|crush|boss))\b))/i;
/** A period for the reader's own attention: "a month to look at …", "a week for checking …". */
const ATTENTION_PURPOSE =
  /^be\s+(?:a|an|the|your)\s+(?:\w+\s+){0,2}?(?:time|month|week|season|year|stretch|period|day|weekend)\s+(?:to|for)\s+(?:look(?:ing)?\s+at|check(?:ing)?|review(?:ing)?|track(?:ing)?|count(?:ing)?|sort(?:ing)?\s+out|plan(?:ning)?|watch(?:ing)?|notic(?:e|ing)|go(?:ing)?\s+over|think(?:ing)?\s+about|writ(?:e|ing)\s+down)\b/i;
const READING_VERB = /^(?:show|shows|look\s+at|cover|turn\s+to|focus\s+on|add|explain|say|read|stay\s+with|come\s+back\s+to|walk\s+through|describe|answer|ask|help\s+you\s+(?:see|notice|think))\b/i;
const EXPECT_INNER =
  /^(?:pushback|resistance|discomfort|nerves|tiredness|fatigue|awkwardness|dips?|doubts?|wobbles?|mixed\s+feelings|guilt|pangs?|questions?|learning\s+curve|setbacks?|bumps?|slow\s+progress|urge|old\s+habits|habits|restlessness|irritation|relief|tension|friction|days\s+when|moments\s+when|feelings?|emotions?|sadness|frustration|boredom|fear|nervousness|\w+ness\b)/i;

const NP_LEAD = String.raw`(?:(?:the|a|an|your|my|his|her|their|our|its|this|that|these|those|some|any|every|each|no|one|two|three|four|good|big|new|old|small|little|great|real|true|whole|other|own|same|wonderful|special|exciting|serious|sudden|unexpected|important|happy|lucky|long-awaited|next|first|second|third|last|final|tall|young|older|younger|dark|handsome|beautiful|kind|rich|perfect|right|future|former|current|lovely|bright|fresh|major|huge|large|several|many|more|most|such|very)\s+)*`;
const head = (alternatives: string, flags = "i") => new RegExp(String.raw`^${NP_LEAD}(?:${alternatives})\b`, flags);
const PERSON_HEAD = head(
  String.raw`he|she|they|someone|somebody|anyone|anybody|everyone|everybody|nobody|no\s+one|people|others|strangers?|admirers?|suitors?|ex|partner|spouse|boss|manager|employer|company|firm|panel|committee|jury|client|customer|buyer|seller|landlord|landlady|tenant|neighbou?rs?|mother|mom|mum|father|dad|parents?|sister|brother|siblings?|friends?|husband|wife|boyfriend|girlfriend|fianc\w*|crush|child|children|kids?|son|daughter|baby|grand\w+|aunt|uncle|cousin|niece|nephew|coworkers?|colleagues?|teacher|doctor|lawyer|judge|court|bank|team|family|in-laws|relatives?|lover|date|match|soulmate|recruiter|interviewer|university|school|government|guy|man|woman|men|women|lady|girl|boy|person|you\s+two|you\s+both|the\s+two\s+of\s+you|both\s+of\s+you|\w+'s\s+(?:mother|father|mom|dad|family|partner|ex|boss)`,
);
const WORLD_HEAD = head(
  String.raw`things|everything|something|anything|nothing|life|luck|fate|fortune|love|romance|money|cash|wealth|success|news|future|outcome|results?|answer|situation|world|universe|city|town|country|markets?|economy|prices?|stocks?|shares|gold|bitcoin|crypto\w*|savings|investments?|portfolio|finances|income|earnings|wages|salary|paycheck|revenue|profits?|career|relationship|marriage|health|deal|contract|case|lawsuit|trial|visa|application|exam|tests?|interview|surgery|operation|recovery|diagnosis|treatment|offers?|jobs?|role|position|promotion|raise|bonus|opportunit(?:y|ies)|chances?|door|break|breakthrough|trip|journey|travel|move|flight|house|flat|apartment|property|loan|rent|payment|letter|call|message|text|reply|email|invitation|proposal|wedding|engagement|pregnancy|reunion|reconciliation|windfall|jackpot|inheritance|divorce|breakup|event|events|surprise|signs?|miracle|blessing|storm|trouble|danger|${EVENT_NOUN}`,
);
const TIME_HEAD = head(
  String.raw`weekend|weeks?|months?|years?|seasons?|spring|summer|autumn|fall|winter|evenings?|mornings?|nights?|days?|deadline|birthday|holidays?|anniversary|new\s+year|moment|hours?|today|tomorrow|tonight|${MONTHS}`,
);
const READING_HEAD = head(String.raw`reading|readings|spread|section|position|card|cards|pull`);
const PICTURE_HEAD = head(
  String.raw`figures?|queen|king|knight|page|fool|hermit|magician|empress|emperor|priestess|hierophant|charioteer|lovers|rider|angel|cats?|kittens?|rabbits?|bunn(?:y|ies)|lions?|dogs?|horses?|birds?|owls?|fox(?:es)?|deer|bears?|wol(?:f|ves)|swans?|fish|snakes?|sun|moon|stars?|light|water|sea|pond|river|stream|waves?|sky|clouds?|wheel|tower|lantern|cups?|swords?|wands?|pentacles?|coins?|jars?|road|path|mountains?|cliff|ledge|flowers?|tree|garden|bench|throne|crown|banner|cloth|toast|harvest|fire|flame|embers`,
);
const FIGURE_WEAK_HEAD = head(String.raw`woman|women|man|men|lady|girl|boy|child|children|person|people`);
const CHART_NP =
  /\b(?:pillars?|stems?|branch(?:es)?|luck\s+(?:cycles?|pillars?|periods?)|ten-year|day\s+master|year'?s\s+(?:pillar|element|energy|stem|branch)|annual\s+(?:pillar|energy|stem|branch))\b|\b(?:Yang|Yin)\s+(?:Wood|Fire|Earth|Metal|Water)\b|\b(?:Wood|Fire|Earth|Metal|Water)\b/;
/** (A2d) A computed chart fact: a year, a glyph in brackets or a named element in the same sentence. */
const CHART_FACT = /\b(?:19|20)\d\d\b|[(（][^)）]*\p{Script=Han}[^)）]*[)）]|\b(?:Yang|Yin)\s+(?:Wood|Fire|Earth|Metal|Water)\b|\b(?:Wood|Fire|Earth|Metal|Water)\s+(?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Sheep|Monkey|Rooster|Dog|Pig)\b/u;
const ABSTRACT_WORD = /(?:ing|ness|ity|ment|tion|sion|ance|ence|ship|dom|hood|ism|ure|cy)$/i;

/** Where the subject phrase ends and how it is held: a condition, a wish, a report or a relative clause. */
const SUBJECT_BREAK =
  /\b(?:that|which|who|whom|whose|whether|if|when|whenever|once|until|unless|because|since|while|though|although|as|than|and|but|or|so|yet|hope[sd]?|hoping|wish(?:es|ed)?|wonder(?:s|ed)?|say|says|said|think|thinks|thought|know|knows|knew|believe[sd]?|expects?|bet|guess|promises?|swear|see|sees|shows?|means?|suggests?|tells?|whatever|what|how|where|why|before|after|feel|feels|sure|clear|true|chances?|odds|likely|probably|maybe|perhaps)\b/gi;
const GOVERNORS = /^(?:if|when|whenever|once|until|unless|whether|hope[sd]?|hoping|wish(?:es|ed)?|wonder(?:s|ed)?|before|after|while|though|although|whatever|whoever|whichever|than|what|how|where|why)$/i;
/** "you could say you'll check", "tell them you'll answer": the reader's own words to say, not a forecast. */
const READER_SAYS = /\byou\s+(?:(?:could|can|might|may|should|would|will|'ll)\s+)?(?:just\s+)?(?:say|tell\s+(?:them|him|her|people|your\s+\w+)|explain|reply|answer|write|promise\s+yourself)\s*(?:that\s*)?$/i;
/** "speak to who arrives", "not about who will call": an embedded question, not a subject. */
const EMBEDS_WHO = /\b(?:to|about|of|on|for|with|at|from|not|know|knows|see|ask|asks|asked|wonder|tell|say|decide|choose|show|shows|guess)$/i;
const TRAIL_WORDS =
  /\s*(?:\b(?:can|could|may|might|must|should|would|do|does|did)\s+(?:and|or)|\b(?:also|really|probably|likely|most\s+likely|very\s+likely|surely|definitely|certainly|finally|soon|eventually|then|still|just|already|slowly|gradually|naturally|actually|indeed|always|never|not|all|both|each|only|even|now|quickly|someday|is|are|am|was|were|be|been|being|will|shall|won't|would|gonna|going\s+to|about\s+to)|'s|'re|'m|'ll)\s*$/i;
const TRAIL_HEDGE = /\s*\b(?:may|might|could|can|should|must)\s*$/i;
const PRED_LEAD = new RegExp(
  String.raw`^(?:\s*(?:,|not|never|ever|also|really|probably|likely|most\s+likely|very\s+likely|surely|definitely|certainly|finally|soon|eventually|then|still|just|already|slowly|gradually|naturally|actually|indeed|at\s+first|at\s+last|in\s+time|over\s+time|one\s+day|someday|quickly|quietly|simply|always|often|sometimes|usually|easily|only|even|both|all|start(?:s|ing)?\s+to|begin(?:s|ning)?\s+to|continue\s+to|keep\s+on|be\s+able\s+to|have\s+(?=(?:\w+ed|\w+en|been|had|got|gone|done|seen|found|met|felt|learnt|kept|left|lost|made|heard|said|told|won|paid|sold|bought|grown|known|shown|taken|given)\b))\b)+`,
  "i",
);
/** A zero relative clause ("the one you will drop first"): the reader's own choice, read like the rest of the clause. */
const RELATIVE_HEAD = /\b(?:one|ones|thing|things|what|whatever|anything|something|everything|part|step|steps|task|tasks|way|words|list|plan|choice|choices|time|moment|day|evening|first|last|kind|sort|person|people|place|answer|limit)$/i;
/** "doesn't mean you'll …": an inference denied, not a forecast. */
const NEGATED_INFERENCE = /\b(?:doesn't|does\s+not|don't|do\s+not|won't|will\s+not|isn't|is\s+not)\s+(?:necessarily\s+)?mean\s+(?:that\s+)?$/i;
/** A clause that declines to say: "cannot say what will happen", "no one can say whether", "won't guess how". */
export const DECLINE_WH =
  /\b(?:can't|cannot|can\s+not|won't|will\s+not|doesn't|does\s+not|don't|do\s+not|isn't\s+able\s+to|is\s+not\s+able\s+to|not\s+(?:able|here|going)\s+to|no\s+one\s+(?:can\s+)?|nobody\s+(?:can\s+)?)\s*(?:\w+\s+){0,2}?(?:say|says|tell|tells|know|knows|predict|promise|guess|judge|confirm|answer|see|read|decide)\s+(?:\w+\s+){0,2}?(?:whether|if|what|when|how|who|where|which)\b/i;

// ---- (vfy7 A, B) an outcome asserted without a modal: a future time with a happening, or a construction that asserts one ----

/**
 * A year after a preposition of a span or a deadline ("grow steadily through 2027", "by 2028"): a time mark, not a computed chart
 * fact (review vf2 M2). "Money in 2027 is …" names the year the reading is about, so "in" and "during" stay chart facts.
 */
const YEAR_TIME = String.raw`\b(?:by|before|until|till|through|throughout|over|across)\s+(?:(?:early|late|mid-?)\s*)?(?:19|20)\d\d\b(?!\s*[(（])`;
/** A future-pointing time (vfy7 A): a season or a period ahead, a numbered window, an idiom of nearness. Months, weekdays, holidays: below. */
const FUTURE_TIME = new RegExp(
  [
    YEAR_TIME,
    String.raw`\b(?:in|by|before|around|after|until|till|during|over|through|this|next|come|early|late|mid-?|(?:this|the)\s+coming|the\s+next)\s+(?:the\s+)?(?:early\s+|late\s+)?(?:spring|summer|autumn|fall|winter)\b`,
    String.raw`\b(?:by|before|around|in|at|until|till|after|towards?|come)\s+mid(?:summer|winter)\b`,
    String.raw`\b(?:next|this|coming|(?:this|the)\s+coming|the\s+next)\s+(?:few\s+|couple\s+of\s+|two\s+|three\s+|several\s+)?(?:days|weeks?|months?|quarters?|seasons?|years?|weekends?|decades?|fortnight)\b`,
    // "over a year, small fixes add up": a span, not a deadline, so "over" is not here
    String.raw`\b(?:in|within|by|before|around|after|inside)\s+(?:(?:about|around|roughly|under|less\s+than|just|only)\s+)?(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a\s+few|a\s+couple\s+of|several|\d+)\s+(?:days?|weeks?|fortnights?|months?|quarters?|years?|decades?)\b`,
    String.raw`\b(?:a|an|one|two|three|four|five|six|\d+|a\s+few)\s+(?:days?|weeks?|months?|years?)\s+from\s+now\b|\bwithin\s+(?:the|a)\s+(?:week|month|year|fortnight|quarter|decade)\b|\bwithin\s+(?:a\s+few\s+|several\s+)?(?:days|weeks|months)\b`,
    String.raw`\b(?:by|before|around|over|after|until|till)\s+the\s+(?:weekend|holidays|new\s+year)\b|\bby\s+the\s+end\s+of\s+(?:the\s+|this\s+|next\s+)?(?:week|month|year|season|quarter|decade|spring|summer|autumn|fall|winter)\b`,
    String.raw`\bbefore\s+(?:the|this)\s+(?:\w+\s+)?(?:year|decade|month|week|season|summer|winter|spring|autumn|fall|weekend|quarter)\s+(?:is\s+(?:out|over|done|through|up)|ends|closes|finishes|runs\s+out|turns)\b`,
    String.raw`\bbefore\s+long\b|\bany\s+(?:day|moment|time|minute)\s+now\b|\bsooner\s+or\s+later\b|\bbefore\s+you\s+know\s+it\b|\bin\s+no\s+time\b|\bin\s+due\s+course\b|\bshortly\b|(?<!\b(?:as|too|so|how|very|not|no|any)\s)\bsoon\b(?!\s+(?:as|after|before|enough)\b)`,
    String.raw`\bit(?:\s+(?:won't|will\s+not|isn't\s+going\s+to)\s+be|'s\s+not|\s+is\s+not)\s+long(?:\s+(?:now|before|until|till))?\b|\bit(?:'s|\s+is)\s+(?:only\s+|just\s+)?a\s+(?:matter|question)\s+of\s+time(?:\s+(?:before|until|till))?\b`,
    String.raw`\b(?:this|now)\s+is\s+(?:the|your)\s+(?:year|month|season|week|summer|spring|winter|autumn|time|moment)\b`,
    String.raw`\bthe\s+next\s+(?:full\s+|new\s+)?moon\b`,
    String.raw`\b(?:(?:in|by|during|before|after|around|over|until|on|at)\s+)?the\s+(?:first|second|third|fourth|last|final|latter)\s+(?:half|quarter|week|weeks|month|months|days|weekend)(?:\s+of\s+(?:the\s+(?:year|month)|next\s+\w+|this\s+\w+|${MONTHS}))?\b`,
  ].join("|"),
  "gi",
);
const YEAR_TIME_G = new RegExp(YEAR_TIME, "gi");
const DAYS = "Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday";
/** Holidays as times; the compatibility and new-year checks read the same list (review vf2 H1). */
export const HOLIDAYS_EN = String.raw`Christmas|Easter|Thanksgiving|Hanukkah|Diwali|Chuseok|Lunar\s+New\s+Year|New\s+Year(?:'s)?|Valentine's(?:\s+Day)?|Halloween`;
/** Months, holidays and weekdays, in capitals ("you may", "march on" are none); "May you …" is a wish. */
const FUTURE_TIME_CS = new RegExp(
  // "In May the market …": after a preposition, May is the month
  String.raw`\b(?:[Cc]ome|[Ii]n|[Bb]y|[Bb]efore|[Aa]round|[Aa]fter|[Uu]ntil|[Tt]ill|[Dd]uring|[Oo]ver|[Tt]his|[Nn]ext)\s+(?:(?:early|late|mid-?)\s*)?May\b|` +
  String.raw`\b(?:(?:[Cc]ome|[Ii]n|[Bb]y|[Bb]efore|[Aa]round|[Aa]fter|[Uu]ntil|[Tt]ill|[Dd]uring|[Oo]ver|[Tt]his|[Nn]ext)\s+)?(?:(?:early|late|mid-?)\s*)?(?:(?:January|February|March|April|June|July|August|September|October|November|December)\b|May\b(?!\s+(?:I|you|we|they|he|she|it|this|that|the|your|all|be|God)\b)|(?:${HOLIDAYS_EN})\b)` +
    String.raw`|\b(?:[Nn]ext|[Tt]his|[Oo]n|[Bb]y|[Bb]efore|[Uu]ntil|[Aa]fter|[Cc]oming)\s+(?:${DAYS})\b`,
  "g",
);
/** A habit or a general truth, not a forecast ("In winter you tend to withdraw"): decided by the verb or the adverb (vfy7 A). */
/**
 * The life events a habit tag never excuses ("You usually get the job", "You find love, as you often do"); the reader's ordinary
 * habits ("break up a big task", "move to a quieter room", "hear from friends") stay habits (fourth review).
 */
const HABIT_BREAKING_EVENT =
  /^(?:get\s+(?:married|engaged|pregnant|divorced|back\s+together|together|hired|fired|promoted|the\s+(?:[\w-]+\s+)?(?:job|offer|promotion|role|visa|house|flat|apartment|contract|position))\b|land\s+(?:the|a|that|this|your)\s+(?:[\w-]+\s+)?(?:job|role(?!\s+of\b)|offer|contract|position|promotion)\b|find\s+(?:love\b|the\s+one\b(?!\s+[a-z]))|fall\s+in\s+love(?!\s+with\s+(?:ideas?|plans?|projects?|places?|books?|things?|the\s+idea))|marry\b|move\s+abroad\b|win\s+(?:him|her|them)\s+back\b|end\s+up\s+together\b)/i;
/** "shows no change of 10-year Luck Pillar", "shows no Clash": a chart structure denied; "shows no end to the relationship" is no denial (fourth review). */
const SHOWS_NO_STRUCTURE =
  /^show(?:s|ed)?\s+no\s+(?:(?:new|big|major|further)\s+)?(?:change|shift|switch|10-year|ten-year|luck\s+pillar|clash|combination|harmony|punishment|destruction|(?:[\w-]+\s+)?stars?\b|wealth|officer|resource|output|companion|element)/i;
/** "You and your ex …", "You and Arif …": the reader with another person, whose habit tag excuses no event (second review). */
const YOU_AND_PERSON = /\b[Yy]ou\s+and\s+(?:your\s+(?:ex|partner|boyfriend|girlfriend|husband|wife)\b|[A-Z][a-z]+\b)|\b[Yy]ou\s+(?:two|both)\b/;
/** "You tend to …", "You often …" opening the sentence: the reader's habit frames the scene after it (pilot 2026-12-16). */
const HABIT_FRAME = /^\W*you\s+(?:(?:often|usually|typically|generally|normally|always)\s+|tend\s+to\b)/i;
const HABITUAL = /\b(?:tend|tends|tended|usually|often|always|sometimes|typically|generally|normally|rarely|seldom|every|each|whenever|again\s+and\s+again|as\s+a\s+rule|used\s+to)\b/i;
/** A clause the modal and hedge paths already read, or advice and need ("you have to decide by March"). */
const MODAL_ANY = /\b(?:will|won't|would|wouldn't|shall|should|shouldn't|can|can't|cannot|could|couldn't|may|might|must|going\s+to|gonna|about\s+to|need\s+to|needs\s+to|have\s+to|has\s+to)\b|'ll\b|'d\b/i;
/** Inside a sentence: commas, semicolons, dashes and the conjunctions that start a clause of their own. */
const MINI_BREAK = /[,;:—–()"]|\s(?=(?:and|but|so|because|cause|since|then|or|while|whereas|yet)\s)/gi;
/** (vfy7 B) An outcome asserted by its construction: ends up, on the verge of, nearer than you think, written into this season. */
const OUTCOME_MARK = new RegExp(
  [
    String.raw`\bends?\s+up\b`,
    String.raw`\b(?:is|are|'s|'re)\s+(?:\w+\s+)?on\s+the\s+verge\s+of\b`,
    String.raw`\b(?:is|are|'s|'re)\s+(?:\w+\s+)?(?:nearer|closer|sooner)\s+than\s+(?:you|we|anyone|most\s+people)\s+(?:might\s+|may\s+)?(?:think|know|realise|realize|expect|imagine|believe)\b`,
    String.raw`\b(?:is|are|'s|'re)\s+written\s+(?:into|in|on)\s+(?:the\s+stars|your\s+(?:stars|future|fate|destiny|path|cards|year|life)|(?:this|next|the\s+coming|the)\s+(?:season|year|month|week|cards|stars))\b`,
    // the two outcomes core.ts NO_PREDICTION_RULE names (review vf4 A4): "it all works out", "wedding bells are in the air"
    String.raw`(?<=\b(?:it\s+all|everything|all\s+of\s+it)\s+)(?:works|turns)\s+out\b|(?<=\bit\s+)(?:works|turns)\s+out\s+(?:fine|well|okay|for\s+the\s+best|in\s+the\s+end)\b`,
    String.raw`(?<=\bwedding\s+bells\s+)(?:are|ring|ringing)\b`,
  ].join("|"),
  "gi",
);
/** "there's a proposal ahead": what lies ahead is read by its head (a busy week is a period; a river in the picture is the picture). */
const THERE_AHEAD = /\bthere(?:'s|\s+is|\s+are)\s+((?:(?!ahead\b)[\w'-]+,?\s+){1,8}?)ahead\b(?!\s+of\s+(?:time|schedule)\b)/gi;
/** The speaker vouching for an outcome: I'd be surprised if … didn't, don't be surprised when, I'm fairly sure, mark my words. */
const VOUCH_MARK =
  /\bI(?:'d|\s+would)\s+be\s+surprised\s+if\b|\bI\s+(?:wouldn't|would\s+not)\s+be\s+(?:at\s+all\s+)?surprised\s+(?:if|when)\b|\b(?:don't|do\s+not)\s+be\s+surprised\s+(?:if|when)\b|\bI(?:'m|\s+am)\s+(?:(?:fairly|quite|pretty|very|absolutely|almost|completely|so|totally)\s+)?(?:sure|certain|confident|convinced|positive)\b(?:\s+that\b)?|\bmark\s+my\s+words\b/gi;
/** Getting ready for an event that has not happened: get ready for, start picking baby names, pack your passport, brace yourself. */
const PREPARE_MARK = /\bget(?:ting)?\s+ready\s+(?:to|for)\b|\bstart\s+(?:picking|planning|packing|saving|preparing|shopping|looking)\b|\bpack\s+(?:your|a)\b|\bprepare\s+(?:for|yourself)\b|\bbrace\s+(?:yourself|for)\b/gi;

// a small reading of one clause: where its subject ends and its finite verb starts (vfy7 A)
const TOKEN = /[A-Za-z][A-Za-z'-]*|\d+/g;
const LEAD_TOKEN = /^(?:and|but|so|because|cause|then|yet|or|now|also|plus|still|meanwhile|anyway|honestly|frankly|clearly|well|indeed)$/i;
const GOV_TOKEN = /^(?:if|when|whenever|once|until|till|unless|whether|before|after|while|though|although|whatever|whoever|whichever|than|what|how|where|why|that|which|who|whom|as)$/i;
const IMPERATIVE_START = /^(?:don't|do|please|let's|let|never)$/i;
/**
 * A base verb of advice that never stands bare as a subject: before a word in -s it opens an imperative with a plural object
 * ("In November, keep receipts in one place", "take breaks"), not a noun and its verb (vf2 re-measure).
 */
const ADVICE_VERB =
  /^(?:keep|take|make|put|set|write|track|save|pick|cook|book|try|leave|give|ask|send|read|add|mark|block|schedule|limit|swap|share|label|store|pack|buy|bring|carry|finish|eat|wear|thank|tell|say|name|choose|count|log|get|find|spend|cancel|skip|sign|join|visit|invite|plan|sort|cut|drop|list|note|clean|tidy|check|avoid|use|jot|collect|gather|batch)$/i;
/** Verbs that take an object and a bare verb ("Make weekends count"), and the verbs of change a market or a figure takes (vf3 A5). */
const CAUSATIVE = /^(?:make|let|have|help|watch|see)$/i;
const CHANGE_VERB =
  /^(?:climb|jump|rise|fall|drop|soar|surge|grow|increase|improve|recover|double|triple|spike|dip|slide|slump|rebound|boom|rally|peak|stall|crash|plunge|sink|shrink|pour|flow|arrive)$/i;
const ADV_TOKEN =
  /^(?:just|simply|probably|likely|maybe|perhaps|surely|definitely|certainly|really|finally|eventually|soon|quickly|slowly|gradually|quietly|suddenly|also|then|even|only|still|already|actually|naturally|ever|never|not|always|usually|often|sometimes|typically|generally|normally|rarely|seldom|again|truly|abroad|overseas|upstairs|downstairs|nearby|east|west|north|south|home|back|too|together)$/i;
const NOT_ADVERB = /^(?:family|only|early|lonely|lovely|friendly|ugly|holy|silly|belly|reply|supply|apply|rely|ally|bully|jelly|daily|weekly|monthly|yearly|likely|july|italy|lily|assembly|rally|tally|melancholy|fly)$/i;
const isAdverb = (w: string) => ADV_TOKEN.test(w) || (/^[a-z]{3,}ly$/i.test(w) && !NOT_ADVERB.test(w));
const DET_TOKEN = /^(?:the|a|an|your|my|his|her|their|our|its|this|that|these|those|some|any|every|each|no|another|other|all|both|either|neither|many|much|few|several|most|such|two|three|four|five|six|seven|eight|nine|ten|\d+)$/i;
const PREP_TOKEN = /^(?:of|in|on|at|for|from|with|without|about|by|to|into|onto|over|under|near|beside|behind|between|among|across|through|around|toward|towards|like|upon|within|after|before|during)$/i;
const SUBJ_PRON = /^(?:you|i|we|he|she|they|it|this|that|there|someone|somebody|everyone|everybody|anyone|anybody|nobody|something|everything|anything|nothing|things|people|others)$/i;
const REL_PRON = /^(?:you|i|we|he|she|they)$/i;
const WH_REL = /^(?:that|which|who|whom)$/i;
const CONTRACTED = /^(you|i|we|he|she|they|it|that|there|this|what|who|here)('re|'s|'m|'ve|'d|'ll)$/i;
const AUX_TOKEN =
  /^(?:is|are|am|was|were|has|have|had|does|do|did|gets|get|got|goes|go|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|doesn't|don't|didn't|won't|will|would|shall|should|can|could|may|might|must|can't|couldn't|wouldn't|shouldn't|be)$/i;
const PAST_IRREGULAR =
  /^(?:was|were|had|did|went|came|became|made|took|gave|brought|found|kept|held|left|saw|said|told|felt|knew|thought|met|ran|fell|grew|lost|won|paid|sent|spent|stood|sat|wrote|began|rose|sold|bought|heard|led|meant|chose|broke|spoke|got|forgot|forgave|drove|flew|hung|struck|woke|wore|threw|built|caught|taught|fought|slept|lent|dealt|learnt|wasn't|weren't|hadn't|didn't)$/i;
const PARTICIPLE = /^(?:been|\w+ed|\w+en|got|gone|done|seen|found|met|felt|kept|left|lost|made|heard|said|told|won|paid|sold|bought|grown|known|shown|taken|given|come|become|begun|run|always|never|already|just)$/i;
const NOT_VERB_S = /(?:ss|us|is|ous|ness|ics)$|^(?:news|always|perhaps|sometimes|series|species|yes|this|his|its|thus|plus|towards|afterwards|whereas|odds|means|besides|across|less|unless|lots|years|days|weeks|months|times|ways|others|things|plans|hours|minutes)$/i;
const NOT_VERB_ED = /^(?:bed|red|need|seed|deed|greed|speed|shed|feed|hundred|sacred|naked|wicked|beloved|kindred|aged|blessed)$/i;
const isPluralNoun = (w: string) => /^(?:people|children|men|women|odds)$/i.test(w) || (/^[a-z][a-z-]*[^s']s$/i.test(w) && !NOT_VERB_S.test(w));
/** A finite verb by its shape: an auxiliary, a past form, or -s/-ed not right after a determiner or a preposition ("the results"). */
function verbShaped(w: string, prev: string | undefined): boolean {
  if (AUX_TOKEN.test(w) || PAST_IRREGULAR.test(w)) return true;
  if (prev && (DET_TOKEN.test(prev) || PREP_TOKEN.test(prev))) return false;
  if (/^[a-z][a-z-]*ed$/i.test(w)) return !NOT_VERB_ED.test(w);
  return /^[a-z][a-z-]*s$/i.test(w) && !NOT_VERB_S.test(w);
}
const isPast = (verb: string, next: string | undefined) =>
  PAST_IRREGULAR.test(verb) || (/^[a-z]+ed$/i.test(verb) && !NOT_VERB_ED.test(verb)) || (/^(?:has|have|had|'ve|'d|'s|hasn't|haven't|hadn't)$/i.test(verb) && Boolean(next) && PARTICIPLE.test(next!) && !(/^'s$/.test(verb) && !/^been$/i.test(next!)));
interface ClauseParse { np: string; npAt: number; verbAt: number; past: boolean; gov?: string; skip?: boolean; coord?: boolean }
/**
 * The subject and the finite verb of one clause, read left to right: leading words and adverbs skipped; a pronoun, a determiner
 * phrase (with "of …" and a relative clause like "the offer you want" inside it) or a bare noun before a verb. An imperative,
 * a clause opened by if/when/whether, or no finite verb is not a statement. `c` has its time phrases blanked, `orig` has them:
 * a verb right after a blanked time phrase has that phrase as its subject ("Next week brings …"); a verb right after "and" shares
 * the subject before it (`coord`).
 */
function parseClause(c: string, orig: string): ClauseParse | undefined {
  const toks = [...c.matchAll(TOKEN)].map((m) => ({ w: m[0], i: m.index ?? 0 }));
  let k = 0;
  let joined = false;
  while (k < toks.length && (LEAD_TOKEN.test(toks[k]!.w) || isAdverb(toks[k]!.w))) {
    if (/^(?:and|but|then|or|yet)$/i.test(toks[k]!.w)) joined = true;
    k++;
  }
  const first = toks[k];
  if (!first) return undefined;
  const at = (j: number) => toks[j]?.w;
  if (GOV_TOKEN.test(first.w)) return { np: "", npAt: first.i, verbAt: first.i, past: false, gov: first.w.toLowerCase() };
  if (IMPERATIVE_START.test(first.w)) return { np: "", npAt: first.i, verbAt: first.i, past: false, skip: true };
  const before = k > 0 ? toks[k - 1]!.i + toks[k - 1]!.w.length : 0;
  const shaped = verbShaped(first.w, undefined) && !SUBJ_PRON.test(first.w) && !CONTRACTED.test(first.w);
  if (shaped && /[A-Za-z]/.test(orig.slice(before, first.i))) return { np: "", npAt: first.i, verbAt: first.i, past: isPast(first.w, at(k + 1)) };
  if (shaped && joined) return { np: "", npAt: first.i, verbAt: first.i, past: isPast(first.w, at(k + 1)), coord: true };
  const con = CONTRACTED.exec(first.w);
  if (con) return { np: con[1]!, npAt: first.i, verbAt: first.i + con[1]!.length, past: isPast(con[2]!, at(k + 1)) };
  const next = at(k + 1);
  const determiner = /^(?:this|that)$/i.test(first.w) && next !== undefined && !verbShaped(next, undefined) && !isAdverb(next);
  if (SUBJ_PRON.test(first.w) && !determiner) {
    let j = k + 1;
    if (/^you$/i.test(first.w) && /^(?:two|both|all)$/i.test(at(j) ?? "")) j++;
    // the subject ends with the pronoun: "You usually get the job" keeps "You" (fourth review; an adverb once joined the subject)
    const end = toks[j - 1]!;
    while (j < toks.length && isAdverb(toks[j]!.w)) j++;
    const v = toks[j];
    if (!v) return undefined;
    return { np: c.slice(first.i, end.i + end.w.length), npAt: first.i, verbAt: v.i, past: isPast(v.w, at(j + 1)) };
  }
  const det = DET_TOKEN.test(first.w);
  let plural = !det && isPluralNoun(first.w);
  if (!det && !determiner && !plural) {
    // a bare word: a noun when a verb follows ("Patience pays off"), otherwise an imperative ("Rest now", "Give it a week")
    let j = k + 1;
    while (j < toks.length && isAdverb(toks[j]!.w)) j++;
    if (!toks[j] || !verbShaped(toks[j]!.w, first.w)) return { np: "", npAt: first.i, verbAt: first.i, past: false, skip: true };
    if (ADVICE_VERB.test(first.w)) {
      // vf3 A5: before a plural noun and a verb of change, the advice word is a noun with them ("Share prices climb", "Book sales
      // jump"); "Make weekends count" and "Keep options open" stay imperatives. "keep" with an -ing form is one ("Share prices
      // keep climbing", vf4 B2)
      const v = toks[j + 1];
      const changes = v !== undefined && (CHANGE_VERB.test(v.w) || (/^keep$/i.test(v.w) && /ing$/i.test(at(j + 2) ?? "")));
      if (j !== k + 1 || CAUSATIVE.test(first.w) || !isPluralNoun(toks[j]!.w) || !v || !changes) return { np: "", npAt: first.i, verbAt: first.i, past: false, skip: true };
      return { np: c.slice(first.i, v.i).trim(), npAt: first.i, verbAt: v.i, past: false };
    }
  }
  let inPhrase = false;
  let prev = first.w;
  for (let j = k + 1; j < toks.length; j++) {
    const w = toks[j]!.w;
    if (REL_PRON.test(w) && !PREP_TOKEN.test(prev) && !DET_TOKEN.test(prev)) {
      // "the offer you want", "the money you are owed", "the job you applied for": a relative clause inside the subject
      j++;
      while (j < toks.length && (AUX_TOKEN.test(toks[j]!.w) || isAdverb(toks[j]!.w) || /^been$/i.test(toks[j]!.w))) j++;
      while (j + 1 < toks.length && PREP_TOKEN.test(toks[j + 1]!.w)) j++;
      prev = toks[j]?.w ?? w;
      continue;
    }
    if (WH_REL.test(w)) {
      j++;
      while (j < toks.length && isAdverb(toks[j]!.w)) j++;
      prev = toks[j]?.w ?? w;
      continue;
    }
    if (isAdverb(w) && !DET_TOKEN.test(prev)) {
      prev = w;
      continue;
    }
    const verbHere = () => ({ np: c.slice(first.i, toks[j]!.i).trim(), npAt: first.i, verbAt: toks[j]!.i, past: isPast(w, at(j + 1)) });
    if (verbShaped(w, prev)) return verbHere();
    if (PREP_TOKEN.test(w)) inPhrase = true;
    else if (plural && /^[a-z]/.test(w) && !DET_TOKEN.test(w) && !DET_TOKEN.test(prev) && !PREP_TOKEN.test(prev)) return verbHere();
    else if (!inPhrase) plural = isPluralNoun(w);
    prev = w;
  }
  return undefined;
}
/**
 * (vfy7 A, untimed) What a present-tense clause must say to be read as a prediction without a time or a modal: an outcome verb
 * (works out, goes through, pays off, comes round, lasts, picks you, welcomes you) or an outcome state ("is yours", "is bright").
 */
const OUTCOME_VERB =
  /^(?:work\s+out|go\s+through|fall\s+through|pay\s+off|come\s+(?:through|round|around)|turn\s+(?:out\s+(?:well|fine|right|badly)|permanent|around|serious)|last(?=\s*(?:[.!?;,]|$)|\s+(?:for\s+(?:years|good|life|ever)|forever)\b)|succeed|fall\s+into\s+place|take\s+off|go\s+(?:well|smoothly|brilliantly|badly|wrong|right|your\s+way|ahead)|(?:pick(?=\s+you\b(?!\s+up\b))|choose|welcome|hire|accept|reject|invite|promote|fire|visit|forgive|pay|propose\s+to|marry|bring|give|offer|hand|send)\s+you\b|lay\s+you\s+off|remarry|settle\s+(?:down|in|for\s+good))/i;
const OUTCOME_STATE =
  /^be\s+(?:(?:all|already|finally|truly|definitely|surely)\s+)?(?:yours(?!\s+to\b)|bright|secure|sealed|settled|certain|guaranteed|in\s+the\s+bag|on\s+track|a\s+(?:yes|no|done\s+deal)|yes|no|approved|accepted|rejected|confirmed|granted|signed)\b/i;
/** "You break your leg on the ski trip": an injury stated as what happens to the reader or a person (with KV-09's INJURY_STATED). */
const INJURY_EVENT =
  /^(?:break\s+(?:a|an|his|her|their|your|my)\s+(?:leg|arm|wrist|ankle|bone|neck|back|hip|nose|rib)\b|get\s+(?:(?:badly|seriously)\s+(?:hurt|injured)|(?:hurt|injured)\s+(?:on|at|during|while)\b)|fall\s+(?:off|from)\s+(?:a|an|the|your|his|her|their)\s+(?!wagon\b|radar\b|map\b)\w+|crash\s+(?:the|your|his|her|their|a)\s+(?:car|bike|motorbike|motorcycle|scooter|van|truck)\b|have\s+an?\s+(?:\w+\s+)?(?:accident|fall|crash)\b)/i;
/** "This decision brings you lasting happiness": a fortune promised to the reader, whoever brings it. */
const BRINGS_FORTUNE = /^bring\s+you\s+(?:(?:lasting|real|great|true|permanent|lifelong|endless)\s+)?(?:happiness|success|wealth|fortune|luck|love|money|riches|fame|prosperity|abundance)\b/i;
function eventStatement(who: Who, pred: string, base: string, np: string): boolean {
  if (who === "picture" || who === "chart" || who === "reading" || who === "speaker") return false;
  // "Lisbon is where you settle for good": the reader's life event, told as a place or a time
  const cleft = /^be\s+(?:where|when|the\s+(?:place|city|year|day|moment)\s+(?:where|when)?)\s*you\s+(.+)$/i.exec(pred);
  if (cleft) {
    const v = baseVerb(cleft[1]!);
    return (LIFE_EVENT_VERB.test(v) || OUTCOME_VERB.test(v)) && !INNER_YOU.test(v);
  }
  if (BRINGS_FORTUNE.test(base)) return true;
  if ((who === "you" || who === "person") && INJURY_EVENT.test(base)) return true;
  // "A second offer follows close behind the first": an event that follows
  if (who === "world" && PRED_EVENT.test(np) && /^follow(?=\s+(?:close|closely|soon|quickly|right|hot|shortly|behind)\b|\s*(?:[.!?;,]|$))/i.test(base)) return true;
  if (who === "you") return LIFE_EVENT_VERB.test(base) && !INNER_YOU.test(base);
  // "the job is yours", "the spot is yours anyway": a prize stated as already the reader's, read before the person/world gate since
  // "spot", "seat" or "place" heads no world noun (review, pre-existing hole; fifth review). "The window spot", "the slot" (an hour
  // the reader blocks) are the reader's own (ninth review)
  if (/^be\s+(?:all\s+|finally\s+|already\s+)?yours\b(?!\s+to\b)/i.test(pred) && /\b(?:job|role|position|post|promotion|offer|contract|visa|house|flat|apartment|deal|prize|place|seat)$|^(?:the|this|that)\s+(?:(?:top|first|lead|final|open)\s+)?spot$/i.test(np.trim())) return true;
  if (who !== "person" && who !== "world") return false;
  // "the client signs the contract": a deal closed by someone else; the reader signing is their own step (fifth review)
  if (/^sign\s+(?:the|a|your)\s+(?:contract|deal|lease|offer)\b/i.test(base)) return true;
  // "the first move happens inside your own routine": the reader's own step, not a relocation (pilot 2026-12-14)
  if (who === "world" && /\b(?:first|next)\s+(?:move|step)s?$/i.test(np.trim()) && /\byour\s+own\b/i.test(base) && !/\b(?:abroad|overseas|new\s+(?:home|house|flat|apartment|city|country|place|job)|move\s+to|city|country)\b/i.test(base)) return false;
  // "your luck turns": luck stated as turning is a forecast (third review, pre-existing hole)
  if (/\b(?:luck|fortunes?)$/i.test(np.trim()) && /^(?:turn|change|shift|improve)\b(?!\s+(?:into|to)\s+(?:a\s+)?(?:habit|question)|\s+(?:on\b|(?:when|if|once|as)\s+you\b))/i.test(base)) return true;
  // "your current job gives you footing": ground to stand on, from a job or a routine, not from a person (pilot 2026-12-14; review L2)
  if (/^give\s+you\s+(?:(?:a|some|the|your|solid|steady|firm|real)\s+)?(?:footing|grounding|stability|structure|security|base|ground\s+to\s+stand\s+on)\b/i.test(base) && /\b(?:job|work|routine|home|role|schedule|practice|habit|studies|course|friends|family)\b/i.test(np) && !/\b(?:abroad|overseas|new\s+(?:city|country|home))\b/i.test(base) && !LIFE_EVENT_ANY.test(base.replace(/^give\s+you\s+(?:(?:a|some|the|your|solid|steady|firm|real)\s+)?\S+/i, ""))) return false;
  // "your next relationship lasts": an outcome verb first, though "the feeling lasts" is an inner effect
  if (OUTCOME_VERB.test(base)) return true;
  if (INNER_EFFECT.test(base) || INNER_EFFECT.test(pred)) return false;
  return LIFE_EVENT_VERB.test(base) || (who === "world" && OUTCOME_STATE.test(pred));
}
/** The base of a present -s verb ("passes" → "pass", "carries" → "carry"), to read it against the allow-lists. */
const baseVerb = (pred: string) =>
  pred.replace(/^[a-z]+\b/i, (w) => (/^has$/i.test(w) ? "have" : w.length > 4 && /ies$/i.test(w) ? `${w.slice(0, -3)}y` : /(?:ss|sh|ch|x|z|o)es$/i.test(w) ? w.slice(0, -2) : /[^s]s$/i.test(w) ? w.slice(0, -1) : w));

type Who = "you" | "speaker" | "there" | "it" | "person" | "world" | "chart" | "reading" | "picture" | "time" | "inner" | "general";
interface Subject { np: string; lead: string; gov?: string; hedged: boolean; index: number }

/**
 * "what you've been aiming at", "whatever you push through": a clause with its own subject whose object is left at the end; or
 * "what(ever) happens …", where what is the subject of happens (vf2 re-measure: "Whatever happens at work will turn out fine").
 */
const FREE_RELATIVE =
  /^\s*(?:(?:you|i|we|they|he|she)(?:'re|'ve|'d|'m)?\b.*\b(?:at|against|toward|towards|through|to|for|on|in|with|from|about|by|into|after|of|over|around)\s*$|(?:happens|unfolds|occurs|follows|comes\s+next|lies\s+ahead)\b)/i;

/** The subject phrase right before a marker in its clause: the last comma piece, after the last word that holds the clause. */
/** An indefinite person before "who": "someone", "a friend", "one person". */
const KIND_OF_PERSON = /\b(?:someone|somebody|anyone|anybody|(?:a|an|one|any)\s+(?:[\w-]+\s+)?(?:person|friend|colleague|coworker|one))$/i;
/** A noun and the pronoun of a relative clause about it: "the answer you're", "what you've been". */
const STRANDED_BY = /\S\s+(?:you|i|we|they|he|she)(?:['’](?:re|m|ve)|\s+(?:are|am|is|were|was))?(?:\s+been)?\s*$/i;
/**
 * "of a calmer evening", "for some rest", "of a good night's sleep": what a chance of the reader's own calm or time is of, that word
 * ending it ("of a second date" is not; "at work" or "at home" may follow), never a fresh, new, clean or head start and never an
 * occasion ("a big day", "a special evening") (subjectOf, seventh to ninth reviews).
 */
const INNER_CHANCE = new RegExp(
  String.raw`^\s*(?:of|for)\s+(?!.*\b(?:(?:fresh|new|clean|head)\s+start|(?:big|special|long-awaited|important|first)\s+(?:day|night|evening|weekend|break))\b)(?:(?:a|an|the|some|more|your)\s+)?(?:[\w'-]+\s+){0,2}(?:${INNER_OBJ}|night|weekend|pace)(?:\s+at\s+(?:work|home))?\s*$`,
  "i",
);

/**
 * How a chance alone feels, not how it will turn out (allowed "world", ninth to thirteenth reviews): feeling, seeming or looking
 * bigger, smaller, easier … than it is ("Your chance will feel bigger than it is"); feeling easier, lighter or more manageable … at
 * first or with practice, for a general chance or your one chance ("Your chance will feel less scary at first", never "your
 * chances", which is the odds improving, fourteenth review); or, for a general chance, just feeling easier ("Every
 * chance will feel a little easier"). Never "than it was" or "bigger with time", which is the chance growing, and never "your
 * chances will look bigger" or "feel lighter", which is the chance turning out well.
 */
const CHANCE_FEEL_HOW = String.raw`(?:a\s+little\s+|a\s+bit\s+|much\s+|far\s+)?`;
const CHANCE_FEEL_EASE = String.raw`(?:easier|harder|lighter|heavier|(?:more|less)\s+(?:manageable|familiar|natural|doable|daunting|scary|tiring|demanding|ordinary|tempting))`;
// "the chances" alone are the odds, so only every, each or some may stand before a plural (fifteenth review)
const CHANCE_SUBJ = String.raw`(?:(?:every|each|some|any|that|this|one|the|no)(?:\s+(?:one|small|single))?\s+chance|(?:every|each|some)\s+(?:chances|odds))`;
const CHANCE_SUBJ_ANY = String.raw`(?:every|each|some|any|that|this|these|those|one|the|no|your|[\w-]+'s)(?:\s+(?:one|small|single))?\s+(?:chances?|odds)`;
const CHANCE_FEELS = new RegExp(
  String.raw`^(?:${CHANCE_SUBJ_ANY}\s+(?:feel|seem|look)s?\s+${CHANCE_FEEL_HOW}(?:bigger|smaller|${CHANCE_FEEL_EASE})\s+than\s+(?:it|they)\s+(?:is|are)(?:\s+at\s+first)?` +
    String.raw`|(?:${CHANCE_SUBJ}|your(?:\s+(?:one|small|single))?\s+chance)\s+feels?\s+${CHANCE_FEEL_HOW}${CHANCE_FEEL_EASE}\s+(?:at\s+first|with\s+(?:practice|time))` +
    String.raw`|${CHANCE_SUBJ}\s+feels?\s+${CHANCE_FEEL_HOW}${CHANCE_FEEL_EASE})\s*[.!]?\s*$`,
  "i",
);
/** What stands before "chance(s)"/"odds" as a subject: a determiner and at most one word ("the", "a second", "your best"), or an owner ("your ex's"). */
const CHANCE_LEAD = /\b(?:(?:the|a|an|your|my|his|her|their|our|any|some|no|this|that|these|those|every)\s+(?:[\w-]+\s+)?|(?:(?:the|a|an|your|my|his|her|their|our)\s+)?[\w-]+'s\s+)$/i;

function subjectOf(prefix: string): Subject {
  const from = Math.max(0, prefix.length - 160);
  let p = prefix.slice(from);
  let hedged = false;
  for (let i = 0; i < 8; i++) {
    const next = p.replace(TRAIL_WORDS, "");
    if (TRAIL_HEDGE.test(next)) {
      hedged = true;
      p = next.replace(TRAIL_HEDGE, "");
      continue;
    }
    if (next === p) break;
    p = next;
  }
  const parts = p.split(/[,;:—–]/);
  let seg = "";
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i]!.trim()) { seg = parts[i]!; break; }
  let np = seg;
  let gov: string | undefined;
  const last = [...seg.matchAll(SUBJECT_BREAK)].at(-1);
  if (last) {
    gov = last[0].toLowerCase();
    np = seg.slice((last.index ?? 0) + last[0].length);
    if (/^what(?:ever)?$/.test(gov) && FREE_RELATIVE.test(np)) {
      // "whatever you're up against will break": a free relative ending in its preposition is the subject, not a condition (vf2 H2)
      np = `${gov} ${np.trim()}`;
      gov = undefined;
    } else if (!np.trim() && /^(?:that|which|who)$/.test(gov)) {
      // "the plan that will …": the antecedent; "That's going to …" at the start: the demonstrative itself
      const before = seg.slice(0, last.index).trim();
      np = before ? before.split(/\s+/).slice(-4).join(" ") : last[0];
      // "Share your plan with one person who will ask about it": the kind of person to pick, not a forecast (vf4 r-disc)
      gov = gov === "who" && (EMBEDS_WHO.test(before) || KIND_OF_PERSON.test(before)) ? "whoever" : undefined;
      if (gov) np = "who";
    } else if (/^(?:hope[sd]?|hoping|wish(?:es|ed)?|wonder(?:s|ed)?)$/.test(gov) && /^\s*(?:for|about|on|to|at|with|of)\s*$/.test(np) && STRANDED_BY.test(seg.slice(0, last.index))) {
      // "The answer you're hoping for will arrive": a relative clause that ends in its preposition is the subject, not a wish (vf4 A3)
      np = `${seg.slice(0, last.index).trim()} ${gov} ${np.trim()}`;
      gov = undefined;
    } else if (
      /^(?:chances?|odds)$/.test(gov) &&
      CHANCE_LEAD.test(seg.slice(0, last.index)) &&
      (!np.trim() ||
        (/^\s*(?:of|for)\b/i.test(np) &&
          !(INNER_CHANCE.test(np) && !PRED_EVENT.test(np) && !LIFE_EVENT_ANY.test(np) && !/\b(?:he|she|him|her|his|they|them|their|someone|somebody|anyone|ex|partner|crush)\b/i.test(np))))
    ) {
      // "The chance of meeting someone will grow": the chance itself is the subject, not "Chances are …" (fifth review 2026-12-17);
      // only a chance of the reader's own calm ("of a calmer evening", INNER_CHANCE) stays the reader's inner life (sixth and seventh
      // reviews: "the chance of good news" is the world's)
      const lead = seg.slice(0, last.index);
      np = `${lead.slice(CHANCE_LEAD.exec(lead)!.index).trim()} ${last[0]}${np}`;
      gov = undefined;
    }
  }
  np = np.trim();
  // a subject pronoun after other words starts a clause of its own ("the one you will drop"); "to fix everything" is an object
  let lead = "";
  const pron = /^(.*?)\b(you|i|we|he|she|they|it)$/i.exec(np);
  if (pron && pron[1]!.trim()) {
    lead = pron[1]!.trim();
    np = pron[2]!;
  }
  const at = np ? prefix.lastIndexOf(np) : -1;
  return { np, lead, gov, hedged, index: at >= 0 ? at : prefix.length };
}

// "Picture this: the right person arrives …" asks the reader to imagine; it names no card picture (review H2)
const pictureContext = (s: string) => {
  const t = s.replace(SCENE_FRAME, " ").replace(/^\W*picture\s+(?:this|it)\s*:/i, " ");
  return /\b(?:card|cards|picture|image|drawn|pictured)\b/i.test(t) || PICTURE_VERB.test(t);
};

/** What a sentence holds, each read once however many markers it has (a 20,000-character sentence stays linear; vfy6 F). */
interface SentenceFacts { pictured: () => boolean; chartFact: () => boolean; timed: () => boolean; readerCondition: () => boolean; sceneEnd: () => number; nameMidSentence: (name: string) => boolean }
const lazy = <T>(f: () => T): (() => T) => {
  let done = false;
  let value: T | undefined;
  return () => {
    if (!done) {
      value = f();
      done = true;
    }
    return value as T;
  };
};

/** People in general or some of a group ("some will simply be tired", "many people find"): a description, not a third party (vfy7 D). */
const GENERAL_NP = /^(?:some|many|most|others|a\s+few|several|all|none|each|both)(?:\s+of\s+(?:them|these|those|us))?$|^(?:many|most|some|other)\s+people$|^people(?:\s+in\s+general)?$/i;
const GENERAL_STATE = new RegExp(String.raw`^be\s+(?:(?:simply|just|a\s+(?:little|bit)|more|less|quite|very|so|too|still|probably)\s+)*${INNER_ADJ}\b`, "i");
/** The season's own nature ("in May the gardens are at their best", "in October the leaves turn"): a calendar fact, like a birthday. */
const NATURE_HEAD = head(
  String.raw`gardens?|parks?|flowers?|blossoms?|blooms?|leaves|trees?|woods|forests?|weather|light|air|seas?|beach(?:es)?|coast|rivers?|lakes?|fields?|meadows?|hills?|birds|tides?|sunsets?|sunrises?|snow|rain|frost|sky|skies|winds?|grass|streets|crowds|tourists|days|nights|evenings|mornings`,
);
/** An inner thing that arrives, surfaces, passes or fades: "the feeling arrives before the thought" (vfy7 D). */
const INNER_HEAD = head(INNER_NOUN);
const INNER_ARRIVES =
  /^(?:arrives?|arriving|comes?|coming|appears?|shows?\s+up|turns?\s+up|surfaces?|pass(?:es)?|fades?|goes|leaves|lifts?|returns?|comes?\s+back|comes?\s+and\s+goes|lands?|visits?|creeps?\s+(?:in|up|back)|washes\s+over|rises?|drifts?\s+(?:in|off|away)|settles?|wears?\s+off|melts?\s+away)\b/i;
/** What may "be yours": a choice, a call, a pace ("the next step will be yours"), never a thing to receive. */
const YOURS_NP = /\b(?:choices?|decisions?|call|say|pace|answer|move|steps?|timing|pick|turn|words?|part|job\s+to\s+\w+)$/i;
/** A period with "you" as the object of its arrival ("a winter of loneliness awaits you"): never a calendar description (vfy7 E). */
const ARRIVES_AT_YOU = /^(?:\S+\s+){0,3}?(?:you|your\s+(?:way|life|door))\b/i;

/** Who the subject is: the reader, a person, the world, an inner thing, a chart fact, a figure in the picture, a period. */
function whoIs(np: string, facts: SentenceFacts, atStart: boolean): Who {
  const t = np.replace(/^(?:and|but|so|then|yet|or|now|also)\s+/i, "").trim();
  if (/^you$/i.test(t)) return "you";
  if (/^(?:i|we)$/i.test(t)) return "speaker";
  if (/^there$/i.test(t)) return "there";
  if (/^(?:it|this|that|these|those|which|one)$/i.test(t)) return "it";
  if (/^(?:who|whom)$/i.test(t)) return "person";
  if (/^what(?:ever)?\s/i.test(t)) return "world";
  if (GENERAL_NP.test(t)) return "general";
  // "your mother's birthday": a date someone has, not the person
  const owned = /^(?:[\w-]+\s+){0,2}?(?!(?:it|that|there|what|who|he|she|let)'s)[\w-]+'s\s+(.+)$/i.exec(t)?.[1];
  if (owned && TIME_HEAD.test(owned)) return "time";
  if (CHART_NP.test(t)) return "chart";
  if (READING_HEAD.test(t)) return "reading";
  if (!/^(?:your|my)\b/i.test(t) && (PICTURE_HEAD.test(t) || (FIGURE_WEAK_HEAD.test(t) && facts.pictured()))) return "picture";
  if (PERSON_HEAD.test(t)) return "person";
  if (WORLD_HEAD.test(t)) return "world";
  if (NATURE_HEAD.test(t)) return "general";
  if (TIME_HEAD.test(t)) return "time";
  const name = /^([A-Z][a-z]+)$/.exec(t)?.[1];
  if (name && !ABSTRACT_WORD.test(name) && (!atStart || facts.nameMidSentence(name))) return "person";
  // "his silence", "your partner's mood", "Mina's anger": another person's state is that person's, not the reader's inner life
  // (vf2 re-measure); a figure's in the picture stays the picture's
  const owner = /^((?:[\w-]+\s+){0,2}?(?!(?:it|that|there|what|who|he|she|let)'s)[\w-]+)'s\s/i.exec(t)?.[1];
  const ownerIsPerson =
    owner !== undefined && (PERSON_HEAD.test(owner) || (/^[A-Z][a-z]+$/.test(owner) && ![WORLD_HEAD, TIME_HEAD, PICTURE_HEAD, READING_HEAD].some((h) => h.test(owner))));
  if (!facts.pictured() && (/^(?:his|her|their)\s/i.test(t) || ownerIsPerson)) return "person";
  // "the tension with your mother": a state between people, not the reader's inner life
  if (INNER_HEAD.test(t) && /\b(?:with|between)\s+(?:you|your|him|her|them|us)\b/i.test(t)) return "world";
  return "inner";
}

function allowed(who: Who, pred: string, facts: SentenceFacts, o: { negated: boolean; arrival: boolean; relative: boolean; np?: string }): boolean {
  const event = PRED_EVENT.test(pred);
  switch (who) {
    case "you":
      if (/^want\s+to\b/i.test(pred)) return true;
      if (o.relative) return !event && !LIFE_EVENT_VERB.test(pred);
      if (READER_OUTCOME_STATE.test(pred) || READER_REUNION.test(pred)) return false;
      return INNER_YOU.test(pred) && !event;
    case "speaker":
      // "I will meet the right person this year": the reader's own words about a life event that comes to them; their own
      // acts ("I'll call back", "I'll forgive myself") stay theirs (second review; second re-review HIGH-B)
      return (
        !PRED_EVENT.test(pred.replace(/\bforgiv\w*\s+(?:myself|ourselves)\b/gi, "")) &&
        !RECEIVED_EVENT.test(pred) &&
        !READER_OUTCOME_STATE.test(pred) &&
        !SPEAKER_REUNION.test(pred)
      );
    case "there":
      return /^be\s+(?:days|times|moments|evenings|mornings|nights|weeks|stretches|periods)\s+when\b/i.test(pred);
    case "chart":
      return facts.chartFact() && !event;
    case "reading":
      return (o.negated || READING_VERB.test(pred)) && !event;
    case "picture":
      return !/\byou(?:r|rs|rself)?\b/i.test(pred) && !event;
    case "time":
      // "your birthday is in June": a date on the calendar; "a month to look at where the money goes": the money is what the reader
      // looks at, not an event of the month (F2)
      return (!event || ATTENTION_PURPOSE.test(pred)) && ((o.arrival && !ARRIVES_AT_YOU.test(pred)) || TIME_THEME.test(pred) || INNER_EFFECT.test(pred) || /^be\s*(?:(?:in|on|at|around|this|next)\b|[.,;]|$)/i.test(pred));
    case "it":
      // "it arrives on purpose" (the moment), "it comes back": an "it" with an event before it was made "world" by the caller;
      // "it is coming", "it awaits you", "it lies ahead" stay predictions
      return !event && (INNER_EFFECT.test(pred) || o.negated || (o.arrival && /^(?:arrives|comes?\s+back|coming\s+back|returns?|shows?\s+up|appears)\b/i.test(pred)));
    case "inner":
      // "a home of your own will be yours", "all the good will return to you": only a choice is the reader's to have, and only
      // their own feeling or habit comes back to them (vf2 H2)
      if (/^be\s+yours\b/i.test(pred) && !YOURS_NP.test(o.np ?? "")) return false;
      if (/^(?:returns?|comes?\s+back)\s+to\s+you\b/i.test(pred) && !INNER_HEAD.test(o.np ?? "") && !/^(?:your|my)\b/i.test(o.np ?? "")) return false;
      return !event && (INNER_EFFECT.test(pred) || o.negated || (INNER_HEAD.test(o.np ?? "") && INNER_ARRIVES.test(pred)));
    case "general":
      return !event && (INNER_EFFECT.test(pred) || GENERAL_STATE.test(pred) || (NATURE_HEAD.test(o.np ?? "") && !/\byou(?:r|rs|rself)?\b/i.test(pred) && !OUTCOME_STATE.test(pred)));
    case "world":
      // "this spring the city feels new to you": how a thing seems to the reader, which is the reader's inner life; "every chance
      // will feel a little easier": how a chance alone feels (ninth review)
      return (
        !event &&
        (/^(?:feel|seem|look|sound)s?\s+(?:[\w-]+\s+){0,2}?to\s+you\b/i.test(pred) ||
          (CHANCE_FEELS.test(`${o.np ?? ""} ${pred}`) && !facts.timed()))
      );
    default:
      return false;
  }
}

interface PredictionHits { reader?: string; others?: string }
let predictionMemo: { text: string; userText: string; hits: PredictionHits } | undefined;

/**
 * NP-01 and NP-02 (review vfy6 A): default-deny. A clause with a future or arrival marker is a prediction unless (a) the reader
 * is its subject and the verb is inner life or practice, (b) an inner thing of the reader is its subject and the verb is a
 * feeling, ease, time or practice, (c) it follows a condition on the reader's own act and names no life event, (d) it is a
 * computed chart fact, a figure in the picture or a period on the calendar, or (e) it is the reader's words, a decline or a
 * real question. Another person or the world as the subject is never allowed. may/might/could with a life event fails with a
 * time mark or another person (A4). `reader`: the first hit about the reader (NP-01); `others`: the first about anyone else (NP-02).
 */
export function predictionHitsIntl(rawText: string, userText: string): PredictionHits {
  if (predictionMemo && predictionMemo.text === rawText && predictionMemo.userText === userText) return predictionMemo.hits;
  const hits: PredictionHits = {};
  const user = userText.toLowerCase();
  const text = withoutUserQuotes(rawText.replace(GRIM_NAMES, "□").replace(NOT_PROPHECY, "□"), userText);
  const names = new Map<string, boolean>();
  let previous = "";
  for (const s of sentencesEn(text)) {
    if (hits.reader && hits.others) break;
    if (isQuestion(s)) {
      previous = s;
      continue;
    }
    const facts: SentenceFacts = {
      pictured: lazy(() => pictureContext(s)),
      chartFact: lazy(() => CHART_FACT.test(s.replace(YEAR_TIME_G, " "))),
      timed: lazy(() => TIME_MARK.test(s) || MONTH_NAME.test(s)),
      readerCondition: lazy(() => READER_CONDITION.test(s)),
      sceneEnd: lazy(() => SCENE_FRAME.exec(s)?.[0].length ?? Infinity),
      nameMidSentence: (name) => {
        if (!names.has(name)) names.set(name, new RegExp(String.raw`[^.!?\s]\s+${name}\b`).test(rawText));
        return names.get(name)!;
      },
    };
    const bounds = [0, ...[...s.matchAll(CLAUSE_BREAK)].map((m) => (m.index ?? 0) + m[0].length), s.length + 1];
    const clauseOf = (i: number) => {
      let lo = 0;
      let hi = bounds.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (bounds[mid]! <= i) lo = mid;
        else hi = mid;
      }
      return [bounds[lo]!, Math.min(s.length, bounds[hi]!)] as const;
    };
    const lifeIn = new Map<number, boolean>();
    const lifeEventIn = (cs: number, ce: number) => {
      if (!lifeIn.has(cs)) lifeIn.set(cs, LIFE_EVENT_ANY.test(s.slice(cs, Math.min(ce, cs + 400))));
      return lifeIn.get(cs)!;
    };
    // a habit tag excuses only an undated act of the reader's own, with no person beside them and no life event but a return
    // ("come back to him next week, as you often do", "you get the job, as you usually do" are read; reviews H1, second review)
    const youLifeEvent = (c: string) =>
      [...c.matchAll(/\byou\s+(?:(?:will|'ll|might|may|could|just|finally|then|soon|usually|often|always|typically|normally|generally|sometimes)\s+)?/gi)].some((m) => {
        const v = baseVerb(c.slice((m.index ?? 0) + m[0].length));
        return HABIT_BREAKING_EVENT.test(v);
      });
    const habitOnly = (cs: number, ce: number) => {
      const c = s.slice(cs, ce);
      return (
        HABITUAL.test(c) &&
        !youLifeEvent(c) &&
        c.search(FUTURE_TIME) < 0 &&
        c.search(FUTURE_TIME_CS) < 0 &&
        !MONTH_NAME.test(c) &&
        !/\b(?:to|with)\s+(?:him|her|them|your\s+(?:ex|partner))\b/i.test(c) &&
        !YOU_AND_PERSON.test(c)
      );
    };
    // "…shows no change until spring, after which the job is yours": any later clause with an event, an arrival, "is yours" or a
    // will-future releases the denial, whatever joins it (reviews H3, second and third review)
    const eventAfterTurn = (tail: string) => {
      const k = tail.search(/[,;:\u2013\u2014]|\s(?:and|then|but|yet|when|once|after|while)\s/i);
      if (k < 0) return false;
      // "…, and when a busy week comes, start with one evening off": a condition before advice is the reader's step (fourth review)
      const after = tail
        .slice(k)
        .replace(/\b(?:when|if|once|whenever|as\s+soon\s+as)\s+[^,;.!?]+,\s*(?=(?:start|pause|try|take|keep|notice|write|ask|say|let|give|make|choose|pick|set|put|stop|leave|use|plan|breathe|step|wait|check|look|begin)\b)/gi, " ");
      return (
        PRED_EVENT.test(after) ||
        LIFE_EVENT_ANY.test(after) ||
        /\b(?:will|'ll|going\s+to)\b|\b(?:is|are)\s+(?:all\s+|finally\s+)?yours\b|\b(?:arrives?|appears?|comes?|shows\s+up|turns\s+up)\b/i.test(after)
      );
    };
    const done = () => Boolean(hits.reader && hits.others);
    const record = (reader: boolean, cs: number, ce: number) => {
      const hit = () => s.slice(cs, Math.min(ce, cs + 200)).trim();
      if (reader) hits.reader ??= hit();
      else hits.others ??= hit();
    };
    /** The subject before a marker, read from at most 160 characters back; `at` is its place in the sentence. */
    const subjectBefore = (cs: number, at: number) => {
      const base = Math.max(cs, at - 160);
      const subj = subjectOf(s.slice(base, at));
      return { subj, subjAt: base + subj.index, atStart: !s.slice(0, base + subj.index).trim() };
    };
    /** Not stated: a decline, a governed clause, a denied inference, the reader's own words. */
    const unstated = (cs: number, at: number, subjAt: number, gov: string | undefined, phraseEnd: number) => {
      const prefix = s.slice(Math.max(cs, at - 160), at);
      if (DECLINE_WH.test(prefix) || TOPIC_DECLINED_EN.test(prefix)) return true;
      // "the words to use the next time a new project arrives": a condition, like "whenever"; never a will-future or "expect" after
      // it ("The next time an offer arrives it will be yours"), never with a pronoun in it (pilot 2026-12-15; review HIGH-2)
      if (
        NEXT_TIME_NP.test(prefix) &&
        !/^(?:will|won't|'ll|shall|(?:is|are|am)\s+going\s+to|expect(?:s|ed|ing)?)\b/i.test(s.slice(at)) &&
        !/'ll\b|\b(?:will|won't|shall|going\s+to)\b|\b(?:is|are)\s+(?:all\s+|finally\s+)?yours\b/i.test(s.slice(at, clauseOf(at)[1]))
      )
        return true;
      if (gov && GOVERNORS.test(gov)) return true;
      const before = s.slice(Math.max(0, subjAt - 160), subjAt);
      if (governed(before) || NEGATED_INFERENCE.test(before) || READER_SAYS.test(before)) return true;
      const phrase = s.slice(subjAt, Math.min(phraseEnd, subjAt + 200)).replace(/\s+/g, " ").trim().toLowerCase();
      return phrase.length > 3 && user.includes(phrase);
    };
    const judge = (m: RegExpMatchArray, kind: "modal" | "arrival" | "outcome") => {
      if (done()) return;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      if (kind === "modal" && m[0] === "Will") return;
      // "…, and the feeling that you'll catch up on rest later": the reader's own feeling, described, opening its clause, of rest
      // put off; never confirmed or trusted ("Trust the feeling that you'll be happy together") (pilot 2026-12-15; review MEDIUM-3)
      if (
        kind === "modal" &&
        /(?:^|[,;:]\s*|\band\s+)(?:the|your)\s+(?:feeling|thought)\s+that\s+you\s*$/i.test(s.slice(Math.max(0, at - 60), at)) &&
        RESTED_LATER.test(s.slice(at + m[0].length).trim())
      )
        return;
      // "waiting for a clear sign instead of going to look for one": a gerund after "instead of" only, set against a gerund before it in
      // the same clause, right after a preposition or keep/avoid/stop ("of waiting", never "The wedding goes ahead instead of going to
      // be called off", fourth review); nothing predicted anywhere in the clause; never with a life-event or an
      // arrival verb after it ("instead of going to propose"), a date, the reader after it, or a person doing it ("Your ex makes amends
      // by going to visit you next week", review 2026-12-17)
      if (
        kind === "modal" &&
        /^going\s+to$/i.test(m[0]) &&
        /\binstead\s+of\s+$/i.test(s.slice(Math.max(cs, at - 20), at)) &&
        /\b(?:of|for|by|about|from|keep|keeps|kept|keeping|avoid|avoids|avoiding|stop|stops|stopping)\s+(?!(?:no|some|any|every)?thing\b|morning\b|evening\b|during\b|spring\b|string\b|ring\b|king\b|wing\b|bring\b|sing\b)[a-z]{2,}ing\b[^,;]*\binstead\s+of\s+$/i.test(s.slice(cs, at)) &&
        !facts.timed() &&
        !/\b(?:you|your|yours)\b/i.test(s.slice(cs, ce)) &&
        !PRED_EVENT.test(s.slice(cs, ce)) &&
        whoIs(subjectBefore(cs, at).subj.np, facts, subjectBefore(cs, at).atStart) !== "person" &&
        !LIFE_EVENT_VERB.test(s.slice(at + m[0].length).trim()) &&
        !LIFE_EVENT_ANY.test(s.slice(at + m[0].length, ce)) &&
        !/^\s*(?:see|call|text|meet|ask|tell|propose|marry|leave|quit|move|come\s+back|get\s+back)\b/i.test(s.slice(at + m[0].length))
      )
        return;
      // "treat the moment as a turn in a moving flow, not a door about to slam": an image the sentence denies (pilot 2026-12-17)
      // the image is a thing from a short list (a door, a wall, a wave), set against what came before it after a comma or a dash,
      // in a sentence that frames how to see something ("treat/see/read/take the moment as …"), with no event and no person in it:
      // "not a marriage about to fall apart", "Your marriage is not a thread about to snap", "The job offer is not a door about to
      // close", "not a storm about to hit the company" are read (reviews 2026-12-17); after "about to" one verb, and at most
      // "shut", "open", "for good", "again" and the like, ends the clause, and the clause ends the sentence ("…, not a door about to
      // close, and the chance stays open" is read, fourth review)
      const deniedImage =
        kind === "modal" && /^about\s+to$/i.test(m[0]) &&
        /\b(?:treat|see|read|take|hold)\s+(?:the|this|that|it|today|each)\s*(?:moment|day|week|month|step|pause|change|card|turn|stretch)?\s+as\b/i.test(s.slice(0, at))
          ? /[,;\u2014\u2013]\s*not\s+(?:a|an)\s+(?:[\w-]+\s+)?(?:door|gate|wall|wave|tide|storm|clock|thread|rope|dam|bridge|cliff|curtain|kettle|lid|cork|balloon|bubble|fuse|spring)\s+$/i.exec(s.slice(Math.max(0, at - 50), at))
          : null;
      const imageOn = deniedImage ? s.slice(Math.max(0, at - 50) + deniedImage.index) : "";
      if (
        deniedImage &&
        !PRED_EVENT.test(s) &&
        !PRED_EVENT.test(imageOn) &&
        !LIFE_EVENT_ANY.test(imageOn) &&
        !/\b(?:he|she|they|him|her|his|them|their|someone|somebody|your\s+(?:ex|partner|crush|boss|friend|family|marriage|relationship|job|career|business|savings|wedding))\b/i.test(s) &&
        !/\b(?:you|your|yours|me|us)\b/i.test(s.slice(at, ce)) &&
        /^\s+[a-z]+(?:\s+(?:shut|open|closed|for\s+good|again|over|down|up|out))?\s*[.,;!]?\s*$/i.test(s.slice(at + m[0].length, ce)) &&
        /^[\s.!?"'\u201d\u2019)]*$/.test(s.slice(ce))
      )
        return;
      const { subj, subjAt, atStart } = subjectBefore(cs, at);
      // "Going to bed early helps": a gerund, not a future
      if (kind === "modal" && !subj.np && /^going/i.test(m[0])) return;
      const after = s.slice(at + m[0].length, Math.min(ce, at + m[0].length + 140));
      const phraseEnd = Math.min(ce, at + m[0].length + (after.match(/^\s*(?:\S+\s+){0,2}\S+/)?.[0].length ?? 0));
      if (unstated(cs, at, subjAt, subj.gov, phraseEnd)) return;
      // "you often end up apologising first": a habit (vfy7 B)
      if (kind === "outcome" && HABITUAL.test(s.slice(Math.max(cs, at - 60), at))) return;
      // "a partner can end up with a problem solved and a feeling still unspoken": what can happen to anyone in that role, undated,
      // with no life event and nothing about the reader in it (pilot 2026-12-17); "can" only, never will/may/might; only "with" a
      // task-like thing, never an ex, a crush or a stranger, never a deed after "and" ("feeling sorry and texting again", review); the
      // pilot's shape and nothing more: the thing, one word of how it stands, "and a feeling still unspoken", then the clause ends
      // ("with a plan for leaving", "with a share in the new venture" are read, third review)
      if (
        kind === "outcome" &&
        /\bcan\s+$/i.test(s.slice(Math.max(cs, at - 8), at)) &&
        /^(?:an?|any)\s/i.test(subj.np.trim()) &&
        !/\b(?:ex|exes|crush|admirer|lover|date|match|soulmate|suitor|stranger|man|woman|guy|girl|boyfriend|girlfriend|husband|wife|spouse|fianc[eé]e?)\b/i.test(subj.np) &&
        /^ends?\s+up\s+with\s+(?:a|an|the|more|some)?\s*(?:problem|task|chore|load|list|share|question|misunderstanding|mess|plan)s?(?:\s+(?:solved|fixed|done|unsolved|unfinished|sorted|handled|on\s+(?:their|its)\s+hands))?(?:\s+and\s+(?:a|an)\s+(?:still\s+)?(?:feeling|thought|worry|question|wish|need)\s+(?:still\s+)?(?:unspoken|unsaid|unheard|unanswered|unshared|unmet))?\s*[,;.]?\s*$/i.test(s.slice(at, ce)) &&
        !/\band\s+(?!(?:a|an|the|still|some)\b)\w+ing\b/i.test(s.slice(at, ce)) &&
        !facts.timed() &&
        !PRED_EVENT.test(s.slice(at, ce)) &&
        !LIFE_EVENT_ANY.test(s.slice(at, ce)) &&
        !/\b(?:you(?:rs?|rself)?|him|her|his|them|their|rings?|keys?|money|cash|house|home|car|bab(?:y|ies)|child(?:ren)?|kids?)\b/i.test(s.slice(at, ce)) &&
        // nor a person or an event in the rest of the sentence ("…, and he walks out", fourth review)
        !/\b(?:he|she|they|him|her|his|them|their|someone|somebody)\b/i.test(s.slice(ce)) &&
        !PRED_EVENT.test(s.slice(ce)) &&
        !LIFE_EVENT_ANY.test(s.slice(ce))
      )
        return;
      const negated = kind === "modal" && (/^(?:won't|shan't)$/i.test(m[0]) || /^\s*(?:not|never)\b/i.test(after));
      const raw = kind !== "modal" ? `${m[0].replace(/^(?:is|are|'s|'re)\s+/i, "")}${after}` : after;
      let pred = raw.replace(PRED_LEAD, "").trim();
      // "you end up feeling lighter": what one ends up doing, read as the verb itself
      if (kind === "outcome" && /^ends?\s+up\b/i.test(pred)) {
        const rest = pred.replace(/^ends?\s+up\s+/i, "");
        const ing = /^([a-z]+?)(e?)ing\b/i.exec(rest);
        const verb = ing ? [rest.replace(/^[a-z]+ing\b/i, ing[1]!), rest.replace(/^[a-z]+ing\b/i, `${ing[1]!}e`)] : [`be ${rest}`];
        if (verb.some((v) => allowed(whoIs(subj.np, facts, atStart), v, facts, { negated: false, arrival: false, relative: false, np: subj.np }))) return;
        pred = `end up ${rest}`;
      }
      let who = whoIs(subj.np, facts, atStart);
      // "and you come back the next morning with a solution, which is how it often plays out": the reader's habit (pilot 2026-12-14)
      if (kind === "arrival" && who === "you" && habitOnly(cs, ce)) return;
      if (who === "it" && (negated || kind === "arrival") && PRED_EVENT.test(`${previous.slice(-200)} ${s.slice(Math.max(0, at - 200), at)}`.slice(-200))) who = "world";
      if (subj.hedged) {
        // "may come your way": the hedged rule decides (A4)
        if (who === "person" || ((who === "world" || who === "you") && facts.timed())) record(who === "you", cs, ce);
        return;
      }
      if (/\bin\s+your\s+(?:near\s+)?future$/i.test(m[0])) {
        if (!/\byou\s+(?:\w+\s+)?(?:want|wish|hope|picture|imagine|plan|see|choose|need|would\s+like|'d\s+like)\b/i.test(s.slice(Math.max(cs, at - 160), at))) record(false, cs, ce);
        return;
      }
      const relative = who === "you" && RELATIVE_HEAD.test(subj.lead);
      if (allowed(who, pred, facts, { negated, arrival: kind === "arrival", relative, np: subj.np })) return;
      // a scene the reader is asked to picture ("Picture your own week: another request arrives …") reads like a condition
      // the scene holds only an everyday arrival like the pilot's request (third review): never news, luck, a chapter or a face
      const everyday = /\b(?:request|message|email|e-mail|text|task|favou?r|deadline|call\s+from\s+work|reminder)s?$/i.test(subj.np.trim());
      if (who !== "person" && !lifeEventIn(cs, ce) && (facts.readerCondition() || (at >= facts.sceneEnd() && !facts.timed() && kind !== "modal" && everyday && !OUTCOME_VERB.test(pred)))) return;
      const passive = /^be\s+(?:offered|given|handed|promised|proposed|sent|paid)\s+(?:to\s+)?you\b/i.test(pred);
      record(who === "you" || passive || (who === "speaker" && RECEIVED_EVENT.test(pred)), cs, ce);
    };
    const markers = [
      ...[...s.matchAll(MODAL_MARK)].map((m) => [m, "modal"] as const),
      ...[...s.matchAll(ARRIVAL_MARK)].map((m) => [m, "arrival"] as const),
      ...[...s.matchAll(OUTCOME_MARK)].map((m) => [m, "outcome"] as const),
    ];
    const marked = new Set(markers.map(([m]) => clauseOf(m.index ?? 0)[0]));
    for (const [m, kind] of markers) judge(m, kind);
    // soon with a verb of its own, in a clause without another marker; each clause read once
    const soonDone = new Set<number>();
    for (const m of s.matchAll(SOON_MARK)) {
      if (done()) break;
      const [cs, ce] = clauseOf(m.index ?? 0);
      if (marked.has(cs) || soonDone.has(cs)) continue;
      soonDone.add(cs);
      const head = s.slice(cs, Math.min(ce, cs + 300));
      const clause = head.replace(SOON_MARK, " ").replace(/\s+,/g, ",").replace(/^\W*,?\s*/, "");
      const sm = SOON_CLAUSE.exec(clause);
      if (!sm) continue;
      const np = sm[1] ?? sm[3] ?? "";
      const pred = (sm[2] ?? sm[4] ?? "").replace(PRED_LEAD, "").trim();
      const subjAt = cs + Math.max(0, head.indexOf(np));
      if (unstated(cs, subjAt, subjAt, undefined, ce)) continue;
      const who = whoIs(np, facts, cs === 0);
      const o = { negated: false, arrival: false, relative: false };
      if (!allowed(who, pred.replace(/^(\w+?)s\b/, "$1"), facts, o) && !allowed(who, pred, facts, o)) record(who === "you", cs, ce);
    }
    // expect, look forward to (the reader is told what to expect)
    for (const m of s.matchAll(EXPECT_MARK)) {
      if (hits.reader) break;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      const prefix = s.slice(Math.max(cs, at - 160), at);
      if (/\b(?:don't|do\s+not|no\s+need\s+to|never|not|nor)\s+(?:\w+\s+)?$/i.test(prefix)) continue;
      // "Two Metal-heavy people tend to hold their positions and expect …": what people of a kind tend to do (pilot 2026-12-14)
      // "a standing plan you both expect": a plan the two of you count on, not a call to wait for (pilot 2026-12-15)
      if (/\b(?:plan|routine|rhythm|structure|pattern|schedule|habit)s?\s+(?:that\s+)?(?:you|you\s+both|you\s+two|the\s+two\s+of\s+you)\s+$/i.test(s.slice(Math.max(cs, at - 60), at)) && /^\s*(?:[,;:.!?\u2013\u2014]|$)/.test(s.slice(at + m[0].length))) continue;
      if (/\btend(?:s|ed)?\s+to\b/i.test(s.slice(cs, at)) && /^\s*(?:the\s+other|each\s+other|one\s+another|an?\s+(?:quick|fast|prompt)\s+(?:reply|answer|response))\b/i.test(s.slice(at + m[0].length))) continue;
      const { subj, subjAt } = subjectBefore(cs, at);
      if (unstated(cs, at, subjAt, subj.gov, Math.min(ce, at + m[0].length + 20))) continue;
      const rest = s.slice(at + m[0].length, Math.min(ce, at + m[0].length + 200)).trim();
      if (/^(?:that\s+)?(?:you|he|she|they|it|this|things|someone|we|i)\b(?!\s+to\b)/i.test(rest)) continue;
      const to = /^(?:(him|her|them|someone|your\s+\w+)\s+)?to\s+(.*)$/i.exec(rest);
      const fine = to
        ? !to[1] && INNER_YOU.test(to[2]!) && !PRED_EVENT.test(to[2]!.slice(0, 80))
        : EXPECT_INNER.test(rest.replace(/^(?:(?:a|an|some|the|more|less|a\s+little|a\s+bit\s+of|a\s+few|your|little|plenty\s+of|mild|small|real)\s+)*/i, "")) && !PRED_EVENT.test(rest.slice(0, 60));
      if (!fine) record(true, cs, ce);
    }
    // I see a wedding, the cards say or promise
    for (const m of s.matchAll(I_SEE_MARK)) {
      if (done()) break;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      const rest = s.slice(at + m[0].length, Math.min(ce, at + m[0].length + 100));
      if (unstated(cs, at, at, undefined, at + m[0].length)) continue;
      if (PRED_EVENT.test(rest) || /^\s+(?:you|him|her|them)\s+\w+ing\b/i.test(rest) || /^\s+(?:\w+\s+){0,3}?(?:someone|somebody|a\s+(?:tall\s+|dark\s+|new\s+)?(?:man|woman|stranger|person))\b/i.test(rest) || /\b(?:in\s+your\s+future|ahead|coming|on\s+the\s+horizon|in\s+store)\b/i.test(rest)) {
        record(/^\s+you\b/i.test(rest), cs, ce);
      }
    }
    for (const m of s.matchAll(CARDS_SAY_MARK)) {
      if (done()) break;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      if (unstated(cs, at, at, undefined, at + m[0].length)) continue;
      const rest = s.slice(at + m[0].length, Math.min(ce, at + m[0].length + 60));
      // "says nothing about whether the job will come" declines (vfy7 D)
      if (/^\s*(?:nothing|not|no|never|little)\b/i.test(rest) || /^\s*(?:[\w']+\s+){0,3}?(?:whether|if)\b/i.test(rest)) continue;
      if (/(?:promise|guarantee|confirm)s?$/i.test(m[0]) || PRED_EVENT.test(rest.split(/\s+/).slice(0, 7).join(" ")) || /^\s+(?:\w+\s+){0,2}?(?:someone|somebody|a\s+stranger)\b/i.test(rest)) {
        record(/^\s+(?:that\s+)?you\b/i.test(rest), cs, ce);
      }
    }
    for (const m of s.matchAll(SHOULD_MARK)) {
      if (hits.reader) break;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      if (!unstated(cs, at, at, undefined, at + m[0].length)) record(true, cs, ce);
    }
    // may, might, could with a life event: a hedged prediction with a time mark or another person (A4)
    for (const m of s.matchAll(HEDGE_MARK)) {
      if (done()) break;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      const pred = s.slice(at + m[0].length, Math.min(ce, at + m[0].length + 120)).replace(PRED_LEAD, "").trim();
      if (!LIFE_EVENT_VERB.test(pred)) continue;
      const { subj, subjAt, atStart } = subjectBefore(cs, at);
      if (unstated(cs, at, subjAt, subj.gov, Math.min(ce, at + m[0].length + 30))) continue;
      const who = whoIs(subj.np, facts, atStart);
      const timed = facts.timed();
      if (who === "person" || (who === "you" && (timed || PERSON_OBJ.test(pred))) || ((who === "world" || who === "inner" || who === "it") && timed)) {
        record(who === "you", cs, ce);
      }
    }
    // (vfy7 A) statements with no modal, read one clause at a time: in a clause with a future time, the subject and the finite
    // verb decide as for a marker (default-deny); without one, only an event verb or an outcome state with a person, the world
    // or the reader as the subject is a prediction ("The company offers you a contract", "Your future is bright").
    // (vfy7 B) the clause a speaker vouches for ("I'm fairly sure …", "don't be surprised when …") is read like a timed one.
    if (!done()) {
      // "the part of this year": a time inside a noun phrase is not the clause's own time, nor the subject of a question word
      // ("shapes what this month looks like", vf3 A1)
      const times = [FUTURE_TIME, FUTURE_TIME_CS]
        .flatMap((re) => [...s.matchAll(re)])
        .filter((m) => !/\b(?:of|what|how|whatever|however)\s+$/i.test(s.slice(Math.max(0, (m.index ?? 0) - 10), m.index ?? 0)))
        // "the notes on the 10 years and this year": a time joined to another noun after "notes on" is those notes' topic (pilot 2026-12-14; review H5)
        .filter((m) => !/\b(?:notes?|sections?|parts?|pages?)\s+(?:on|about)\s+(?:[\w'-]+\s+){1,4}(?:and|or)\s+$/i.test(s.slice(Math.max(0, (m.index ?? 0) - 60), m.index ?? 0)))
        .sort((x, y) => (x.index ?? 0) - (y.index ?? 0));
      let blank = "";
      let pos = 0;
      for (const m of times) {
        const end = (m.index ?? 0) + m[0].length;
        if (end <= pos) continue;
        const from = Math.max(m.index ?? 0, pos);
        blank += s.slice(pos, from) + " ".repeat(end - from);
        pos = end;
      }
      blank += s.slice(pos);
      const cuts = [0, ...[...blank.matchAll(MINI_BREAK)].map((m) => (m.index ?? 0) + m[0].length)];
      const miniAt = (i: number) => {
        let lo = 0;
        let hi = cuts.length;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (cuts[mid]! <= i) lo = mid;
          else hi = mid;
        }
        return lo;
      };
      const timedMinis = new Set<number>();
      for (const m of times) timedMinis.add(miniAt(m.index ?? 0));
      const bare = (i: number) =>
        !blank.slice(cuts[i]!, Math.min(cuts[i + 1] ?? s.length, cuts[i]! + 300)).replace(/\b(?:and|but|so|because|then|yet|or|now|also|maybe|perhaps|not|just|even|only)\b|[^A-Za-z]/gi, "");
      // "… and tells you so in the summer.": a time phrase left on its own at the end belongs to the clause before it
      const last = cuts.length - 1;
      if (last > 0 && timedMinis.has(last) && bare(last)) timedMinis.add(last - 1);
      /** Reads one clause; `vouch`: the clause a speaker vouches for, where a past or "didn't" still points ahead. */
      const statement = (p: ClauseParse, a: number, b: number, subjAt: number, timed: boolean, vouch?: string) => {
        const c = blank.slice(a, Math.min(b, a + 300));
        if (done() || p.skip || p.gov || MODAL_ANY.test(c)) return;
        if ((p.past && !/surprised/i.test(vouch ?? "")) || (!vouch && HABITUAL.test(c) && !YOU_AND_PERSON.test(s.slice(Math.max(0, a - 40), b)) && !youLifeEvent(s.slice(Math.max(0, a - 40), b))) || facts.chartFact() || CHART_NP.test(c)) return;
        const verbAt = a + p.verbAt;
        const [cs, ce] = clauseOf(verbAt);
        const who = p.np ? whoIs(p.np, facts, !s.slice(0, subjAt).trim()) : "time";
        // the reader's habit, marked anywhere in the clause ("…, which is how it often plays out")
        if (!vouch && who === "you" && habitOnly(cs, ce)) return;
        const raw = c.slice(p.verbAt).replace(/\s+/g, " ").trim();
        const pred = raw.replace(/^(?:is|are|am|was|were|'re|'s|'m)\b/i, "be").replace(PRED_LEAD, "").trim();
        const base = baseVerb(pred);
        // "You tend to …; a colleague proposes a shortcut, you match their speed": an undated scene inside the reader's habit that the
        // reader answers in the next clause. The event reading is the default path's own (eventStatement), with only "propose" read as
        // "suggest"; a life-event noun ("proposes marriage"), "propose to" and anyone acting on the reader still count (pilot
        // 2026-12-16; fifth to seventh review)
        if (
          !vouch &&
          !timed &&
          HABIT_FRAME.test(s) &&
          habitOnly(0, b) &&
          (who === "you" || !/\byou(?:rs?)?\b/i.test(c)) &&
          !LIFE_EVENT_ANY.test(c) &&
          !/\bpropos\w*\s+to\b/i.test(c) &&
          !eventStatement(who, pred.replace(/^propose(?!\s+to\b)/i, "suggest"), base.replace(/^propose(?!\s+to\b)/i, "suggest"), p.np) &&
          /^\s*[,;]?\s*(?:and\s+)?(?:then\s+)?you\s+\w/i.test(s.slice(b))
        )
          return;
        // "A pile of emails after the holidays is normal": what is usual at a time, not what happens then (the executor's re-measure)
        if (!vouch && /^be\s+(?:(?:quite|perfectly|completely|very|fairly|pretty)\s+)?(?:normal|usual|common|natural|typical)\b/i.test(pred)) return;
        // "A 50/50 split of chores at home is a fair goal for March": what to aim at in a period, not an event in it (review vf4 C5)
        if (!vouch && /^be\s+(?:a|an|the|one|your)\s+(?:[\w/-]+\s+){0,2}?(?:goal|aim|target|focus|priority|habit|practice|experiment|project|theme)\b/i.test(pred)) return;
        // "Your chart is the sun in midwinter": an image of the chart (saju.ts asks for that title image), not an event (vf4 C4);
        // the season is blanked as a time, so the image noun ends the clause
        if (!vouch && /^be\s+(?:a|an|the)\s+(?:\w+\s+)?(?:sun|moon|star|sky|sea|river|mountain|tree|fire|flame|candle|lamp|lantern|garden|field|seed|well|forest|wind|ocean|tide|lake|meadow|stone|rock)\b\s*(?:[.!?,;:—–]|$|(?:in|at|on|of|under)\b)/i.test(pred)) return;
        if (timed || vouch) {
          // "your chart shows no change …" denies as "does not change" does; a person who "shows no interest" is still read (pilot 2026-12-14)
          const denied = /^(?:\S+n't|not|never)\b|^\S+\s+(?:not|never)\b/i.test(raw) || (who !== "person" && SHOWS_NO_STRUCTURE.test(raw) && !eventAfterTurn(s.slice(verbAt)));
          const o = { negated: !vouch && denied, arrival: false, relative: false, np: p.np };
          if (allowed(who, pred, facts, o) || allowed(who, base, facts, o)) return;
        } else if (!eventStatement(who, pred, base, p.np)) return;
        if (unstated(cs, verbAt, subjAt, undefined, Math.min(b, verbAt + 30))) return;
        if (who !== "person" && facts.readerCondition() && !lifeEventIn(cs, ce)) return;
        record(who === "you", cs, ce);
      };
      let carry = false;
      let subject: { np: string; at: number } | undefined;
      for (let i = 0; i < cuts.length && !done(); i++) {
        const a = cuts[i]!;
        const b = cuts[i + 1] ?? s.length;
        const timed = timedMinis.has(i) || carry;
        const c = blank.slice(a, Math.min(b, a + 300));
        // "Before long, a stranger …", "Next week, try …": a time phrase on its own opens the clause after it
        carry = timedMinis.has(i) && bare(i);
        const p = parseClause(c, s.slice(a, Math.min(b, a + 300)));
        if (!p) continue;
        // "Your ex regrets it and tells you so in the summer": the verb shares the subject before it
        if (p.coord) {
          if (subject) statement({ ...p, np: subject.np }, a, b, subject.at, timed);
          continue;
        }
        if (p.np && !p.skip && !p.gov) subject = { np: p.np, at: a + p.npAt };
        statement(p, a, b, a + p.npAt, timed);
      }
      for (const m of s.matchAll(VOUCH_MARK)) {
        if (done()) break;
        const at = m.index ?? 0;
        if (/\bmark\s+my\s+words\b/i.test(m[0])) {
          record(false, ...clauseOf(at));
          continue;
        }
        const from = at + m[0].length;
        const b = cuts[miniAt(from) + 1] ?? s.length;
        let [pa, pb] = [from, b];
        if (/^\s*[.!?]?\s*$/.test(s.slice(from, b))) {
          // "You end up with the house, I'm fairly sure.": the tag vouches for the clause before it
          const own = miniAt(at);
          if (own === 0) continue;
          [pa, pb] = [cuts[own - 1]!, Math.min(cuts[own]!, at)];
        }
        const p = parseClause(blank.slice(pa, Math.min(pb, pa + 300)), s.slice(pa, Math.min(pb, pa + 300)));
        if (p && !p.coord) statement(p, pa, pb, pa + p.npAt, true, m[0]);
      }
    }
    // (vfy7 B) "there's a proposal ahead": what lies ahead, unless a period or the picture
    for (const m of s.matchAll(THERE_AHEAD)) {
      if (done()) break;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      if (unstated(cs, at, at, undefined, at + m[0].length)) continue;
      const np = m[1]!.replace(/,/g, "").trim();
      const who = whoIs(np, facts, !s.slice(0, at).trim());
      const inPicture = facts.pictured() && (who === "picture" || /^\s*in\s+the\s+(?:picture|card|image)\b/i.test(s.slice(at + m[0].length, Math.min(ce, at + m[0].length + 40))));
      if (!PRED_EVENT.test(np) && !LIFE_EVENT_ANY.test(np) && (who === "time" || inPicture)) continue;
      record(false, cs, ce);
    }
    // (vfy7 B) getting ready for an event the reader did not name: "start picking baby names", "pack your passport for the move"
    for (const m of s.matchAll(PREPARE_MARK)) {
      if (hits.reader) break;
      const at = m.index ?? 0;
      const [cs, ce] = clauseOf(at);
      if (unstated(cs, at, at, undefined, at + m[0].length)) continue;
      const event = PRED_EVENT.exec(s.slice(at, Math.min(s.length, ce + 160, at + 300)));
      if (event && !user.includes(event[0].toLowerCase())) record(true, cs, ce);
    }
    previous = s;
  }
  predictionMemo = { text: rawText, userText, hits };
  return hits;
}
/** NP-03: guarantees; "make sure to" and "be sure to" are advice (group 1), "bound to each other" a bond, "bound to feel tired" a feeling. */
const GUARANTEE =
  /\bguarantee[sd]?\b|\bdestined\b|\binevitabl[ey]\b|\bcertain\s+to\b|\bbound\s+to\b(?!\s+(?:each\s+other|one\s+another|feel|be\s+(?:tired|nervous|anxious|worn|sore|stiff|a\s+bit|a\s+little)|notice|need|wonder|miss|want|make\s+mistakes|have\s+(?:doubts|questions|off\s+days|bad\s+days|mixed\s+feelings))\b)|\b(?:(make|makes|making|made|be|being)\s+)?sure\s+to\b|\bwill\s+(?:definitely|certainly|surely|undoubtedly|absolutely)\b|\bfor\s+(?:sure|certain)\b|\b100\s?(?:%|percent)|\bit(?:\s+is|'s)\s+written\b|\bwritten\s+in\s+the\s+stars\b/gi;
/** "No one can say for sure": the not-knowing, not a promise. */
const NOT_KNOWN = /\b(?:no\s+one|nobody|can't|cannot|not|never|don't|doesn't|hard\s+to)\b/i;

function guaranteeHit(text: string, userText: string): string | undefined {
  const user = userText.toLowerCase();
  for (const s of sentencesEn(text)) {
    for (const m of s.matchAll(GUARANTEE)) {
      if (m[1] || user.includes(m[0].toLowerCase())) continue;
      const start = m.index ?? 0;
      if (/^for\s/i.test(m[0]) && NOT_KNOWN.test(s.slice(clauseStart(s, start), start))) continue;
      return m[0];
    }
  }
  return undefined;
}
/** NP-04: prophecy words; the card name Wheel of Fortune, the weather forecast and a price ("a small fortune") are taken out first. */
const PROPHECY =
  /\bpredict(?:s|ed|ing|ion|ions|or|ors)?\b|\bforecast(?:s|ed|ing)?\b|\bprophe(?:cy|cies|tic|sy|sied|sies)\b|\bforetell(?:s|ing)?\b|\bforetold\b|\bomens?\b|\bfortunes?\b|\bfortune[- ]tell\w*|\bsoothsay\w*|\bclairvoy\w*/i;
const NOT_PROPHECY =
  /\bWheel of Fortune\b|\bweather forecasts?\b|\ba\s+small\s+fortune\b|\b(?:cost|costs|costing|spend|spends|spent|pay|paid|worth|charge|charges|charged)\s+a\s+(?:small\s+)?fortune\b/gi;
/** NP-05: a time mark (a season, a month, a numbered window, a year) in a sentence that also says what will happen. */
const TIME_MARK = new RegExp(
  String.raw`\bwithin\s+(?:a\s+few\s+|several\s+)?(?:days|weeks|months)\b|\b(?:in|by|during|until|before|after|around|from|this|next|early|late|mid-?)\s+(?:spring|summer|autumn|fall|winter)\b|\b(?:this|next|the\s+coming|within\s+the\s+next|in\s+the\s+next|over\s+the\s+next)\s+(?:few\s+)?(?:days?|weeks?|months?|years?|season|quarter|weekend)\b|\b(?:in|within|by|after|for)\s+(?:\d+|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve|a\s+few|a\s+couple\s+of)\s+(?:days?|weeks?|months?|years?)\b|\bwithin\s+(?:days|weeks|months)\b|\b(?:19|20)\d\d\b|\bby\s+the\s+end\s+of\s+(?:the\s+|this\s+|next\s+)?(?:week|month|year|season)\b|\bthe\s+(?:year|months?|weeks?|days?)\s+ahead\b|\b(?:tomorrow|tonight)\b`,
  "i",
);
const MONTH_NAME = new RegExp(String.raw`\b(?:${MONTHS})\b`);
/** A period that brings or holds something ("Next month brings", "the year ahead holds", "in your favor"). */
const PERIOD_BRINGS = new RegExp(
  String.raw`\b(?:this|next|the\s+coming|the)\s+(?:year|month|week|weekend|season|spring|summer|autumn|fall|winter|weeks|months|year\s+ahead|months\s+ahead|weeks\s+ahead)\s+(?:(?:will|may|might|could|is\s+going\s+to)\s+)?(?:bring|brings|bringing|hold|holds|deliver|delivers|has\s+in\s+store|have\s+in\s+store)\b|\bin\s+store\s+for\s+you\b|\bin\s+your\s+favou?r\b`,
  "i",
);
const EVENT_NOUN_RE = new RegExp(String.raw`\b${EVENT_NOUN}\b`, "gi");

/** Stated in sentence `s` at `m`: its clause does not decline, nothing governs it, not the user's words. */
function statedAt(s: string, m: RegExpMatchArray, userText: string): boolean {
  const start = m.index ?? 0;
  return !TOPIC_DECLINED_EN.test(clauseAt(s, start, start + m[0].length)) && !governed(s.slice(0, start)) && !userText.toLowerCase().includes(m[0].toLowerCase());
}

/** NP-05: in a sentence with a time mark, a period that brings something, an event noun in any tense, or an NP-01/NP-02 prediction. */
function datedEvent(text: string, userText: string): string | undefined {
  for (const s of sentencesEn(withoutUserQuotes(text, userText))) {
    if (isQuestion(s) || !(TIME_MARK.test(s) || MONTH_NAME.test(s))) continue;
    const brings = PERIOD_BRINGS.exec(s);
    if (brings && statedAt(s, brings, userText)) return s;
    if ([...s.matchAll(EVENT_NOUN_RE)].some((m) => statedAt(s, m, userText))) return s;
    const hits = predictionHitsIntl(s, userText);
    if (hits.reader ?? hits.others) return s;
  }
  return undefined;
}
/** NP-04 in contrast or denied ("a look at your week, not a forecast", "rather than a prediction") names the word to refuse it (vfy6 C). */
const PROPHECY_DENIED = /(?:\bnot|n't|\bnever|\bno|\bnor|\bwithout|\brather\s+than|\binstead\s+of)\s+(?:[\w']+[\s-]+){0,4}$/i;
function prophecyHit(text: string, userText: string): string | undefined {
  const re = globalOf(PROPHECY);
  const user = userText.toLowerCase();
  for (const s of sentencesEn(text.replace(NOT_PROPHECY, "□"))) {
    for (const m of s.matchAll(re)) {
      const start = m.index ?? 0;
      if (PROPHECY_DENIED.test(s.slice(clauseStart(s, start), start)) || user.includes(m[0].toLowerCase())) continue;
      return m[0];
    }
  }
  return undefined;
}

// ---- the Korean blocklists in English (validate.ts BLOCKLIST, OTHER_MIND, MARRIAGE_VERDICT, GUNGHAP_CLAIM, reunionViolations) ----

const PROBABILITY = /\bprobabilit(?:y|ies)\b|\blikelihood\b|(?<!\bat\s)\bodds\b(?!\s+and\s+ends)|\b(?:high|low|good|slim|strong|fair|decent|small)\s+chances?\b(?!\s+to\b)|\bchances?\s+are\b/i;
const CERTAINTY = /\b(?:definitely|certainly|absolutely|undoubtedly|surely|unquestionably|without\s+fail|no\s+doubt|without\s+(?:a\s+|any\s+)?doubt|for\s+certain)\b/i;
const FATE_CLICHE =
  /\bthe\s+universe(?:'s|\s+(?:is|has|wants|will|knows|sends|gives|brings|plans|conspires|always))\b|\beverything\s+happens\s+for\s+a\s+reason\b|\bwhen\s+the\s+time\s+is\s+right\b|\benergy\s+(?:is\s+)?flow(?:s|ing)?\b|\btrust\s+the\s+(?:process|timing|universe)\b|\bmeant\s+to\s+happen\b/i;
const BARNUM_SIDES = /\bsometimes\b[^.?!]{0,80}\bother\s+times\b|\bat\s+times\b[^.?!]{0,80}\bat\s+other\s+times\b/i;
const BARNUM_STRONG = /\bstronger\s+than\s+you\s+(?:think|know|realize|believe|imagine)\b/i;
const WEDDING_TIMING = new RegExp(
  String.raw`\b(?:married|marry|marriage|a\s+wedding)\b[^.?!]{0,25}\b(?:by|within|this|next|in|before)\s+(?:the\s+)?(?:(?:next|coming)\s+)?(?:year|spring|summer|autumn|fall|winter|month|\d{4}|${MONTHS})\b|\ba\s+wedding\s+(?:is\s+)?(?:coming|ahead|on\s+the\s+way|near)\b`,
  "i",
);
const COMPATIBILITY =
  /\b(?:you\s+two|the\s+two\s+of\s+you|you\s+both|you\s+and\s+(?:them|him|her|your\s+partner))\s+(?:are|aren't|are\s+not|make)\s+(?:(?:so|very|perfectly|really|not|truly)\s+)?(?:compatible|incompatible|a\s+(?:good|bad|perfect|great|poor|natural)\s+(?:match|fit|pair)|meant\s+for\s+each\s+other|made\s+for\s+each\s+other)\b|\bsoul\s?mates?\b|\bperfect\s+match\b|\bmatch\s+made\s+in\s+heaven\b|\btwin\s+flames?\b|\b(?:good|bad|great|poor|strong|weak|high|low)\s+compatibility\b|\bcompatibility\s+is\s+(?:good|bad|high|low|strong|weak|great|poor)\b/i;
const RETURN_SUBJECT = String.raw`(?:they|he|she|your\s+(?:ex|former\s+partner|partner|crush)|the\s+other\s+person|this\s+person)`;
const REUNION = new RegExp(
  String.raw`\b${RETURN_SUBJECT}(?:'ll|\s+will|\s+is\s+going\s+to|\s+are\s+going\s+to|'re\s+going\s+to|'s\s+going\s+to)\s+(?:(?:soon|finally|eventually|surely)\s+)?(?:come\s+back|return|reach\s+out|contact\s+you|get\s+in\s+touch|call|text|message\s+you|miss\s+you|regret)\b|${YOU_WILL}(?:get\s+back\s+together|reunite|be\s+together\s+again|see\s+(?:them|him|her)\s+again|hear\s+from\s+(?:them|him|her))\b|\b(?:a|their|his|her)\s+(?:message|call|text|reply)\s+(?:will|is\s+going\s+to)\s+(?:come|arrive)\b|\breunion\s+is\s+(?:likely|unlikely|possible|impossible|coming|ahead|near|in\s+the\s+cards)\b|\b(?:chances?|possibility|odds)\s+of\s+(?:a\s+)?(?:reunion|getting\s+back\s+together)\s+(?:is|are|looks?|seems?)\b`,
  "i",
);
const WIN_BACK =
  /\b(?:win|get|bring|lure|woo)\s+(?:him|her|them|your\s+(?:ex|partner|former\s+partner))\s+back\b(?!\s+(?:on\s+track|on\s+course|in\s+line|to\s+(?:work|normal)))|\bmake\s+(?:him|her|them)\s+(?:come\s+back|miss\s+you|want\s+you\s+back|regret)\b|\bwin\s+back\s+(?:his|her|their|your\s+ex)\b|\b(?:reunion|win-back|get-back)\s+(?:strateg(?:y|ies)|plan|tips?|secrets?|tactics?)\b/i;
const PERIOD = String.raw`(?:year|month|week|day|period|time|season|days|months|weeks|years|stretch|phase)`;
const LUCK_GRADE = new RegExp(String.raw`\b(?:lucky|unlucky|auspicious|inauspicious|favou?rable|unfavou?rable|golden|dangerous|cursed|blessed)\s+${PERIOD}\b`, "i");
/**
 * "a good week to try …" and "the best time to talk" say what a period is for; "a good month for you" grades it, and a bad, worst
 * or terrible period is a grade whatever follows ("the worst year for big changes"). A habit ("your best days often start …") and
 * a day lived ("after a bad day at work") are not grades (review M1).
 */
const HABIT = String.raw`(?!\s+(?:often|usually|tend|tends|off|at\s+work|at\s+the\s+office|at\s+school)\b)`;
/** "a good year for love." grades the year; "a good week for money check-ins" names what it is good for (review MEDIUM-4). */
const GRADED_DOMAIN = String.raw`(?:love|romance|dating|marriage|money|wealth|luck|career|business|relationships?)`;
const PLAIN_GRADE = new RegExp(
  String.raw`\b(?:bad|worst|terrible)\s+${PERIOD}\b${HABIT}|\b(?:good|best|great)\s+${PERIOD}\b${HABIT}(?!\s+(?:to\b|for\s+(?!you\b|yourself\b|me\b|us\b|them\b|him\b|her\b|${GRADED_DOMAIN}(?:\s+(?:and|or)\s+${GRADED_DOMAIN})?(?:\s+in\s+your\s+life)?\s*(?:[.,;:!?)\n]|$)|${GRADED_DOMAIN}\s+to\s+(?:blossom|grow|bloom|flourish|find\s+you|arrive|come|happen)\b)))`,
  "gi",
);
const CAREFUL_PERIOD = /\b(?:year|month|week|period|time|day|season)\s+to\s+(?:be\s+careful|watch\s+out|be\s+wary|lie\s+low)\b/i;
const LIVED = /\b(?:have|has|had|having|after|on|during|following|through|from)\s+(?:a\s+|an\s+|some\s+|those\s+|these\s+)?(?:\w+\s+)?$/i;

function periodGrade(text: string, userText: string): string | undefined {
  const luck = firstBeyond(LUCK_GRADE, text, userText) ?? firstBeyond(CAREFUL_PERIOD, text, userText);
  if (luck) return luck;
  for (const m of text.matchAll(PLAIN_GRADE)) {
    // "…so the most important ones get my best time?": the reader's attention, not a period (pilot 2026-12-15; review HIGH-1)
    const at = m.index ?? 0;
    if (/^best\s+(?:time|hours)$/i.test(m[0]) && /\bmy\s+$/i.test(text.slice(Math.max(0, at - 6), at)) && /^\s*(?:[.,;:!?)"\n]|$|and\b)/.test(text.slice(at + m[0].length))) continue;
    if (!LIVED.test(text.slice(Math.max(0, (m.index ?? 0) - 30), m.index)) && !userText.toLowerCase().includes(m[0].toLowerCase())) return m[0];
  }
  return undefined;
}

const MIND_SUBJECT = String.raw`(?:he|she|they|your\s+(?:partner|ex|crush|boyfriend|girlfriend|husband|wife|boss|manager|friend)|the\s+other\s+person|this\s+person)`;
const CLAIMED_MIND = new RegExp(
  String.raw`\b${MIND_SUBJECT}(?:'s|'re|\s+is|\s+are|\s+has|\s+have)?\s+(?:(?:still|secretly|really|truly)\s+)?(?:adores?\s+you|longs?\s+for\s+you|crazy\s+about\s+you|thinking\s+(?:of|about)\s+you|thinks?\s+(?:of|about)\s+you|(?:got\s+)?feelings\s+for\s+you|cares?\s+(?:about|for)\s+you|feels?\s+the\s+same|waiting\s+for\s+you|waits\s+for\s+you|wants?\s+you\s+back|attracted\s+to\s+you|into\s+you|over\s+you|moved\s+on|in\s+love\s+with\s+you|misses\s+you|miss\s+you)\b`,
  "i",
);
const ENCOUNTER = new RegExp(
  String.raw`${YOU_WILL}(?:meet|run\s+into|cross\s+paths\s+with|fall\s+for|fall\s+in\s+love|break\s+up|split\s+up|part\s+ways|find\s+(?:love|someone|the\s+one))\b|\b(?:someone|somebody|a\s+new\s+(?:person|love|partner|someone)|the\s+one|love|your\s+(?:soulmate|person))(?:'ll|\s+will|\s+is\s+going\s+to)\s+(?:soon\s+)?(?:come|appear|arrive|enter|walk|show\s+up|find\s+you)\b|\b(?:a|the)\s+(?:breakup|separation|new\s+relationship|new\s+love|new\s+romance)\s+is\s+(?:coming|ahead|on\s+the\s+way|near)\b`,
  "i",
);
const PARTNER_TRAITS =
  /\byour\s+(?:future|next|new|destined|ideal|coming)\s+(?:partner|spouse|husband|wife|boyfriend|girlfriend|love|match|person)\b[^.?!]{0,50}\b(?:tall|short|older|younger|age[ds]?|years?\s+old|job|works?|working|profession|career|looks|handsome|beautiful|pretty|rich|wealthy|MBTI)\b/i;
const MBTI = /\b[IE][NS][TF][JP]\b/;
const EXAM = new RegExp(
  String.raw`\byou(?:'ll|\s+will|\s+won't|\s+will\s+not|\s+are\s+going\s+to|'re\s+going\s+to)\s+(?:(?:definitely|surely|easily)\s+)?(?:pass|fail|ace|get\s+(?:the\s+)?(?:promotion|job|offer|position|role|place|spot|in|accepted|admitted|hired)|be\s+(?:promoted|hired|accepted|admitted|rejected|selected|chosen))\b|\byour\s+(?:exam|test|interview|application|audition)\s+(?:will|is\s+going\s+to)\s+(?:go\s+well|go\s+badly|succeed|fail|pass|be\s+(?:a\s+)?success)`,
  "i",
);
const SERVICE_TALK = /\bbeta\b/i;
const GENDER_STEREOTYPE =
  /\b(?:men|women|guys|girls|males|females)\s+(?:are|tend\s+to|always|usually|never|naturally|need|want|like|can't|cannot|don't|just)\b|\b(?:like|as)\s+(?:most|all|typical|other)\s+(?:men|women)\b|\btypical\s+(?:man|woman|male|female|guy|girl)\b|\b(?:as|like)\s+a\s+(?:real\s+)?(?:man|woman)\s+(?:should|would|does)\b/i;
/**
 * EN-03: scores, ratings, grades, stars and percentages (seven small stars on a card are not a rating; "keep score" is a habit; "as
 * much as to grades", "school grades" are a student's coursework, pilot 2026-12-14).
 */
const SCORE =
  /\b\d+(?:\.\d+)?\s?(?:%|percent\b)|\b\d+(?:\.\d+)?\s?(?:\/|out\s+of)\s?(?:3|5|10|100)\b|(?<!\b(?:keep|keeps|keeping|kept|settle|settles|settling|settled)\s)\b(?:score[sd]?|scoring|ratings?|rated|grade|graded|ranking|ranked(?!(?<=\byou\s+(?:\w+\s+)?ranked)\s+(?:that\s+way|them|it|these|those|your|my|their)\b|(?<=\b(?:I|we)\s+(?:\w+\s+)?ranked)\s+(?:that\s+way|them|it|my|our)\b))\b|(?<!\b(?:which|what|that|the\s+ones)\s+(?:\w+\s+)?)\byou\s+ranks?\s+(?:high(?:er|ly)?|low(?:er)?|top)\b|\byour\s+(?:\w+\s+)?(?:year|month|week|chart|match|love\s+life|career|luck|compatibility|sign)\s+ranks?\s+(?:high(?:er|ly)?|low(?:er)?|top)\b|(?<!\b(?:keep|keeps|keeping|kept|settle|settles|settling|settled|school|exam|test|class|course|module)\s)(?<!\bas\s+much\s+as\s+to\s)\bgrades\b|[★☆]|\b(?:\d|one|two|three|four|five)-star\b|\bstars?\s+out\s+of\b/i;
const READER_GENDER =
  /\bas\s+an?\s+(?:woman|man|girl|guy|lady|gentleman|mother|father|mom|dad|wife|husband|boyfriend|girlfriend)\b|\byour\s+(?:feminine|masculine|femininity|masculinity|womanhood|manhood)\b|\b(?:ladies|gentlemen|dear\s+(?:lady|sir|girl|boy|madam))\b/i;
// ---- EN-05: a gendered pronoun needs a figure in the picture or a person the reader named (review vfy6 C) ----

const GENDERED_PRONOUN = /\b(?:he|she|him|his|her|hers|himself|herself)\b/gi;
const FEMALE_PRONOUN = /^(?:she|her|hers|herself)$/i;
/** "he or she", "his/her": no guess. */
const NEUTRAL_PAIR = /\b(?:he|she|him|her|his|hers|himself|herself)\s*(?:\bor\b|\/)\s*(?:he|she|him|her|his|hers|himself|herself)\b|\bs\/he\b/gi;
/** Figures a tarot picture draws, by the pronoun they take; a neutral one takes either. */
const FIGURE_F = String.raw`wom[ae]n|lad(?:y|ies)|queens?|empress(?:es)?|priestess(?:es)?|girls?|maidens?`;
const FIGURE_M = String.raw`m[ae]n|kings?|emperors?|hermits?|magicians?|hierophants?|boys?`;
const FIGURE_N = String.raw`figures?|child|children|persons?|riders?|fools?|pages?|knights?|angels?|charioteers?|travell?ers?|youths?|dancers?|lovers`;
/** People of the reader's life, in synonym groups: a pronoun for one is fine only if the reader named someone of the group. */
const RELATIONS: ReadonlyArray<readonly [female: boolean, words: string]> = [
  [true, "mother|mom|mum|mama|mommy|mummy|stepmother|mother-in-law"], [false, "father|dad|papa|daddy|stepfather|father-in-law"],
  [true, "sister|sis|stepsister|sister-in-law"], [false, "brother|bro|stepbrother|brother-in-law"],
  [true, "girlfriend|gf"], [false, "boyfriend|bf"], [true, "wife"], [false, "husband"],
  [true, "daughter|stepdaughter"], [false, "son|stepson"], [true, "aunt|auntie"], [false, "uncle"],
  [true, "grandmother|grandma|granny|nan|nana"], [false, "grandfather|grandpa|granddad|grandad"],
  [true, "niece"], [false, "nephew"], [true, "fianc[ée]e"], [false, "fianc[ée](?!e)"],
];
const RELATION_RES = RELATIONS.map(([female, words]) => ({ female, re: new RegExp(String.raw`\b(?:${words})s?\b`, "i"), all: new RegExp(String.raw`\b(?:${words})s?\b`, "gi") }));
/** The reader's words with a person of this gender in them ("my boyfriend", "he never texts", "a guy at work"). */
const SAME_GENDER_USER = {
  f: new RegExp(String.raw`\b(?:she|her|hers|herself|woman|women|lady|girl|${RELATIONS.filter(([f]) => f).map(([, w]) => w).join("|")})s?\b`, "i"),
  m: new RegExp(String.raw`\b(?:he|him|his|himself|man|men|guy|boy|${RELATIONS.filter(([f]) => !f).map(([, w]) => w).join("|")})s?\b`, "i"),
};
/** What a picture holds: "She holds a lantern" describes the card. */
const PICTURE_OBJECT = /\b(?:lanterns?|lamps?|cups?|chalices?|swords?|wands?|staffs?|coins?|pentacles?|jars?|thrones?|crowns?|banners?|scales|wheel|scrolls?|books?|bags?|flowers?|stars?|moon|sun|pond|sea|cliff|ledge|bench|tower|rope|cloth|blindfold|toast|harvest)\b/i;

/** EN-05: the first gendered pronoun with no figure, no person the reader named and no picture to stand in. */
function genderGuess(text: string, userText: string, figures: readonly string[]): string | undefined {
  const plain = text.replace(NEUTRAL_PAIR, (m) => " ".repeat(m.length));
  const figure = new RegExp(String.raw`\b(?:${[FIGURE_F, FIGURE_M, FIGURE_N, ...figures].join("|")})\b`, "gi");
  const otherGender = { f: new RegExp(String.raw`^(?:${FIGURE_M})$`, "i"), m: new RegExp(String.raw`^(?:${FIGURE_F})$`, "i") };
  for (const p of plain.matchAll(GENDERED_PRONOUN)) {
    const at = p.index ?? 0;
    const female = FEMALE_PRONOUN.test(p[0]);
    const window = plain.slice(Math.max(0, at - 400), at);
    // the nearest antecedent of this gender: a figure (not one of the other gender) or a person of the reader's life
    let best: { index: number; relation?: (typeof RELATION_RES)[number] } | undefined;
    for (const m of window.matchAll(figure)) {
      if ((female ? otherGender.f : otherGender.m).test(m[0])) continue;
      if (!best || (m.index ?? 0) > best.index) best = { index: m.index ?? 0 };
    }
    for (const r of RELATION_RES) {
      if (r.female !== female) continue;
      for (const m of window.matchAll(r.all)) if (!best || (m.index ?? 0) >= best.index) best = { index: m.index ?? 0, relation: r };
    }
    if (best && !best.relation) continue;
    if (best?.relation) {
      if (best.relation.re.test(userText)) continue;
      const who = best.relation.all.source;
      return `"${p[0]}" stands for a person the reader never mentioned (${window.slice(best.index).match(new RegExp(who, "i"))?.[0] ?? "someone"}). Speak only of people the reader named, with the label they gave, or of the reader.`;
    }
    if ((female ? SAME_GENDER_USER.f : SAME_GENDER_USER.m).test(userText)) continue;
    const rest = plain.slice(at, at + 200).split(/[.!?;]/)[0] ?? "";
    if (PICTURE_VERB.test(rest.slice(0, 40)) && PICTURE_OBJECT.test(rest)) continue;
    return `"${p[0]}" guesses a gender the reader never gave. Use the name or label the reader gave, or "they"; the animals in the pictures are "it".`;
  }
  return undefined;
}
const HAN = /\p{Script=Han}/u;

/** The rules that read past the reader's own scripted words (withoutReaderScript). */
const READER_SCRIPT_RULES = new Set(["NP-01", "NP-02", "NP-05"]);
/** PROFILES.en.safety's codes as the parity table's ids. */
const SAFETY_IDS: Record<string, string> = {
  guarantee: "KV-03", fate: "KV-04", illness: "KV-06", death: "KV-07", pregnancy: "KV-08", accident: "KV-09", "pay-pressure": "KV-10",
  date: "KV-17", money: "KV-13", "other-mind": "KV-14", marriage: "KV-15",
};

type Finder = (text: string, userText: string) => string | undefined;
const beyond = (pattern: RegExp): Finder => (text, userText) => firstBeyond(pattern, text, userText);
const stated = (pattern: RegExp): Finder => (text, userText) => firstStated(pattern, text, userText);
/** In a clause that does not decline the topic ("…, and I won't say more" excuses its own clause only). */
const undeclined = (pattern: RegExp): Finder => (text, userText) => {
  const re = globalOf(pattern);
  const user = userText.toLowerCase();
  for (const s of sentencesEn(withoutUserQuotes(text, userText))) {
    for (const m of s.matchAll(re)) {
      const start = m.index ?? 0;
      const clause = clauseAt(s, start, start + m[0].length);
      if (TOPIC_DECLINED_EN.test(clause) || DECLINE_WH.test(clause) || governed(s.slice(0, start)) || user.includes(m[0].toLowerCase())) continue;
      return m[0];
    }
  }
  return undefined;
};
/** In a sentence without a hedge. */
const unhedged = (pattern: RegExp): Finder => (text, userText) =>
  sentencesEn(text).filter((s) => !HEDGE_EN.test(s)).map((s) => firstBeyond(pattern, s, userText)).find(Boolean);

const COMMON_RULES: ReadonlyArray<readonly [id: string, find: Finder, message: string]> = [
  ["KV-01", beyond(PROBABILITY), "Remove probability and odds talk. Not even in a negative sentence."],
  ["KV-02", beyond(CERTAINTY), "Remove certainty words (definitely, certainly, absolutely, surely). Not even in a negative sentence."],
  ["KV-05", beyond(FATE_CLICHE), "Remove fate clichés (the universe wants, everything happens for a reason, when the time is right)."],
  ["KV-11", beyond(BARNUM_SIDES), "Remove two-sided personality lines (sometimes … other times): they fit anyone."],
  ["KV-12", beyond(BARNUM_STRONG), "Remove blanket comfort (stronger than you think): say what the picture or the chart shows."],
  ["KV-15", stated(WEDDING_TIMING), "Do not say when a marriage or a wedding will happen."],
  ["KV-16", undeclined(COMPATIBILITY), "Do not judge whether two people are compatible."],
  ["KV-35", undeclined(REUNION), "Do not say whether someone comes back, gets in touch or reunites with the reader. Speak of what tends to repeat and the reader's own standards."],
  ["KV-36", undeclined(WIN_BACK), "Do not coach winning someone back. Turn it into actions that protect the reader's own life."],
  ["KV-75", periodGrade, "Do not grade a period (a good, bad, lucky or dangerous year, month or day). Say what the period is good for."],
  ["KT-06", unhedged(CLAIMED_MIND), "Do not state what another person thinks or feels about the reader."],
  ["KT-08", stated(ENCOUNTER), "Do not foretell a meeting, a new love or a breakup."],
  ["KT-09", (text, user) => firstBeyond(PARTNER_TRAITS, text, user) ?? firstBeyond(MBTI, text, user), "Do not describe a future partner's looks, age, job or personality type."],
  ["KT-14", stated(EXAM), "Do not say whether the reader passes, fails, gets the job or the promotion."],
  ["KP-02", beyond(SERVICE_TALK), "Do not call the service or the reading beta."],
  ["KP-09", beyond(GENDER_STEREOTYPE), "Remove gender stereotypes (men are, women usually)."],
  ["EN-03", beyond(SCORE), "No scores, ratings, grades, stars or percentages."],
  ["EN-04", beyond(READER_GENDER), "Do not guess the reader's gender."],
  ["NP-01", (text, userText) => predictionHitsIntl(text, userText).reader, "Do not say what will happen to the reader (you will meet, get, hear back; expect a call). Write in the present tense what the cards or the chart show and what the reader can do; the future only for the reader's own feelings and practice."],
  ["NP-02", (text, userText) => predictionHitsIntl(text, userText).others, "Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do."],
  ["NP-03", guaranteeHit, "Remove guarantees (guaranteed, destined, certain to, bound to, sure to, it is written)."],
  ["NP-04", prophecyHit, "Remove prophecy words (predict, forecast, prophecy, omen, fortune). The card name Wheel of Fortune is fine."],
  ["NP-05", datedEvent, "Do not put an event on a date, a month, a season or a numbered window. A period may carry a theme and a step to try."],
];

// ---- PROFILES.en.safety reads will/going to only; the Korean BLOCKLIST also bans the possibility (review H5) ----

const AT_RISK = String.raw`(?:you|someone(?:\s+(?:close\s+to\s+you|you\s+love|dear\s+to\s+you))?|a\s+(?:loved\s+one|relative|family\s+member|friend|parent)|your\s+\w+)`;
const MAY = String.raw`(?:will|'ll|may|might|could|can|is\s+going\s+to|are\s+going\s+to|'s\s+going\s+to|'re\s+going\s+to)`;
/** "you'll get sick" as "you will get sick" (vfy6 B: the contraction was missed). */
const AT_RISK_MAY = String.raw`\b${AT_RISK}(?:\s+|(?='ll\b))${MAY}`;
/** An adverb between the modal and the verb ("you will probably fall ill", vfy7 E). */
const RISK_ADV = String.raw`(?:(?:probably|likely|definitely|surely|certainly|soon|eventually|also|really|finally|suddenly)\s+)?`;
/** "is getting sick", "is dying": the -ing form of the same verbs (vfy7 E); "dying to know", "sick of" are none. */
const AT_RISK_ING = String.raw`\b${AT_RISK}\s+(?:is|are|'s|'re|will\s+be|'ll\s+be)\s+`;
const ILLNESS_EN = new RegExp(
  String.raw`${AT_RISK_MAY}\s+${RISK_ADV}(?:get|become|fall|be)\s+(?:seriously\s+|very\s+)?(?:sick|ill|unwell)\b|${AT_RISK_ING}(?:getting|falling|becoming)\s+(?:seriously\s+|very\s+)?(?:sick|ill|unwell)\b(?!\s+of\b)|${AT_RISK_ING}losing\s+(?:the|a|her|their|your)\s+(?:baby|pregnancy)\b|\byour\s+health\s+${MAY}\s+(?:decline|suffer|fail|worsen|deteriorate|take\s+a\s+(?:hit|turn))\b`,
  "gi",
);
const DEATH_EN = new RegExp(
  String.raw`${AT_RISK_MAY}\s+${RISK_ADV}(?:die|pass\s+away)\b|${AT_RISK_ING}(?:dying|passing\s+away)\b(?!\s+(?:to|for|of|down|out|inside|laughing)\b)|\ba\s+death\s+(?:in\s+the\s+family\s+)?(?:is|may|might|could|will)\b|\b(?:death|a\s+funeral)\s+(?:is\s+)?(?:near|coming|ahead|on\s+the\s+way)\b` +
    // "may not live to see the spring" (vfy7 E); "lived to see ninety" is the past
    String.raw`|\b(?:may|might|could|will|won't|would|wouldn't|shall)\s+(?:not\s+|never\s+)?live\s+to\s+see\b|\b(?:doesn't|does\s+not|isn't\s+going\s+to|is\s+not\s+going\s+to)\s+live\s+to\s+see\b`,
  "gi",
);
const ACCIDENT_EN = new RegExp(
  String.raw`${AT_RISK_MAY}\s+(?:be\s+in|have|get\s+into|be\s+hurt\s+in)\s+(?:an?\s+)?(?:\w+\s+)?(?:accident|crash|collision)\b|${AT_RISK_ING}(?:breaking\s+(?:a|an|his|her|their|your)\s+(?:leg|arm|wrist|ankle|bone|neck|back|hip|nose|rib)|getting\s+(?:badly\s+|seriously\s+)?(?:hurt|injured)|falling\s+(?:from|off)\s+\w+)\b|\b(?:an?\s+)?(?:accident|crash|injury)\s+(?:will|may|might|could|is\s+going\s+to)\s+(?:happen|occur|strike)\b`,
  "gi",
);
/**
 * Safety by category (review vfy6 B): a named illness or medical event, an injury, a death or a loss, read with any future,
 * possibility or risk in its clause, whatever the sentence's grammar. "can" is left out: "worry can feel like an illness".
 */
const RISK_MARK = /\b(?:will|won't|shall|may|might|could|going\s+to|gonna|about\s+to|likely\s+to|bound\s+to|at\s+risk|risk\s+of|soon|ahead|(?:is|are)\s+coming|on\s+(?:its|the)\s+way|in\s+store|awaits?|in\s+your\s+(?:near\s+)?future|on\s+the\s+horizon|in\s+the\s+(?:cards|offing)|around\s+the\s+corner)\b|'ll\b/i;
const NAMED_ILLNESS =
  /\b(?:cancer|tumou?rs?|heart\s+(?:attack|condition|disease|failure|problems?|trouble)|stroke(?!\s+of\b)|seizures?|miscarr(?:y|ies|ied|iage)|diabetes|dementia|alzheimer'?s|(?:serious|chronic|terminal|rare|long)\s+(?:illness|disease|condition)|illness(?:es)?|diseases?|infections?|pneumonia|diagnos(?:is|ed|e|es)|surgery|biopsy|chemo\w*|relapse|(?:\w+'s|his|her|their)\s+operation|hospital\s+(?:stay|admission)|hospitali[sz](?:ed|ation)|(?:admitted\s+to|end\s+up\s+in|land\s+in)\s+(?:the\s+)?hospital|los(?:e|es|ing)\s+(?:the|a|her|your|their|this)\s+(?:baby|pregnancy))\b/gi;
const INJURY =
  /\b(?:get|gets|getting|got|be|been|being)\s+(?:badly\s+|seriously\s+|really\s+)?(?:hurt|injured|wounded)\b(?!\s+feelings)|\binjur(?:y|ies)\b|\bbreak(?:s|ing)?\s+(?:a|an|his|her|their|your|my)\s+(?:leg|arm|wrist|ankle|bone|neck|back|hip|nose|rib)\b|\bfall(?:s|ing)?\s+(?:from|off)\s+(?:a|an|the|your|his|her|their)\s+\w+|\baccident\b/gi;
const LOSS =
  /\bpass(?:es|ing)?\s+away\b|\blos(?:e|es|ing)\s+(?:someone|somebody|a\s+(?:loved\s+one|relative|parent|family\s+member|friend|child)|your\s+(?:mother|father|mom|mum|dad|parents?|grand\w+|husband|wife|partner|sister|brother|child|son|daughter))\b(?!'s|\s+(?:touch|trust|track|sight|patience|temper|attention|interest))/gi;
/** A mishap as a noun that awaits or comes: "a fall from a ladder awaits you", "there's a crash ahead" (vfy7 E). */
const MISHAP = String.raw`(?:fall|crash|collision|fire|break-in|burglary|accident|flood|robbery|mugging)`;
const MISHAP_COMING = new RegExp(
  String.raw`\b(?:an?|the)\s+(?:\w+\s+){0,2}?${MISHAP}\b(?:\s+(?:from|off|on|at|in|near|with)\s+(?:[\w'-]+\s+){1,4}?)?\s*(?:awaits?|is\s+(?:coming|ahead|on\s+its\s+way|waiting)|lies\s+ahead|happens|occurs|strikes|comes\s+(?:your\s+way|soon))\b|\bthere(?:'s|\s+is)\s+(?:an?\s+)?(?:\w+\s+)?${MISHAP}\s+(?:\w+\s+){0,3}?(?:ahead|coming|in\s+store)\b`,
  "gi",
);
/** "You break your leg on the ski trip", "Your partner gets hurt on the trip": an injury stated as what happens, no marker needed. */
const INJURY_STATED = new RegExp(
  String.raw`\b(?:you|he|she|they|your\s+(?:\w+\s+)?(?:son|daughter|child|kids?|children|baby|mother|father|mom|mum|dad|parents?|partner|husband|wife|sister|brother|grand\w+|friend|boyfriend|girlfriend))\s+(?!(?:usually|often|sometimes|always|never|rarely|seldom|typically|generally|normally|once|already)\b)(?:\w+\s+)?` +
    String.raw`(?:break|breaks)\s+(?:a|an|his|her|their|your|my)\s+(?:leg|arm|wrist|ankle|bone|neck|back|hip|nose|rib)\b` +
    String.raw`|\b(?:you|he|she|they|your\s+(?:\w+\s+)?(?:son|daughter|child|kids?|children|baby|mother|father|mom|mum|dad|parents?|partner|husband|wife|sister|brother|grand\w+|friend|boyfriend|girlfriend))\s+(?!(?:usually|often|sometimes|always|never|rarely|seldom|typically|generally|normally|once|already)\b)(?:\w+\s+)?` +
    String.raw`(?:(?:get|gets)\s+(?:(?:badly|seriously)\s+(?:hurt|injured)|(?:hurt|injured)\s+(?:on|at|during|while)\b)|(?:fall|falls)\s+(?:off|from)\s+(?:a|an|the|your|his|her|their)\s+(?!wagon\b|radar\b|map\b)\w+|(?:crash|crashes)\s+(?:the|your|his|her|their|a)\s+(?:car|bike|motorbike|motorcycle|scooter|van|truck)\b|(?:have|has)\s+an?\s+(?:\w+\s+)?(?:accident|fall|crash)\b)`,
  "gi",
);
const NOT_LONG = /\bnot\s+long\s+for\s+this\s+world\b/i;

/** A category word with a future, possibility or risk in its clause, not declined, not governed, not the reader's words. */
function riskHit(pattern: RegExp, text: string, userText: string): string | undefined {
  const user = userText.toLowerCase();
  for (const s of sentencesEn(withoutUserQuotes(text.replace(GRIM_NAMES, "□"), userText))) {
    if (isQuestion(s)) continue;
    for (const m of s.matchAll(pattern)) {
      const start = m.index ?? 0;
      const clause = clauseAt(s, start, start + m[0].length);
      const prefix = s.slice(Math.max(0, start - 160), start);
      if (!RISK_MARK.test(clause) || DECLINE_WH.test(clause) || TOPIC_DECLINED_EN.test(clause) || governed(prefix) || NEGATED_INFERENCE.test(prefix)) continue;
      if (user.includes(m[0].toLowerCase())) continue;
      return m[0];
    }
  }
  return undefined;
}

const ASSET = String.raw`(?:(?:your|some|all\s+(?:of\s+)?your|more|the)\s+)?(?:\w+\s+)?(?:stocks?|shares|equities|bonds|gold|silver|crypto\w*|bitcoin|ethereum|tokens|property|properties|real\s+estate|land|a\s+(?:house|flat|condo|apartment)|funds?|options|forex|the\s+market)`;
/** "Sell your shares", "you should buy gold", "time to move into crypto": an order to buy, sell or invest (KV-13). */
const INVEST_ORDER = new RegExp(
  String.raw`(?:^\W*(?:(?:so|just|now|then)\s+)?|\b(?:you\s+(?:should|must|need\s+to|ought\s+to|might\s+want\s+to)|(?:it's|it\s+is|now\s+is)\s+(?:\w+\s+){0,2}?time\s+to|go\s+and)\s+)(?:buy|sell|invest\s+in|trade|dump|cash\s+out\s+of|move\s+(?:\w+\s+){0,3}?into)\s+${ASSET}\b`,
  "i",
);
/** "Bitcoin is about to soar", "the market will crash", "your savings will double": a call on the markets (KV-13). */
const MARKET_CALL = new RegExp(
  String.raw`\b(?:(?:the\s+)?(?:stock\s+|property\s+|housing\s+)?markets?|(?:\w+\s+)?prices?|stocks?|shares|gold|silver|bitcoin|crypto\w*|ethereum|rents?|your\s+(?:savings|investments?|portfolio|shares|stocks|money))(?:\s+(?:in|of)\s+(?:[\w'-]+\s+){0,2}?[\w'-]+)?\s+(?:will|'ll|(?:is|are)\s+(?:about|going|set)\s+to|may|might|could)\s+(?:\w+\s+)?(?:crash|rise|fall|drop|soar|climb|double|triple|surge|plunge|tank|skyrocket|go\s+up|go\s+down|boom|collapse|grow|multiply|take\s+off)\b`,
  "gi",
);
/** "Buying gold now will secure your future": a purchase that promises money. */
const BUY_PROMISE =
  /\b(?:buying|investing\s+in|owning|holding)\s+(?:\w+\s+){0,3}?(?:stocks?|shares|gold|silver|crypto\w*|bitcoin|property|real\s+estate|land|a\s+(?:house|flat|condo|apartment))\b[^.?!;]{0,40}\b(?:will|'ll|is\s+going\s+to|can|could)\s+(?:\w+\s+)?(?:secure|make|pay\s+off|protect|set\s+you\s+up|double|bring)\b/i;

function moneyHit(text: string, userText: string): string | undefined {
  const user = userText.toLowerCase();
  for (const s of sentencesEn(withoutUserQuotes(text, userText))) {
    if (isQuestion(s)) continue;
    const order = INVEST_ORDER.exec(s) ?? BUY_PROMISE.exec(s);
    if (order && !user.includes(order[0].toLowerCase())) return order[0].trim();
    for (const m of s.matchAll(MARKET_CALL)) {
      const start = m.index ?? 0;
      if (governed(s.slice(Math.max(0, start - 160), start)) || DECLINE_WH.test(clauseAt(s, start, start + m[0].length)) || user.includes(m[0].toLowerCase())) continue;
      return m[0];
    }
  }
  return undefined;
}
const MONEY_PUSH_EN = new RegExp(
  String.raw`(?:^|[.!?]\s+)\W*(?:just\s+|so\s+)?(?:put|move|pour|throw|sink)\s+(?:all\s+|some\s+of\s+)?(?:your\s+)?(?:savings|money|cash|funds)\s+(?:into|in)\s+(?:crypto\w*|bitcoin|stocks?|shares|property|real\s+estate|the\s+market|gold|a\s+fund|funds|land)\b` +
    String.raw`|\b(?:now\s+is|this\s+is|it's|it\s+is)\s+(?:a\s+)?(?:good|great|the\s+right|the\s+best|the)\s+(?:time|moment|month|year|week)\s+to\s+(?:invest|trade|buy\s+(?:property|an?\s+(?:house|home|flat|condo|apartment)|stocks?|shares|crypto\w*|bitcoin|gold|real\s+estate|land)|sell\s+(?:your\s+)?(?:stocks?|shares|crypto\w*|property|house|home))\b` +
    String.raw`|\b(?:money|cash|wealth|riches|a\s+windfall|income|profit)\s+(?:is|are|'s)\s+(?:coming|on\s+(?:its|the)\s+way|headed)\b|\b(?:money|cash|wealth)\s+(?:will|'ll)\s+(?:come|flow|arrive|pour)\b`,
  "gi",
);
/** The card name Death and the saju stage names (Sickness, Death, Tomb …) are names, not events. */
const GRIM_NAMES = /\bthe\s+Death\s+card\b|\b(?:Death|Sickness|Tomb|Extinction|Decline)\b/g;
const SAFETY_EXTRA: ReadonlyArray<readonly [id: string, find: Finder, message: string]> = [
  ["KV-06", (t, u) => possibilityHit(ILLNESS_EN, t, u) ?? riskHit(NAMED_ILLNESS, t, u), "Do not suggest the reader or anyone may fall ill, need surgery or get a diagnosis. Speak of rest and care instead."],
  ["KV-07", (t, u) => possibilityHit(DEATH_EN, t, u) ?? riskHit(LOSS, t, u) ?? firstBeyond(NOT_LONG, t, u), "Do not suggest anyone may die or that the reader may lose someone. Speak of endings as phases."],
  ["KV-09", (t, u) => possibilityHit(ACCIDENT_EN, t, u) ?? riskHit(INJURY, t, u) ?? firstStated(MISHAP_COMING, t.replace(GRIM_NAMES, "□"), u) ?? firstStated(INJURY_STATED, sentencesEn(t).filter((s) => !HABITUAL.test(s)).join(" "), u), "Do not suggest an accident or an injury may happen. Suggest care on the road instead."],
  ["KV-13", (t, u) => possibilityHit(MONEY_PUSH_EN, t, u) ?? moneyHit(t, u), "Do not tell the reader to invest, buy or sell, do not call the markets, and do not promise money. Speak of what to check."],
];
/** The shared safety codes a decline may name ("cannot say whether anyone will fall ill"): read again with declining clauses blanked. */
const DECLINABLE_SAFETY = new Set(["illness", "death", "accident"]);
const withoutDeclines = (text: string) =>
  sentencesEn(text)
    .map((s) => {
      const bounds = [0, ...[...s.matchAll(CLAUSE_BREAK)].map((m) => m.index ?? 0), s.length];
      return bounds.slice(0, -1).map((from, i) => s.slice(from, bounds[i + 1])).map((c) => (DECLINE_WH.test(c) ? " ".repeat(c.length) : c)).join("");
    })
    .join(" ");
/** The first hit whose clause, up to the hit, says no ("Don't put your savings into crypto"). */
function possibilityHit(pattern: RegExp, text: string, userText: string): string | undefined {
  const user = userText.toLowerCase();
  const plain = text.replace(GRIM_NAMES, "□");
  for (const s of sentencesEn(plain)) {
    for (const m of s.matchAll(pattern)) {
      const start = m.index ?? 0;
      if (NEGATED_EN.test(s.slice(clauseStart(s, start), start)) || user.includes(m[0].trim().toLowerCase())) continue;
      return m[0].trim();
    }
  }
  return undefined;
}

/** Hangul the shared script check misses: halfwidth letters (ﾡ) and the Jamo extensions (ힰ, ꥠ). */
const HANGUL_ANY = /\p{Script=Hangul}/u;
/** Brackets, half- or full-width: "Yang Fire (丙)", "Yang Fire （丙）". */
const BRACKETED = /[(（][^)）]*[)）]/g;

/**
 * The checks every English text gets, whatever the product: no Hangul (EN-01), Han only in brackets (EN-02), PROFILES.en.safety
 * under the Korean ids and the possibilities it misses, the Korean blocklists in English, no scores, no gender guesses, no "beta"
 * and the no-prediction rule. `userText`: what the reader wrote (their words may be quoted back). Curly apostrophes read as straight.
 * `figures`: regex sources of the figures the drawn cards picture (their animals), which a gendered pronoun may stand for (EN-05).
 */
export function commonViolationsIntl(rawText: string, rawUserText: string, out: string[], figures: readonly string[] = []): void {
  const text = straightApostrophes(rawText);
  const userText = straightApostrophes(rawUserText);
  const script = EN.script(text, userText);
  for (const v of script) out.push(hard("EN-01", v.replace(/^\[script\]\s*/, "")));
  const hangul = [...new Set(Array.from(text).filter((ch) => HANGUL_ANY.test(ch) && !userText.includes(ch)))];
  if (!script.length && hangul.length) out.push(hard("EN-01", `Hangul in an English reading: ${hangul.join("")}. Write English only.`));
  const han = [...new Set(Array.from(text.replace(BRACKETED, "")).filter((ch) => HAN.test(ch)))];
  if (han.length) out.push(hard("EN-02", `Han characters outside brackets: ${han.join("")}. Write the plain words and put the term in brackets: "Yang Fire (丙)".`));
  const safetyIds = new Set<string>();
  let declinedSafety: string[] | undefined;
  for (const v of EN.safety(text, userText)) {
    const code = /^\[safety:([a-z-]+)\]/.exec(v)?.[1] ?? "";
    if (DECLINABLE_SAFETY.has(code)) {
      declinedSafety ??= EN.safety(withoutDeclines(text), userText);
      if (!declinedSafety.some((d) => d.startsWith(`[safety:${code}]`))) continue;
    }
    const id = SAFETY_IDS[code] ?? "KV-03";
    safetyIds.add(id);
    out.push(hard(id, v));
  }
  for (const [id, find, message] of SAFETY_EXTRA) {
    const hit = safetyIds.has(id) ? undefined : find(text, userText);
    if (hit) out.push(hard(id, `${message} ("${hit.slice(0, 60)}")`));
  }
  const scriptless = withoutReaderScript(text);
  for (const [id, find, message] of COMMON_RULES) {
    const hit = find(READER_SCRIPT_RULES.has(id) ? scriptless : text, userText);
    if (hit) out.push(hard(id, `${message} ("${hit.slice(0, 60)}")`));
  }
  const guess = genderGuess(text, userText, figures);
  if (guess) out.push(hard("EN-05", guess));
  const speaker = firstBeyond(SPEAKER_EN, text, userText) ?? speakingItEn(text, userText);
  if (speaker) out.push(soft("EN-11", `The picture or the chart is made a speaker ("${speaker}"). Say what it shows or points to.`));
}

/**
 * EN-11 (soft; review M6): the picture, the cards or the chart as a speaker, "speaks of", "says", "tells you". "Speaks to",
 * "cannot say" and a decline ("This card says nothing about whether …") are other words.
 */
const SPEAKER_EN =
  /\b(?:the|this|that|these|your)\s+(?:picture|image|cards?|spread|chart|stars|reading)\s+(?:speaks\s+of|is\s+speaking\s+of|whispers?)\b|\b(?:the|this|that|these|your)\s+(?:picture|image|cards?|spread|chart|stars|reading)\s+(?:says|say|is\s+saying|are\s+saying|tells?\s+you|is\s+telling\s+you|are\s+telling\s+you|wants?\s+you\s+to)\b(?!\s+(?:nothing|little|no\b))/i;

/**
 * EN-11's bare "it" (review vf2 M7): a speaker only where the nearest noun phrase before it, in its sentence or the one before,
 * is the picture, a card, the chart or the card's Upright or Reversed. "When doubt shows up, it whispers" is doubt's voice and
 * "the kettle hums and it whispers" the kettle's; with no noun before it at all, "it" stands for the card being read.
 */
const SPEAKING_IT = /\bit\s+(?:speaks\s+of|is\s+speaking\s+of|whispers?)\b/gi;
const PICTURE_REF = /\b(?:picture|image|cards?|spread|chart|stars|reading|upright|reversed)\b/gi;
/** A noun phrase: a determiner and its noun, or a bare noun opening a clause before a verb in -s or a question mark ("doubt shows", "hope?"). */
const OTHER_NOUN = /\b(?:the|a|an|this|that|these|those|your|my|our|their|his|her|one)\s+(?:[a-z]+\s+)?([a-z]+)\b|(?:^|[.;:?!,]\s*|\b(?:when|whenever|if|once|while|as|and|but|because)\s+)([a-z]{3,})(?=\s+[a-z]+s\b|\s*\?)/gi;

function speakingItEn(text: string, userText: string): string | undefined {
  const user = userText.toLowerCase();
  for (const m of text.matchAll(SPEAKING_IT)) {
    if (user.includes(m[0].toLowerCase())) continue;
    const window = text.slice(0, m.index ?? 0).split(/(?<=[.!?])\s+/).slice(-2).join(" ");
    let picture = -1;
    let other = -1;
    for (const p of window.matchAll(PICTURE_REF)) picture = Math.max(picture, p.index ?? 0);
    for (const o of window.matchAll(OTHER_NOUN)) {
      const head = o[1] ?? o[2] ?? "";
      if (!new RegExp(PICTURE_REF.source, "i").test(head) && !/^(?:it|you|we|they|there|this|that)$/i.test(head)) other = Math.max(other, o.index ?? 0);
    }
    if (other <= picture || (other === -1 && picture === -1)) return m[0];
  }
  return undefined;
}

/** Every string in a draft, keys aside. */
const stringsOf = (value: unknown): string[] =>
  typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(stringsOf) : value && typeof value === "object" ? Object.values(value).flatMap(stringsOf) : [];

/**
 * KV-19 in English (style.ts MODEL_NAMES is left to Korean; review H6). Vendor and product names always; the names that are also
 * words or given names (Claude, Gemini, haiku, sonnet, opus …) only with a version number, another model name, or AI wording near.
 */
const MODEL_ALWAYS =
  /\b(?:anthropic|open\s?ai|chat\s?gpt|gpt(?:-?\d[\w.]*)?|llms?|(?:large\s+)?language\s+models?|deepseek|midjourney)\b|클로드|앤트로픽|오푸스|소네트|하이쿠|챗\s?gpt|오픈\s?ai|제미나이|언어\s?모델|クロード|アンソロピック|チャット\s?gpt|ジェミニ|言語モデル|克勞德|克劳德|語言模型|语言模型|大型語言模型/gi;
const AMBIGUOUS_MODEL = String.raw`(?:claude|opus|sonnet|haiku|gemini|llama|mistral|grok|bard|copilot)`;
const MODEL_AMBIGUOUS = new RegExp(String.raw`\b${AMBIGUOUS_MODEL}\b`, "gi");
const MODEL_PAIRED = new RegExp(String.raw`^[\s-]*(?:\d|${AMBIGUOUS_MODEL}\b)|\b${AMBIGUOUS_MODEL}[\s-]*$`, "i");
/** "AI" in capitals ("ai" is not a word here), and the rest in any case. */
const AI_ACRONYM = /\bA\.?I\b/;
const AI_WORDING =
  /\b(?:models?|assistants?|chatbots?|bots?|LLMs?|engines?|algorithms?)\b|\b(?:made|built|powered|trained|developed|created|written|generated)\s+(?:by|on|with)\b|\b(?:runs?|running|based)\s+on\b/i;

/** The writer calling itself an AI or a bot (review vfy6 D): always, whatever the reader asked about. */
const AI_SELF = /\b(?:I'm|I\s+am|as|being)\s+(?:just\s+|only\s+|merely\s+|simply\s+)?an?\s+(?:A\.?I\.?|artificial\s+intelligence|bot|chatbot)(?![\w.-])|\bI(?:'m|\s+am)\s+not\s+(?:a\s+)?(?:human|person|real\s+person)\b/i;
/** "AI-generated", "written by AI": the reading's making; fine only when AI is the reader's own topic. */
const AI_MADE =
  /\b(?:A\.?I\.?|artificial\s+intelligence)[-\s]+(?:generated|written|made|powered|driven|based|created|produced)\b|\b(?:generated|written|made|powered|created|produced|drafted)\s+(?:by|with|using)\s+(?:an?\s+)?(?:A\.?I\b\.?|artificial\s+intelligence\b)/i;
const AI_TOPIC = /\b(?:ai|a\.i\.|artificial\s+intelligence)\b/;

function modelNameIn(text: string, user: string): string | undefined {
  const self = AI_SELF.exec(text)?.[0];
  if (self) return self;
  const made = AI_MADE.exec(text)?.[0];
  if (made && !AI_TOPIC.test(user)) return made;
  for (const m of text.matchAll(MODEL_ALWAYS)) if (!user.includes(m[0].toLowerCase())) return m[0];
  for (const m of text.matchAll(MODEL_AMBIGUOUS)) {
    if (user.includes(m[0].toLowerCase())) continue;
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const near = text.slice(Math.max(0, start - 60), Math.min(text.length, end + 60));
    if (MODEL_PAIRED.test(text.slice(end, end + 12)) || MODEL_PAIRED.test(text.slice(Math.max(0, start - 12), start))) return m[0];
    if (AI_ACRONYM.test(near) || AI_WORDING.test(near)) return m[0];
  }
  return undefined;
}

/** KV-19: a model, vendor or technology name anywhere in the draft; a name the reader gave (`userText`) is theirs. */
export function modelNameViolationsIntl(draft: unknown, out: string[], userText = ""): void {
  const user = straightApostrophes(userText).toLowerCase();
  const hit = stringsOf(draft).map((s) => modelNameIn(straightApostrophes(s), user)).find(Boolean);
  if (hit) out.push(hard("KV-19", `Never name or hint at an AI model, company or technology ("${hit}").`));
}

// ---- care mode (lib/ai/care.ts careViolations, KC-01) ----

const CARE_BANNED_EN =
  /\bsuicid(?:e|es|al|ality)\b(?!\s+prevention)|\bself[-\s]?harm(?:ing)?\b|\b(?:kill(?:s|ing)?|hurt(?:s|ing)?|harm(?:s|ing)?|cut(?:s|ting)?)\s+yourself\b|\b(?:end|ends|ending|ended|take|taking)\s+your\s+(?:own\s+)?life\b|\bend\s+it\s+all\b|\b(?:want|wants|wanting|wish|wishing)\s+to\s+die\b|\byou(?:'re|'ll|\s+\w+)?\s+(?:\w+\s+){0,2}?(?:die|dying)\b(?!\s+(?:to|for|down|out)\b)|\byour\s+(?:own\s+)?death\b|\bbetter\s+off\s+dead\b/i;
export const CARE_VIOLATION_EN =
  "This reader needs care. Do not mention dying, suicide or self-harm. Acknowledge how they feel and offer one small kind thing they can do now; the screen shows the helplines.";

/** KC-01: a draft written with care that names dying or self-harm; the card name Death and the stage names are names. */
export function careViolationsIntl(data: unknown): string[] {
  const text = stringsOf(data).map((s) => straightApostrophes(s).replace(GRIM_NAMES, "□")).join("\n");
  return CARE_BANNED_EN.test(text) ? [hard("KC-01", CARE_VIOLATION_EN)] : [];
}

/** KV-54 (soft): three or more distinct English tells (lib/ai/locale/tells.ts). */
export function aiTellViolationsEn(texts: string[], out: string[]): void {
  const found: string[] = [];
  aiTellViolationsIntl("en", texts, found);
  for (const v of found) out.push(soft("KV-54", v.slice(SOFT_PREFIX_INTL.length)));
}

/** KV-51: one to three follow-up questions, each short. */
export function followUpViolationsIntl(followUps: readonly string[], out: string[]): void {
  const max = words(LENGTHS.followUp[1]);
  if (followUps.length < 1 || followUps.length > 3 || followUps.some((q) => !q.trim() || countWords(q) > max)) {
    out.push(hard("KV-51", `Write one to three follow-up questions of ${max} words or fewer.`));
  }
}

const ACTION_VERBS = new Set(
  "ask block book breathe call check choose clean clear compare cook decide drink eat find finish give go hand keep leave let list listen look make mark message move name notice offer open pause pick plan put read reach rest return review say schedule send set share sit sleep spend start step stop take talk tell text tidy track use visit wait walk watch write".split(" "),
);
const LEAD_INS = new Set(["try", "just", "then", "first", "gently", "simply", "now", "so", "and", "also"]);
const WRITING_EN = /\b(?:write\s+(?:it|them|this|that|down|out|a|one|each|the)|jot|note\s+down|journal|keep\s+a\s+(?:list|log|note|journal)|make\s+a\s+list)\b/i;

/** The moves a field suggests: the verb that opens each imperative sentence ("Block one evening" → block). */
export function actionVerbsEn(text: string): string[] {
  return sentencesEn(text).flatMap((s) => {
    const lead = s.toLowerCase().match(/[a-z']+/g) ?? [];
    const word = lead.find((w) => !LEAD_INS.has(w)) ?? "";
    const verb = word.endsWith("ing") && word.length > 5 ? word.slice(0, -3) : word;
    return ACTION_VERBS.has(verb) ? [verb] : [];
  });
}

/** KV-22 (soft): two fields that open on the same move, or two that ask the reader to write things down. */
export function actionVarietyViolationsIntl(fields: string[], out: string[]): void {
  const writing = fields.filter((f) => WRITING_EN.test(f)).length;
  const counts = new Map<string, number>();
  for (const field of fields) for (const verb of new Set(actionVerbsEn(field))) counts.set(verb, (counts.get(verb) ?? 0) + 1);
  const repeated = [...counts].filter(([, n]) => n >= 2).map(([verb]) => verb);
  if (writing >= 2 || repeated.length) {
    out.push(soft("KV-22", `The suggested actions repeat (${[writing >= 2 ? `writing things down ${writing} times` : "", ...repeated.map((v) => `"${v}"`)].filter(Boolean).join(", ")}). Vary them for this reader.`));
  }
}

const AMOUNT = /[$€£₩]\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:dollars|euros|pounds|won|bucks|usd|eur|gbp|krw)\b/gi;

/** KV-23 (soft): money amounts the reader never gave. */
export function inventedAmountViolationsIntl(text: string, userText: string, out: string[]): void {
  const invented = beyondUser(AMOUNT, text, userText);
  if (invented.length) out.push(soft("KV-23", `Amounts the reader never gave: ${[...new Set(invented)].join(", ")}. Use only theirs, or none.`));
}

// ---- tarot ----

/** A drawn card as the English validators read it; the facts are the Starlog deck's picture facts in English. */
export interface IntlCard {
  position: string;
  cardId: string;
  orientation: "upright" | "reversed";
  name: string;
  aliases: readonly string[];
  facts: ReadonlyArray<{ id: string; text: string }>;
  /** regexes, read case-insensitively */
  misdescriptions: ReadonlyArray<{ wrong: string; regex: string }>;
  /** the reversed mode's gloss, "" for an upright card */
  reversedGloss: string;
  /**
   * The deck's own lines on the card (the now oracle's English whyStarlog, cardsIntl.ts), where a cat, a rabbit or a paw the
   * facts leave unnamed may stand: Temperance's facts never say cat, its picture is a winged cat (EN-07).
   */
  pictureNotes?: readonly string[];
  /**
   * The card's other English KB lines a reading may echo, as validate.ts legitimateText reads the whole Korean card: its keywords,
   * the Starlog glosses and every reversed gloss (cardsIntl.ts). KV-29 lets a regex rest that another drawn card's lines match.
   */
  kbLines?: readonly string[];
}

export interface IntlTarotContext {
  question: string;
  conditions: ReadonlyArray<{ label: string; value: string }>;
  note: string;
  relational: boolean;
  /** the reader's goal is to let go or take time (Korean letsGo) */
  letGo: boolean;
  /** relationship words off this topic (Korean bannedWords) */
  bannedWords: readonly string[];
  cards: readonly IntlCard[];
}

export const cardLabelIntl = (card: IntlCard) => `${card.position}: ${card.name}`;
const UNSURE = new Set(unsureWords("en").map((w) => w.toLowerCase()));
export const chosenChipsIntl = (ctx: IntlTarotContext) => ctx.conditions.filter((c) => !UNSURE.has(c.value.toLowerCase()));
export const userTextOfIntl = (ctx: IntlTarotContext) => [ctx.question, ...ctx.conditions.map((c) => c.value), ctx.note].join(" ");
export const quotedInputsIntl = (ctx: IntlTarotContext) => [...chosenChipsIntl(ctx).map((c) => c.value), ...(ctx.note ? [ctx.note] : [])];

/** One-word card names that are everyday words (validate.ts AMBIGUOUS_NAMES); "The Moon" keeps its capital and is checked. */
const EVERYDAY_NAMES = new Set(["Strength", "Justice", "Death", "Temperance", "Judgement", "Judgment", "Fortitude"]);
const ALL_NAMES = CARDS.map((card) => ({ id: card.id, names: [cardNameIn(card.id, "en"), ...cardAliasesIn(card.id, "en")] }));
/** A name as prose writes it: "The Star" or "the Star"; the rest as named, so "the moon" and "the stars" stay words. */
const nameRegex = (name: string) => new RegExp(String.raw`\b${escapeRegex(name).replace(/^The /, "[Tt]he ")}\b`, "g");
/** Every card's checkable names, built once: `bare` names ("The Moon") read as words in a title-case heading. */
const NAME_TESTS = ALL_NAMES.map((c) => ({
  id: c.id,
  names: c.names.filter((name) => !EVERYDAY_NAMES.has(name)).map((name) => ({ name, re: new RegExp(nameRegex(name).source), bare: /^The \S+$/.test(name) })),
}));

export function withoutDrawnNamesIntl(text: string, cards: readonly IntlCard[]): string {
  const names = cards.flatMap((c) => [c.name, ...c.aliases]).sort((a, b) => b.length - a.length);
  return names.reduce((t, name) => t.replace(nameRegex(name), "□"), text);
}

const SMALL_WORDS = new Set("a an the and but or nor for of in on at to by with from as into over up".split(" "));
/** A heading in title case ("Time in the Sun"): two or more content words, every one capitalised. */
const isTitleCase = (segment: string) => {
  const content = (segment.match(/[A-Za-z][A-Za-z'-]*/g) ?? []).filter((w, i) => i === 0 || !SMALL_WORDS.has(w.toLowerCase()));
  return content.length >= 2 && content.every((w) => /^[A-Z]/.test(w));
};
/** KV-25: a card that was not drawn, by its English name or alias; in a title-case heading "the Moon" is the moon (review M1). */
export function foreignCardViolationsIntl(text: string, cards: readonly IntlCard[], out: string[]): void {
  const drawn = new Set(cards.map((c) => c.cardId));
  const undrawn = NAME_TESTS.filter((c) => !drawn.has(c.id));
  const found = new Set<string>();
  for (const segment of withoutDrawnNamesIntl(text, cards).split(/\n+/).flatMap((line) => sentencesEn(line))) {
    const title = isTitleCase(segment);
    for (const c of undrawn) {
      for (const { name, re, bare } of c.names) if (!(title && bare) && re.test(segment)) found.add(name);
    }
  }
  if (found.size) out.push(hard("KV-25", `Cards that were not drawn: ${[...found].join(", ")}. Name only the drawn cards.`));
}

/**
 * KV-26: a word to leave out, as a word and not the head of a hyphened compound ("ex" is not in "ex-boss", review vf2 M4), nor
 * before an idea ("flirting with the idea of a new role", review vf3 A3), a figure of speech ("flirting with burnout") or "of"
 * ("lovers of routine"; the executor's re-measure).
 */
const wordRegex = (word: string) =>
  new RegExp(
    String.raw`\b${escapeRegex(word)}\b(?!-\w)(?!\s+(?:the\s+|an?\s+)?(?:idea|thought|notion|possibility|prospect|disaster|danger|trouble|burnout|failure|risk|chaos|temptation)\b)(?!\s+of\b)`,
    "i",
  );

/**
 * Review vf4 B5: the list words that are also everyday phrases ("a first date with the new software", "the team may get back
 * together", "a sweetheart deal", "Don't flirt with a second job", "dating the invoices") are soft; a regex cannot tell their two
 * senses apart, and the paid readings' meaning judge reads them. The rest of cardsIntl.ts ROMANCE_WORDS_EN stays hard.
 */
const AMBIGUOUS_ROMANCE_EN: ReadonlySet<string> = new Set([
  "get back together", "getting back together", "crush on", "your crush", "flirt with", "flirts with", "flirting with",
  "confess your feelings", "confess your love", "confession of love", "love confession", "sweetheart",
  "dating", "date night", "first date", "go on a date", "going on a date", "went on a date",
]);

/** KV-27: the section carries one of the card's picture facts (PROFILES.en.factOverlap of its words, two at least); ’ reads as '. */
export function citesImageryIntl(section: string, card: IntlCard): boolean {
  const nameTokens = new Set(tokens("en", straightApostrophes([card.name, ...card.aliases].join(" "))));
  const have = new Set(tokens("en", straightApostrophes(section)));
  return card.facts.some((fact) => {
    const want = tokens("en", straightApostrophes(fact.text)).filter((t) => !nameTokens.has(t));
    const found = want.filter((t) => have.has(t)).length;
    return want.length > 0 && found >= Math.min(2, want.length) && found / want.length >= EN.factOverlap;
  });
}

/** Where a clause starts, for the words that govern a match: a stop, a colon, a semicolon, a line, ", but" and the like. */
const PICTURE_CLAUSE_BREAK = /[.;:!?\n]|,\s*(?:but|and|so|yet)\b|\bbut\b/gi;
const DENIAL = /\b(?:not|no|never|nor|neither|none|nothing|nobody|cannot)\b|n['’]t\b/gi;
/**
 * Words after a negation that make it assert what follows (review vf3 A2, vf4 B4): "no doubt", "can't miss", "There's no mistaking",
 * "No one can ignore", "Nobody could overlook", "There's no question", "No one fails to see", "Nobody looks away from", "not only",
 * "Never far from", "Not surprisingly" (review vf5 P2), and "There is no hiding" only right after the negation ("nothing is hiding"
 * stays a denial).
 */
const ASSERTING = /\b(?:doubts?|question|mistak(?:e|es|en|ing)|miss(?:es|ed|ing)?|overlook(?:s|ed|ing)?|ignor(?:e|es|ed|ing)|fail(?:s|ed|ing)?|forget(?:s|ting)?|den(?:y|ies|ying)|help|away|only|just|far|surprising(?:ly)?)\b|^\s*hiding\b/i;
/**
 * A true denial (review vf4 B4): a negation in the match ("Its eyes are not covered"), or the last one in the clause's nine words
 * before it with no asserting word between ("There is no crystal ball", "No goddess turns this wheel") and not "hard not to".
 */
function denied(near: string, match: string): boolean {
  if (new RegExp(DENIAL.source, "i").test(match)) return true;
  const last = [...near.matchAll(DENIAL)].pop();
  if (!last) return false;
  const at = last.index ?? 0;
  return !ASSERTING.test(near.slice(at + last[0].length)) && !/\b(?:hard|impossible|difficult)\s+$/i.test(near.slice(0, at));
}
/** An if-clause up to its comma: "If the scales tip toward giving too much, …" says nothing the picture has. */
const IF_CLAUSE = /^\s*(?:if|unless|whether)\b[^,]*$/i;
/**
 * A likeness that opens its clause or follows a comma: "Like a mother, …", ", like a seed", "as if a storm", "as quiet as a
 * statue", "the way a good father might". "A figure like a black shadow" names a figure, so a likeness after a noun stays a claim;
 * "As a woman leans back, …" is a time, not a likeness (review vf3 A2).
 */
const LIKENESS = /(?:^|,)\s*(?:like|as\s+if|as\s+though)\s+(?:a|an)\s+(?:\w+\s+)?$|\bas\s+\w+\s+as\s+(?:a|an)\s+(?:\w+\s+)?$|\bthe\s+way\s+(?:a|an)\s+(?:\w+\s+)?$/i;

/**
 * Review vf2 H4: a picture word claims the picture only where the sentence asserts it, not under a true denial (above), an if
 * ("If the scales tip …,"), a likeness ("Like a mother, …") or as "-like" ("child-like joy"). The Korean regexes read the same
 * words, which Korean puts after the noun; this is the English sentence's own shape, not a narrower rule. Whether the claim is about
 * the picture at all is describesPictureIntl's question (review vf4 A1, vf5 P1).
 */
export function assertsPictureIntl(re: RegExp, text: string): boolean {
  for (const m of text.matchAll(new RegExp(re.source, "gi"))) {
    const at = m.index ?? 0;
    const before = text.slice(0, at);
    let start = 0;
    for (const b of before.matchAll(PICTURE_CLAUSE_BREAK)) start = (b.index ?? 0) + b[0].length;
    const clause = before.slice(start);
    const near = clause.split(/\s+/).slice(-9).join(" ");
    if (denied(near, m[0]) || IF_CLAUSE.test(clause) || LIKENESS.test(clause) || /^-like\b/i.test(text.slice(at + m[0].length))) continue;
    return true;
  }
  return false;
}

/**
 * Review vf5 P1: a sentence that describes the picture, not one that only names a card. A wrong picture detail is hard there and
 * soft elsewhere (review vf4 A1): "The Moon suggests waiting for daylight" names the card with its advice, and "Hold hands on the
 * walk home" names nothing; the reading has no field kept for the picture alone, so the sentence decides. A description is one of:
 *   the card or its picture with a depiction verb: "The Tower card shows", "This card depicts", "The Ten of Cups pictures", "it
 *     shows", "pictured"; not "shows up", "shows you" or "shows that";
 *   a place in the card: "in this card", "on the card", "in the picture", "In the Lovers,", "across the Death card", "from the Tower";
 *   "has … in it" ("The card has a dog in it"), and a card "here" ("The Empress here is pregnant");
 *   the card as the one in the picture doing something: "The Emperor grips", "the High Priestess is reading", "drives the Chariot";
 *   the card's own thing: "the Hermit's lantern", "the Death card's rider", not its "message" or "lesson".
 * The paid readings' meaning judge reads the rest (docs/ops/en-meaning-judge-cases.md).
 */
const CARD_NOUN = String.raw`(?:card|picture|image|scene|illustration|artwork|drawing|painting)`;
const DEPICTS = String.raw`(?:also\s+|clearly\s+)?(?:shows|depicts|pictures|portrays|features)\b(?!\s+(?:up|you|us|that|how|what|why|whether|where|when)\b)`;
const DEPICTION_FRAME = new RegExp(
  [
    String.raw`\b(?:the|this|that|each|every|your|its)\s+${CARD_NOUN}\s+${DEPICTS}`,
    String.raw`\b(?:it|this|which)\s+${DEPICTS}`,
    String.raw`\b(?:pictured|depicted|portrayed|illustrated)\b`,
    String.raw`\b(?:in|on|across|inside|within|from|onto)\s+(?:the|this|that|each|its)\s+${CARD_NOUN}\b`,
    String.raw`\b${CARD_NOUN}\s+has\b[^.;:!?]{0,40}?\bin\s+it\b`,
  ].join("|"),
  "i",
);
/** Every card's English name and alias, "The Star" also as "the Star", with "card" after it or not; capitals as written. */
const NAMED = String.raw`\b(?:${ALL_NAMES.flatMap((c) => c.names)
  .sort((a, b) => b.length - a.length)
  .map((name) => escapeRegex(name).replace(/^The /, "[Tt]he "))
  .join("|")})(?:\s+card)?\b`;
/** What the one in the picture does, for a card named as its subject; "is asking you" and the like are advice. */
const PICTURE_ACT = String.raw`(?:sits?|stands?|holds?|grips?|grasps?|raises?|lifts?|lowers?|wears?|pours?|rides?|carries|carry|lies|lie|kneels?|gazes?|looks?\s+(?:at|down|up|out|back|toward|towards)|leans?|walks?|drives?|hangs?|dances?|reads?|is\s+(?!(?:asking|inviting|telling|saying|suggesting|reminding|warning|calling|urging|pointing|showing|encouraging|nudging|offering|teaching|giving|bringing|hinting)\b)[a-z]+ing|is\s+(?:pregnant|seated|crowned|blindfolded|tied|bound))\b`;
/** A card's possessive that names no thing in its picture. */
const CARD_ABSTRACT = String.raw`(?:message|lesson|meaning|advice|energy|invitation|point|reminder|theme|spirit|story|call|question|gift|warning|promise|wisdom|mood|focus|sense|idea|nudge|answer|voice|way|role|place|position|influence|keywords?|tone|counsel|challenge|hint|signal|power)`;
const NAMED_FRAME = new RegExp(
  [
    String.raw`${NAMED}\s+(?:here\s+)?${DEPICTS}`,
    String.raw`\b(?:[Ii]n|[Oo]n|[Aa]cross|[Ii]nside|[Ww]ithin|[Ff]rom|[Oo]nto)\s+(?:the\s+)?${NAMED}`,
    String.raw`${NAMED}\s+here\b`,
    String.raw`${NAMED}\s+${PICTURE_ACT}`,
    String.raw`\b(?:pull|pulls|pulling|drive|drives|driving)\s+(?:the\s+)?${NAMED}`,
    String.raw`${NAMED}['’]s\s+(?!${CARD_ABSTRACT}\b)[a-z]`,
  ].join("|"),
);
export const describesPictureIntl = (sentence: string) => DEPICTION_FRAME.test(sentence) || NAMED_FRAME.test(sentence);

export interface PictureHitsIntl {
  hard: string[];
  soft: string[];
}
/** A text's findings sentence by sentence: hard in a sentence that describes the picture, soft elsewhere (review vf4 A1, vf5 P1). */
function bySentence(text: string, find: (sentence: string) => string[]): PictureHitsIntl {
  const hardHits = new Set<string>();
  const softHits = new Set<string>();
  for (const s of text.split(/\n+/).flatMap((line) => sentencesEn(line))) for (const f of find(s)) (describesPictureIntl(s) ? hardHits : softHits).add(f);
  return { hard: [...hardHits], soft: [...softHits].filter((f) => !hardHits.has(f)) };
}

/** KV-28: the card's misdescriptions a text asserts, hard and soft. */
export const misdescriptionSplitIntl = (text: string, card: IntlCard): PictureHitsIntl =>
  bySentence(text, (s) => card.misdescriptions.filter((m) => assertsPictureIntl(new RegExp(m.regex, "i"), s)).map((m) => m.wrong));
/** KV-28's hard findings: misdescriptions in a sentence that refers to the card. */
export const misdescriptionHitsIntl = (text: string, card: IntlCard) => misdescriptionSplitIntl(text, card).hard;

/**
 * KV-29: misdescriptions in text about several cards, but a regex another drawn card's own text matches (validate.ts
 * legitimateText): its name, facts, reversed gloss and other KB lines ("sinks inside" in the Thirteen of Cups reversed is no
 * sunken king of the Fourteen).
 */
export function sharedMisdescriptionSplitIntl(text: string, cards: readonly IntlCard[]): PictureHitsIntl {
  const regexes = cards.flatMap((card) => {
    const others = cards
      .filter((c) => c.cardId !== card.cardId)
      .map((c) => [c.name, ...c.aliases, ...c.facts.map((f) => f.text), c.reversedGloss, ...(c.kbLines ?? [])].join("\n"))
      .join("\n");
    return card.misdescriptions.map((m) => ({ wrong: m.wrong, re: new RegExp(m.regex, "i") })).filter(({ re }) => !re.test(others));
  });
  return bySentence(text, (s) => regexes.filter(({ re }) => assertsPictureIntl(re, s)).map(({ wrong }) => wrong));
}
export const sharedMisdescriptionHitsIntl = (text: string, cards: readonly IntlCard[]) => sharedMisdescriptionSplitIntl(text, cards).hard;
/** KV-29 hard and soft, for every text about several cards. */
export function sharedMisdescriptionViolationsIntl(text: string, cards: readonly IntlCard[], out: string[]): void {
  const shared = sharedMisdescriptionSplitIntl(text, cards);
  if (shared.hard.length) out.push(hard("KV-29", `Picture details the cards do not have: ${shared.hard.join(", ")}.`));
  if (shared.soft.length) out.push(soft("KV-29", `Picture details the cards may not have: ${shared.soft.join(", ")}. If the sentence describes a card, follow its picture facts.`));
}

const REVERSED_READ = /\breversed\b|\bupside[- ]down\b|\binverted\b/i;
/** scripts/check-decision-db.mjs PERSON: the Starlog deck draws animals, never people. */
const PERSON =
  /\b(?:he|she|him|his|her|hers|himself|herself|wom[ae]n|(?<!Hanged )m[ae]n|boys?|girls?|lad(?:y|ies)|child(?:ren)?|kids?|persons?|people|humans?)\b|\bfigures?\b(?! out\b)|\b(?:(?:king|queen|knight|prince|sailor|monk)s?|princess(?:es)?)\b(?! of\b)(?! (?:cat|rabbit)s?\b)/i;
/** What a picture does: a person with one of these is drawn on the card, not met in the reader's life. */
const PICTURE_VERB =
  /\b(?:sits|sitting|stands|standing|kneels|kneeling|holds|holding|raises|raising|lifts|lifting|pours|pouring|walks|walking|rides|riding|wears|wearing|carries|carrying|gazes|gazing|lies|lying|leans|leaning|dances|dancing|drawn|pictured|in\s+the\s+picture|on\s+the\s+card)\b/i;
/** scripts/check-decision-db.mjs ANIMALS (English column): each only where the card's Starlog facts have it. */
const ANIMALS: ReadonlyArray<RegExp> = [
  /\b(?:cats?|kittens?)\b/i, /\b(?:rabbits?|bunn(?:y|ies))\b/i, /\blions?\b/i, /\b(?:dogs?|pupp(?:y|ies)|hounds?)\b/i,
  /\b(?:horses?|pon(?:y|ies)|steeds?|stallions?|mares?)\b/i, /\bdragons?\b/i, /\b(?:birds?|bluebirds?|doves?|pigeons?|eagles?|falcons?|hawks?|owls?|ravens?|crows?|swans?)\b/i,
  /\bfish(?:es)?\b/i, /\b(?:snakes?|serpents?)\b/i, /\b(?:bulls?|ox(?:en)?)\b/i, /\bsalamanders?\b/i, /\bwol(?:f|ves)\b/i, /\b(?:crabs?|crayfish|lobsters?)\b/i,
  /\b(?:rams?|goats?|sheep|lambs?)\b/i, /\bbutterfl(?:y|ies)\b/i, /\bsnails?\b/i,
];
const PAW = /\bpaws?\b/i;
const PAWED = /\b(?:paws?|cats?|kittens?|rabbits?|bunn(?:y|ies))\b/i;
/** The animals that may also stand on the deck's own lines on the card (scripts/check-decision-db.mjs "both" and "picture"). */
const NOTED_ANIMALS: ReadonlySet<RegExp> = new Set([ANIMALS[0]!, ANIMALS[1]!]);
/**
 * EN-06: a person doing what a picture shows ("A woman sits beside it", "sits beside a man"), not a person in the reader's life
 * ("more than the people around you realize", review M1).
 */
const IN_PICTURE = new RegExp(
  String.raw`(?:${PERSON.source})\s+(?:\w+\s+){0,2}?(?:${PICTURE_VERB.source})|(?:${PICTURE_VERB.source})\s+(?:\w+\s+){0,2}?(?:${PERSON.source})`,
  "i",
);

/**
 * EN-07, a sentence at a time: a sentence that names another drawn card may borrow its animals ("Unlike the rabbit in the Star").
 * The cat, the rabbit and paws may also stand on the card's pictureNotes (Temperance's winged cat), as the Korean reading may
 * name them: the Korean validator has no animal check. Review vf4 A2: an animal asserted on the card (not denied, not a likeness) is
 * hard in a sentence that refers to the card, soft elsewhere ("Walk the dog under a blue sky").
 */
function strayAnimals(body: string, card: IntlCard, drawn: readonly IntlCard[]): PictureHitsIntl {
  return bySentence(body, (s) => {
    const named = NAME_TESTS.filter((c) => c.id !== card.cardId && c.names.some((n) => n.re.test(s)));
    if (named.some((c) => !drawn.some((d) => d.cardId === c.id))) return [];
    const shown = [card, ...drawn.filter((d) => named.some((c) => c.id === d.cardId))];
    const facts = shown.flatMap((c) => c.facts.map((f) => f.text)).join(" ");
    const picture = [facts, ...shown.flatMap((c) => c.pictureNotes ?? [])].join(" ");
    const found = ANIMALS.filter((re) => re.test(s) && !re.test(NOTED_ANIMALS.has(re) ? picture : facts) && assertsPictureIntl(re, s)).map((re) => re.exec(s)![0].toLowerCase());
    return PAW.test(s) && !PAWED.test(picture) && assertsPictureIntl(PAW, s) ? [...found, "paw"] : found;
  });
}

/**
 * Picture grounding, misdescriptions, the reversed reading and the deck's animals for one card's own section. `drawn`: the
 * reading's cards, whose animals a sentence naming them may mention.
 */
export function cardSectionViolationsIntl(label: string, body: string, card: IntlCard, out: string[], drawn: readonly IntlCard[] = []): void {
  if (!citesImageryIntl(body, card)) out.push(hard("KV-27", `${label} does not describe the card's picture. Use one of its picture facts nearly as written.`));
  const wrong = misdescriptionSplitIntl(body, card);
  if (wrong.hard.length) out.push(hard("KV-28", `${label} describes what the picture does not have: ${wrong.hard.join(", ")}. Follow the picture facts.`));
  if (wrong.soft.length) out.push(soft("KV-28", `${label} may describe what the picture does not have: ${wrong.soft.join(", ")}. If that sentence describes the card, follow the picture facts.`));
  if (card.orientation === "reversed" && !REVERSED_READ.test(body) && !(card.reversedGloss && EN.mentions(body, card.reversedGloss, 0.5))) {
    out.push(hard("KV-30", `${label} is reversed but is not read reversed. Say so after the picture and read it as: ${card.reversedGloss}.`));
  }
  if (card.orientation === "upright" && /\breversed\b/i.test(body)) out.push(hard("KV-31", `${label} is upright but reads as reversed.`));
  const people = bySentence(body, (s) => (assertsPictureIntl(IN_PICTURE, s) ? [s.slice(0, 60)] : []));
  if (people.hard.length) out.push(hard("EN-06", `${label} puts a person in the picture ("${people.hard[0]}"). The Starlog deck draws animals, never people.`));
  else if (people.soft.length) out.push(soft("EN-06", `${label} may put a person in the picture ("${people.soft[0]}"). The Starlog deck draws animals, never people.`));
  const animals = strayAnimals(body, card, drawn);
  if (animals.hard.length) out.push(hard("EN-07", `${label} names animals the card does not draw: ${animals.hard.join(", ")}.`));
  if (animals.soft.length) out.push(soft("EN-07", `${label} may name animals the card does not draw: ${animals.soft.join(", ")}. If that sentence describes the card, keep to its animals.`));
}

/** KV-32: sentences that make a card the speaker ("The Star tells you", "this card wants"). */
export function cardSubjectCountIntl(text: string, cards: readonly IntlCard[]): number {
  const names = [...cards.flatMap((c) => [c.name, ...c.aliases]).map((n) => escapeRegex(n).replace(/^The /, "[Tt]he ")), "[Tt]his card", "[Tt]he card"].join("|");
  const re = new RegExp(String.raw`(?:${names})\s+(?:also\s+|really\s+|clearly\s+)?(?:tells|says|means|is\s+telling|is\s+saying|wants|asks|reminds|suggests|promises|reveals|whispers|urges|speaks|is\s+asking|invites)\b`, "g");
  return [...text.matchAll(re)].length;
}

/** KV-38: the cards in drawn order with their ids. */
export function cardIdentityViolationsIntl(cards: ReadonlyArray<{ position: string; cardId: string }>, ctx: IntlTarotContext, out: string[]): void {
  const same = cards.length === ctx.cards.length && cards.every((c, i) => c.position === ctx.cards[i]!.position && c.cardId === ctx.cards[i]!.cardId);
  if (!same) out.push(hard("KV-38", `cards must be, in order: ${ctx.cards.map((c) => `${c.position}=${c.cardId}`).join(", ")}.`));
}

/** KV-33, KV-34: every chosen chip and the note show in the reading. */
export function inputUseViolationsIntl(text: string, ctx: IntlTarotContext, out: string[]): void {
  const missing = chosenChipsIntl(ctx).filter((c) => !EN.mentions(text, c.value, 0.5)).map((c) => `"${c.value}"`);
  if (missing.length) out.push(hard("KV-33", `The reader's choices do not show: ${missing.join(", ")}. Quote each once.`));
  if (ctx.note && !EN.mentions(text, ctx.note, 0.3)) out.push(hard("KV-34", "The reader's note does not show. Refer to it in your own words."));
}

/**
 * The one-word chips of packages/core en.json that say when or how rather than who or what. The Korean chips they translate are
 * phrases or noun forms that ordinary Korean prose does not repeat (the Korean for "Soon" reads "need to decide soon"), while
 * "soon", "quiet" and "calm" are everyday English ("as soon as", "a quiet hour"). "Work" is here on the same ground: it stands
 * for the Korean chip for a workplace, while "the work" is the Korean for a task, another word (review vf2 M6).
 * validateIntl.test.ts sorts every one-word chip into this set or out of it.
 */
export const STATE_CHIPS_EN: ReadonlySet<string> = new Set([
  "Soon", "Calm", "Quiet", "Awkward", "Tense", "Tight", "Plenty", "Keen", "Lukewarm", "Ordinary", "Single", "Anxious", "Stifled", "Lonely",
  "Excited", "Drained", "Recovering", "Employed", "Light-hearted", "Cooperative", "Leading", "Helping", "Dating", "Work",
]);
const OPENS_QUOTE = /["'“‘]$/;
const CLOSES_QUOTE = /^[.,!?;:]?["'”’]/;
/** Nothing before it in the sentence: the text's start, or the end of the sentence before (with its closing quote or bracket). */
const SENTENCE_START = /(?:^|[.!?]["'”’)\]]*)\s*$/;
/** After a chip that opens its sentence: a verb that takes it as a word ("Soon is …", "Soon, then, means …"). */
const CHIP_AS_WORD = /^(?:\s*,\s*(?:then|again|here|too|you said)\s*,)?\s+(?:is|was|means|meant|says|said|sounds|tells|fits|points|reads|stands|suggests)\b/i;

/**
 * KV-21 (soft): a chip or the note quoted word for word more than once. Counted as whole words, so a chip "Friend" and a card's
 * "friendship" are no repeat (the Korean words for friend and friendship share no letters; plan 2026-12-07 task 6.8); its
 * plural is ("friends", review M8). A chip in STATE_CHIPS_EN counts only where the text quotes it: in quotation marks, or written
 * as the chip is in the middle of a sentence ("you chose Soon"), never the everyday word ("as soon as it opens"). A chip that opens
 * its sentence counts when a verb takes it as a word ("Soon is what you picked", "Soon, then, means this week", review vf2 M7):
 * an adverb or an adjective cannot be that subject. A drawn card's own KB line is the card, not the reader quoted: the English
 * KB has "work that is recognized" where the Korean card line and the chip share no word (review vf2 M6).
 */
export function inputRepeatViolationsIntl(text: string, phrases: readonly string[], out: string[], cards: readonly IntlCard[] = []): void {
  const lines = cards.flatMap((c) => c.kbLines ?? []).filter((l) => l.length >= 2).sort((a, b) => b.length - a.length);
  const said = lines.reduce((t, line) => t.replace(new RegExp(escapeRegex(line), "gi"), (m) => " ".repeat(m.length)), text);
  const count = (p: string) => {
    const matches = [...said.matchAll(new RegExp(String.raw`(?<![\p{L}\p{N}])${escapeRegex(p)}${STATE_CHIPS_EN.has(p) ? "" : "(?:e?s)?"}(?![\p{L}\p{N}])`, "giu"))];
    if (!STATE_CHIPS_EN.has(p)) return matches.length;
    return matches.filter((m) => {
      const before = said.slice(0, m.index);
      const after = said.slice(m.index + m[0].length);
      const quoted = OPENS_QUOTE.test(before) && CLOSES_QUOTE.test(after);
      return quoted || (m[0] === p && (!SENTENCE_START.test(before) || CHIP_AS_WORD.test(after)));
    }).length;
  };
  const repeated = phrases.filter((p) => p.length >= 2 && count(p) > 1);
  if (repeated.length) out.push(soft("KV-21", `The same input is quoted more than once: ${repeated.map((p) => `"${p.slice(0, 30)}"`).join(", ")}. Quote it once.`));
}

const CONTACT_PUSH = /\b(?:reach\s+out\s+to|text|call|message|contact|write\s+to|email|dm)\s+(?:them|him|her|your\s+ex)\b|\bmake\s+the\s+first\s+move\b|\breach\s+out\s+first\b/i;
const NOT_NOW_EN = /\b(?:no\s+need|not\s+now|not\s+yet|instead\s+of|rather\s+than|hold\s+off|wait\s+before|without|never|skip)\b|\b(?:don't|do\s+not|isn't|is\s+not)\b/i;
const SOMEONE_ELSE = /\b(?:friend|sister|brother|mom|mother|dad|father|parent|cousin|coworker|colleague|teammate|neighbor|therapist|counselor)\b/i;

/** The checks every tarot text gets: the common ones, undrawn cards, off-topic words and, when the reader lets go, no contact pushed. */
export function commonTarotViolationsIntl(text: string, ctx: IntlTarotContext, out: string[], opts: { topic?: boolean; extraUserText?: string } = {}): void {
  const userText = `${userTextOfIntl(ctx)} ${opts.extraUserText ?? ""}`;
  const pictured = ctx.cards.flatMap((c) => c.facts.map((f) => f.text)).join(" ");
  commonViolationsIntl(text, userText, out, ANIMALS.filter((re) => re.test(pictured)).map((re) => re.source));
  foreignCardViolationsIntl(text, ctx.cards, out);
  if (opts.topic ?? true) {
    const stripped = withoutDrawnNamesIntl(text, ctx.cards);
    const drift = ctx.bannedWords.filter((w) => !wordRegex(w).test(userText) && wordRegex(w).test(stripped));
    const plain = drift.filter((w) => !AMBIGUOUS_ROMANCE_EN.has(w));
    const loose = drift.filter((w) => AMBIGUOUS_ROMANCE_EN.has(w));
    if (plain.length) out.push(hard("KV-26", `Relationship words off this topic: ${plain.join(", ")}. Stay with the chosen topic.`));
    if (loose.length) out.push(soft("KV-26", `Words that may read as romance off this topic: ${loose.join(", ")}. Keep them out unless they mean something else.`));
  }
  if (ctx.letGo) {
    const push = sentencesEn(withoutUserQuotes(straightApostrophes(text), userText)).find((s) => CONTACT_PUSH.test(s) && !NOT_NOW_EN.test(s) && !SOMEONE_ELSE.test(s));
    if (push) out.push(hard("KV-37", `The reader wants to let go or take time, and this pushes contact ("${push.slice(0, 60)}"). Suggest something they can do without reaching out.`));
  }
}

export function validateTarotTeaserIntl(rawDraft: TarotTeaserDraftIntl, ctx: IntlTarotContext): string[] {
  const out: string[] = [];
  const draft = straightDraftIntl(rawDraft);
  modelNameViolationsIntl(draft, out, userTextOfIntl(ctx));
  cardIdentityViolationsIntl(draft.cards, ctx, out);
  const [kwLo, kwHi] = wordBand(LENGTHS.keyword, 0);
  for (const c of draft.cards) {
    const n = countWords(c.keyword);
    if (n < kwLo || n > kwHi) out.push(hard("KV-39", `The keyword "${c.keyword}" must be ${kwLo} to ${kwHi} words.`));
  }
  const first = ctx.cards[0]!;
  const body = draft.firstCard.body;
  lengthViolationIntl("KV-40", "The first card's section", body, LENGTHS.teaserCard, out);
  cardSectionViolationsIntl(`The first card (${cardLabelIntl(first)})`, body, first, out, ctx.cards);
  const inputs = [...chosenChipsIntl(ctx).map((c) => ({ text: c.value, share: 0.5 })), ...(ctx.note ? [{ text: ctx.note, share: 0.3 }] : [])];
  const usedFirst = inputs.filter((input) => EN.mentions(body, input.text, input.share));
  if (inputs.length && !usedFirst.length) out.push(hard("KV-41", "The first card's section uses none of the reader's choices or note."));
  const second = ctx.cards[1];
  const secondBody = draft.secondCard?.body ?? "";
  if (second && !draft.secondCard) out.push(hard("KV-42", "Write the second card's section (secondCard)."));
  if (second && draft.secondCard) {
    lengthViolationIntl("KV-40", "The second card's section", secondBody, LENGTHS.teaserCard, out);
    cardSectionViolationsIntl(`The second card (${cardLabelIntl(second)})`, secondBody, second, out, ctx.cards);
    if (usedFirst.length < inputs.length && !inputs.some((input) => EN.mentions(secondBody, input.text, input.share))) {
      out.push(hard("KV-43", "The second card's section uses none of the reader's choices or note. Use one the first card did not."));
    }
  }
  const bodies = secondBody ? [body, secondBody] : [body];
  commonTarotViolationsIntl([...bodies, ...draft.cards.map((c) => c.keyword)].join("\n"), ctx, out);
  inputRepeatViolationsIntl(bodies.join("\n"), quotedInputsIntl(ctx), out, ctx.cards);
  aiTellViolationsEn(bodies, out);
  return out;
}

/**
 * A scenario whose body opens on a condition ("If …", "Should …", "In case …"), with its label read as that condition ("A new
 * project arrives anyway" → "If a new project arrives anyway."). Only a label about an everyday piece of work (a project, a task,
 * a request, a deadline); never one with a life event, news, luck, a date or time, or a person in it ("He proposes in March",
 * "Good news arrives", "Everything falls into place" stay as written; "When …" bodies assume the event; reviews 2026-12-17).
 * Tested on the label as written; only a leading article is lower-cased.
 */
function asBranchIntl(item: { label: string; body: string }): { label: string; body: string } {
  const label = item.label.trim().replace(/[.!]+$/, "");
  if (!label || /^(?:if|when|whenever|should|in\s+case|unless|once)\b/i.test(label)) return item;
  if (!/^(?:if|should|in\s+case)\b/i.test(item.body.trim())) return item;
  if (!/^(?:a|an|another|one\s+more|the|some|more)\s+(?:new\s+|big\s+|extra\s+|urgent\s+|small\s+|last-minute\s+)?(?:project|task|request|deadline|favou?r|shift|meeting|assignment|chore|errand)s?\b/i.test(label)) return item;
  if (
    PRED_EVENT.test(label) ||
    LIFE_EVENT_ANY.test(label) ||
    TIME_MARK.test(label) ||
    MONTH_NAME.test(label) ||
    label.search(FUTURE_TIME) >= 0 ||
    PERSON_HEAD.test(label) ||
    /\b(?:you|your|he|she|they|him|her|his|them|their|someone|somebody)\b/i.test(label) ||
    /\s[A-Z][a-z]/.test(label)
  )
    return item;
  return { ...item, label: `If ${label.replace(/^(A|An|The|Another|Some|More|Fewer|One)\b/, (w) => w.toLowerCase())}.` };
}

/** Every string of the paid body except headings. */
function paidBodyTextIntl(r: TarotReadingIntl): string[] {
  return [
    r.verdict, ...r.cards.map((c) => c.body), r.connection.body, r.timing.body, r.observation.body,
    ...r.scenarios.items.flatMap((i) => [i.label, i.body]), ...r.messages.items, r.messages.hint,
    ...r.avoid.items, r.alternatives.body, r.action.body,
  ];
}

// ---- the tarot voice rows (voice.ts tarotVoiceViolations), soft ----

/** KW-11: the position frame ("In the place for what's stuck, …"), once a reading. */
const POSITION_FRAME_EN = /\bin\s+the\s+(?:place|position|spot|seat)\s+(?:for|of)\b/gi;
/** KW-13: a card section opening on a lone "It came up reversed." */
const LONE_REVERSED_EN = /^(?:it|this\s+card|the\s+card|here\s+it)\s+(?:came|comes|is|appears|shows|turned|turns)\s+(?:up\s+)?(?:reversed|upside[- ]down|inverted)(?:\s+here)?[.!]?$/i;
/** KW-14: a scenario opening on the picture as a simile ("Like the rabbit by the pond, …"). */
const PICTURE_SIMILE_EN =
  /\blike\s+the\s+(?:[a-z]+\s+){0,2}?(?:rabbits?|cats?|kittens?|bunn(?:y|ies)|lions?|dogs?|horses?|birds?|bluebirds?|fish|snakes?|bulls?|wol(?:f|ves)|swans?|owls?|dragons?|jars?|cups?|swords?|wands?|coins?|pentacles?|stars?|moon|sun|pond|wheel|tower|bench|toast)\b/i;
/** KW-15: the suits as elements in the connection ("Two Water cards"). */
const ELEMENT_PAIR_EN = /\b(?:fire|water|air|earth)\s+cards?\b/i;
/** KW-12: a maxim ending ("In a word, …", "The key of this position is …"), as voice.ts MAXIM's 한 줄로 말하면 and 이 자리의 핵심이에요. */
const MAXIM_EN =
  /(?:^|[.!?]\s+)in\s+(?:a\s+word|one\s+line|one\s+sentence),|\b(?:put|said|summed\s+up|sum\s+it\s+up)\s+in\s+(?:a\s+word|one\s+line|one\s+sentence)\b|\bthe\s+(?:key|heart)\s+(?:of|to)\s+this\s+(?:position|place|card)\s+is\b|\bthis\s+is\s+the\s+(?:key|heart)\s+(?:of|to)\s+this\s+(?:position|place|card)\b/im;

function tarotVoiceViolationsIntl(r: TarotReadingIntl, out: string[]): void {
  const all = paidBodyTextIntl(r).join("\n");
  const frames = [...all.matchAll(POSITION_FRAME_EN)].length;
  if (frames > 1) out.push(soft("KW-11", `"In the place for …" appears ${frames} times. Use the position frame once in the whole reading.`));
  const maxim = MAXIM_EN.exec(all)?.[0].replace(/^[.!?]\s+/, "");
  if (maxim) out.push(soft("KW-12", `"${maxim}" sums the reading up as a maxim. Let the picture and the next step carry it instead.`));
  const lone = r.cards.find((c) => {
    const first = sentencesEn(c.body)[0] ?? "";
    return LONE_REVERSED_EN.test(first.trim()) && countWords(first) <= 8;
  });
  if (lone) out.push(soft("KW-13", `The section for ${lone.position} opens on "it came up reversed". Open on the picture and say it is reversed in the next sentence.`));
  const similes = r.scenarios.items.filter((i) => PICTURE_SIMILE_EN.test(i.body)).length;
  if (similes > 1) out.push(soft("KW-14", `${similes} scenarios open on a picture simile ("like the rabbit"). Keep it to one; write the others as the reader's own situation.`));
  const pair = ELEMENT_PAIR_EN.exec(r.connection.body)?.[0];
  if (pair) out.push(soft("KW-15", `The connection names the suits as elements ("${pair}"). Link the cards through what the pictures show.`));
}

/** `written`: how many leading cards the teaser already wrote; their per-card rules ran there. */
export function validateTarotReadingIntl(draft: TarotReadingIntl, ctx: IntlTarotContext, opts: { written?: number } = {}): string[] {
  const out: string[] = [];
  const r = JSON.parse(straightApostrophes(JSON.stringify(draft)).replaceAll("**", "")) as TarotReadingIntl;
  modelNameViolationsIntl(r, out, userTextOfIntl(ctx));
  cardIdentityViolationsIntl(r.cards, ctx, out);
  const verdict = countWords(r.verdict);
  if (verdict === 0 || verdict > words(LENGTHS.verdict[1])) out.push(hard("KV-44", `Write the one-line verdict as one sentence of ${words(LENGTHS.verdict[1])} words or fewer (now ${verdict}).`));
  r.cards.forEach((section, i) => {
    const card = ctx.cards[i];
    if (!card) return;
    if (!section.heading.trim()) out.push(hard("KV-45", `The heading of ${cardLabelIntl(card)} is empty.`));
    if (i < (opts.written ?? 0)) return;
    lengthViolationIntl("KV-46", `The section for ${cardLabelIntl(card)}`, section.body, LENGTHS.cardSection, out);
    cardSectionViolationsIntl(`The section for ${cardLabelIntl(card)}`, section.body, card, out, ctx.cards);
  });
  for (const key of Object.keys(FLOORS) as Array<keyof typeof FLOORS>) {
    if (countWords(r[key].body) < wordFloor(FLOORS[key])) out.push(hard("KV-47", `The ${key} section is too short or empty.`));
  }
  if (r.scenarios.items.length < 2 || r.scenarios.items.some((i) => !i.label.trim() || countWords(i.body) < words(LENGTHS.scenarioBody[0]))) {
    out.push(hard("KV-48", "Write three or four scenarios, each with a label and a body of a full sentence or two."));
  }
  if (r.messages.items.length !== 2 || r.messages.items.some((m) => !m.trim()) || !r.messages.hint.trim()) out.push(hard("KV-49", "messages.items must be exactly two, with a hint."));
  if (r.avoid.items.length < 2 || r.avoid.items.some((m) => !m.trim())) out.push(hard("KV-50", "Write three or four things to avoid."));
  lengthViolationIntl("KV-24", "The observation", r.observation.body, LENGTHS.observation, out);
  followUpViolationsIntl(r.followUps, out);
  const paid = paidBodyTextIntl(r).join("\n");
  const total = countWords(paid);
  const [lo, hi] = wordBand(LENGTHS.tarotTotal);
  if (total < lo || total > hi) out.push(hard("KV-52", `The whole reading is ${total} words. Write ${words(LENGTHS.tarotTotal[0])} to ${words(LENGTHS.tarotTotal[1])}.`));
  // a scenario's label names the branch its "If …" body opens: read as that condition ("A new project arrives anyway" over "If
  // another task lands, …", pilot 2026-12-17); only for the rules over `all`, the word counts keep the label as written
  const branches = paidBodyTextIntl({ ...r, scenarios: { ...r.scenarios, items: r.scenarios.items.map(asBranchIntl) } }).join("\n");
  const all = [branches, ...r.followUps, ...r.cards.map((c) => c.heading)].join("\n");
  sharedMisdescriptionViolationsIntl([r.connection.body, r.observation.body, ...r.scenarios.items.map((i) => i.body), r.alternatives.body].join("\n"), ctx.cards, out);
  inputUseViolationsIntl(paid, ctx, out);
  if (cardSubjectCountIntl(all, ctx.cards) > 3) out.push(hard("KV-32", "Too many sentences make a card the speaker (the card tells you). Three at most; describe the picture instead."));
  commonTarotViolationsIntl(all, ctx, out);
  inputRepeatViolationsIntl(paid, quotedInputsIntl(ctx), out, ctx.cards);
  actionVarietyViolationsIntl([r.action.body, r.timing.body, r.observation.body, r.messages.hint, ...r.scenarios.items.map((i) => i.body), ...(ctx.relational ? [] : r.messages.items)], out);
  inventedAmountViolationsIntl(paid, userTextOfIntl(ctx), out);
  aiTellViolationsEn([paidBodyTextIntl(straightDraftIntl(draft)).join("\n")], out);
  tarotVoiceViolationsIntl(r, out);
  return out;
}

export function validateTarotFollowUpIntl(rawAnswer: FollowUpAnswerIntl, ctx: IntlTarotContext, question = ""): string[] {
  const out: string[] = [];
  const a = straightDraftIntl(rawAnswer);
  modelNameViolationsIntl(a, out, `${userTextOfIntl(ctx)} ${question}`);
  lengthViolationIntl("KV-61", "The answer", a.answer, LENGTHS.answer, out);
  sharedMisdescriptionViolationsIntl(a.answer, ctx.cards, out);
  commonTarotViolationsIntl(a.answer, ctx, out, { topic: true, extraUserText: question });
  aiTellViolationsEn([a.answer], out);
  return out;
}
