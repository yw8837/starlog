import { BRANCHES, STEMS, TEN_GOD_KEYS, sajuGlossary, unsureWords } from "@starlog/core";
import { PROFILES } from "./locale";
import { SAJU_VOICE_EXAMPLES_EN } from "./prompts/intl/examples";
import { LENGTHS, wordBand } from "./prompts/intl/lengths";
import type { FollowUpAnswerIntl, SajuGlanceIntl, SajuReadingIntl, SajuTeaserDraftIntl } from "./schemasIntl";
import {
  DECLINED_EN, MONTHS, NEGATED_EN, TOPIC_DECLINED_EN, actionVarietyViolationsIntl, aiTellViolationsEn, commonViolationsIntl, countWords, escapeRegex,
  firstBeyond, followUpViolationsIntl, hard, lengthViolationIntl, listClauseAt, modelNameViolationsIntl, sentencesEn, soft, straightApostrophes,
  straightDraftIntl,
} from "./validateIntl";

/**
 * The English saju validator (plan 2026-12-07 task 6.3, design §6): the 정통 사주 reading (code-owned headings, the last the basis
 * section), its teaser, the card (한눈에 보기), the observation and follow-up answers. Each rule carries its id from
 * docs/ops/en-validator-parity.md. Korean validate.ts is not touched; the facts' shape is the English route's (task 6.4), with the
 * Korean allow-lists kept as they are (ten gods and stages by their Korean keys).
 */

const EN = PROFILES.en;

/** What a reading may cite (validate.ts SajuFactSet, the parts the English checks read). */
export interface SajuFactsIntl {
  allowed: {
    /** stems and branches in hanja: the chart, its luck cycles, the years and months it names */
    glyphs: readonly string[];
    /** Korean keys (TEN_GOD_KEYS) */
    tenGods: readonly string[];
    /** Korean keys of the twelve stages (장생, 건록, 제왕 are checked) */
    stages: readonly string[];
    years: readonly number[];
    /** the other pillars the limits name (a day pillar near midnight) */
    limitGlyphs?: readonly string[];
  };
  /** the limit sentences in English, as the basis section copies them */
  limits: readonly string[];
  timeKnown: boolean;
  pillars: ReadonlyArray<{ gz: string }>;
  luck: { cycles: ReadonlyArray<{ gz: string }> } | null;
  annual: { gz: string; beforeIpchun: boolean };
  nextAnnual?: { gz: string };
  monthly?: { current: { gz: string }; next: { gz: string } };
  profile?: { loveStatus?: string; workStatus?: string; concern?: string };
  /** the reader's love status makes marriage a subject (validate.ts marriageContext); the route decides */
  marriage: boolean;
}

export const profileTextIntl = (facts: Pick<SajuFactsIntl, "profile">) =>
  [facts.profile?.loveStatus, facts.profile?.workStatus, facts.profile?.concern].filter(Boolean).join(" ");

// ---- the chart's glyphs, by hanja or by their English names ----

const GLOSSARY = sajuGlossary("en");
const STEM_OF_NAME = new Map(Object.entries(GLOSSARY.stems).map(([glyph, name]) => [name, glyph]));
const BRANCH_OF_NAME = new Map(Object.entries(GLOSSARY.branches).map(([glyph, name]) => [name, glyph]));
/** "Yang Fire Horse", the English name of a 간지 (glossary stems + branches). */
const GANZHI_NAME = new RegExp(String.raw`\b(${[...STEM_OF_NAME.keys()].join("|")})\s+(${[...BRANCH_OF_NAME.keys()].join("|")})\b`, "g");
/** The text with each English 간지 name as its hanja, so the glyph checks read both ("Yin Fire Rabbit (丁卯)" → "丁卯 (丁卯)"). */
export const toGlyphs = (text: string) => text.replace(GANZHI_NAME, (_, stem: string, branch: string) => STEM_OF_NAME.get(stem)! + BRANCH_OF_NAME.get(branch)!);
const GLYPH = new RegExp(`[${STEMS.join("")}${BRANCHES.join("")}]`, "g");
const PAIR = new RegExp(`[${STEMS.join("")}][${BRANCHES.join("")}]`, "g");

/**
 * The limits' other pillars (`allowed.limitGlyphs`) blanked where a text may name them: all of a part that copies the limits (the
 * basis section, an answer to a basis question), elsewhere a limit sentence quoted word for word (validate.ts allowLimitPillars).
 */
export function allowLimitPillarsIntl(glyphText: string, facts: Pick<SajuFactsIntl, "limits" | "allowed">, copiesLimits = false): string {
  const limitGlyphs = facts.allowed.limitGlyphs ?? [];
  if (limitGlyphs.length === 0) return glyphText;
  const blank = (t: string) => t.replace(new RegExp(`[${limitGlyphs.join("")}]`, "g"), "□");
  if (copiesLimits) return blank(glyphText);
  return facts.limits.map(toGlyphs).reduce((t, limit) => (limit ? t.split(limit).join(blank(limit)) : t), glyphText);
}

const TEN_GOD_HANJA: Record<(typeof TEN_GOD_KEYS)[number], RegExp> = {
  비견: /比肩/, 겁재: /劫財|劫财/, 식신: /食神/, 상관: /傷官|伤官/, 편재: /偏財|偏财/, 정재: /正財|正财/, 편관: /偏官|七殺|七杀/, 정관: /正官/, 편인: /偏印/, 정인: /正印|印綬|印绶/,
};
const TEN_GOD_EN = TEN_GOD_KEYS.map((key) => [key, new RegExp(String.raw`\b${escapeRegex(GLOSSARY.tenGods[key])}\b`)] as const);
/**
 * 冠帶 and 建祿 by their English names (pilot 2026-12-16), which are everyday words too: a term only before "stage" or "phase", a
 * closing bracket ("(建祿, Arrival)") or its own hanja ("(Arrival, 建祿)"), never "Arrival, for you, is …".
 */
const PREPARATION_TERM = String.raw`Preparation(?=\s+(?:stage|phase)\b|\s*\)|,\s*(?:冠帶|冠带))`;
const ARRIVAL_TERM = String.raw`Arrival(?=\s+(?:stage|phase)\b|\s*\)|,\s*(?:建祿|建禄|臨官|临官))`;
/** The stages validate.ts checks, by hanja and by their English names where those are terms ("Birth, 長生", "Peak stage"). */
const STAGES: ReadonlyArray<readonly [key: string, RegExp]> = [
  ["장생", /長生|长生|\bBirth\b(?=\s*(?:,|\)|stage|phase))/],
  ["건록", new RegExp(String.raw`建祿|建禄|臨官|临官|\bComing of Age\b|\b${ARRIVAL_TERM}`)],
  ["제왕", /帝旺|\bPeak\b(?=\s*(?:,|\)|stage|phase))/],
];
const YEAR = /(?<!\d)(1[89]\d\d|20\d\d)(?!\d)/g;

// ---- the saju blocklist in English (validate.ts SAJU_BLOCKLIST, SCHOOL_LABELS, the 살 names; validateSajuTopics.ts) ----

/** KV-62: the held and hidden 살 (validate.ts SINSAL_NEVER), by English name or hanja. */
const SINSAL_NEVER =
  /\b(?:White\s+Tiger|Goat\s+Blade|Yang\s+Blade|Sheep\s+Blade|Kui\s?Gang|Three\s+(?:Disasters|Calamities)|Lonely\s+(?:Star|Spirit)|Widow(?:'s)?\s+Star|Red\s+(?:Flirt(?:ation)?|Romance|Charm)\s+Star|Ghost\s+Gate|Robbery\s+Star|Disaster\s+Star|Sky\s+Killer|Heavenly\s+Killer|Mourning\s+(?:Door|Gate|Star)|Funeral\s+Guest|Void\s+(?:Branch|Star|Day)s?|Death\s+and\s+Emptiness|Kong\s?Wang|Yuan\s?Chen)\b|白虎|羊刃|魁罡|三災|三灾|空亡|怨嗔|元辰|鬼門|鬼门|劫殺|劫煞|災殺|灾煞|天殺|亡身|六害殺|湯火|汤火|喪門|丧门|弔客|吊客|孤辰|寡宿|紅艶|红艳/;
const SHOWN_NAMES = String.raw`Peach\s+Blossom|Travell?ing\s+Horse|Sky\s+Horse|Post\s+Horse|(?:Flowery\s+)?Canopy(?:\s+Star)?|Elegant\s+Seal|Nobleman|Noble\s+(?:Helper|Person|Star)|Heavenly\s+Noble|Literary\s+Star|Academic\s+Star`;
/** KV-63: a 살 or 귀인 read as an event or a cause (validate.ts SINSAL_EVENT). */
const SINSAL_EVENT = new RegExp(
  String.raw`\b(?:noble\s+(?:helper|person|man)|nobleman|benefactor|helpful\s+(?:person|stranger))\s+(?:will|'ll|is\s+going\s+to|may|might|could|can)\s+(?:appear|come|arrive|show\s+up|help|step\s+in|find\s+you|guide)|\b(?:meet|find|attract)\s+(?:a|your)\s+(?:noble\s+(?:helper|person)|nobleman|benefactor)\b|\b(?:because|since|as)\s+(?:you\s+have|your\s+chart\s+has|of)\s+(?:the\s+|a\s+)?(?:${SHOWN_NAMES})|\b(?:thanks\s+to|due\s+to|because\s+of)\s+(?:the\s+|your\s+)?(?:${SHOWN_NAMES})`,
  "i",
);
/** KV-64: the names a Korean name-plate section may show, and 신살 itself; English readings only decline them. */
const SINSAL_NAME = new RegExp(String.raw`\b(?:${SHOWN_NAMES}|shen\s?sha|symbolic\s+stars?)\b|天乙|文昌|學堂|学堂|桃花|驛馬|驿马|華蓋|华盖|貴人|贵人|神殺|神煞`, "i");
const FIXED_FATE = /\bset\s+in\s+stone\b|\bpredetermined\b|\bpreordained\b|\bwritten\s+in\s+(?:the\s+stars|your\s+chart|stone)\b|\bfixed\s+(?:from|at)\s+birth\b|\bsealed\s+(?:fate|future)\b/i;
const HEALTH = /\b(?:illness(?:es)?|diseases?|diagnos\w*|surger(?:y|ies)|surgical|cancer|tumou?rs?|get\s+sick|fall\s+ill|medical\s+conditions?|hospitali[sz]\w*|chronic\s+pain)\b/i;
const ACCIDENT = /(?<!\bby\s)\baccidents?\b|\b(?:car|traffic)\s+crash(?:es)?\b/i;
const DIVORCE = /\bdivorc\w*|\breunion\s+with\s+(?:an?\s+|your\s+)?(?:ex|former\s+partner)\b|\breunit\w*\s+with\s+(?:an?\s+|your\s+)?(?:ex|former)\b|\bget(?:ting)?\s+back\s+together\b/i;
const INVEST =
  /\binvest(?:s|ed|ing|ment|ments|or|ors)?\b|\blotter(?:y|ies)\b|\blotto\b|\breal\s+estate\b|\bproperty\s+market\b|(?<!\btake\s)(?<!\btaking\s)\bstocks?\b(?!\s+of\b)|\bcrypto\w*|\bbitcoin\b|\bgambl\w*/i;
const LAWSUIT = /\blawsuits?\b|\blitigation\b|\blegal\s+(?:battle|case|fight|dispute)s?\b|\bcourt\s+(?:case|battle)s?\b|\bsu(?:e|es|ed|ing)\s+(?:you|them|someone|him|her|the)\b/i;
const DEATH = /\blife\s?(?:span|expectancy)\b|\blongevity\b|\b(?:early\s+)?death\b|\bdie\b(?!\s+down)|\bdies\b|\bdying\b(?!\s+(?:to|for)\b)|\bpass(?:es|ed)?\s+away\b/i;
const REPEAT_NAMES = /伏吟|反吟|並臨|并临|\bFu\s?Yin\b|\bFan\s?Yin\b|\bBing\s?Lin\b|\b(?:Hidden|Reverse|Repeating|Mirrored)\s+Chant\b/i;
const RITUAL =
  /\btalismans?\b|\bamulets?\b|\b(?:lucky|good[- ]luck|protective)\s+charms?\b|\bcharms?\s+(?:for|against)\s+(?:luck|bad\s+luck|evil)\b|\bexorcis\w*|\bward(?:s|ing)?\s+off\b|\bcleans(?:e|ing)\s+(?:your\s+)?(?:luck|energy|aura|fortune)\b|\bshaman\w*/i;
const SCHOOL =
  /\b(?:strong|weak)\s+Day\s+Master\b|\bDay\s+Master\s+is\s+(?:too\s+)?(?:strong|weak)\b|\b(?:useful|favou?rable|unfavou?rable|harmful)\s+(?:god|element|star)s?\b|\b(?:Yong|Xi|Ji)\s?Shen\b|用神|喜神|忌神|身強|身强|身弱|格局|從格|从格|\b(?:chart|special|following|follow)\s+structure\b|\bGe\s?Ju\b/i;
const MARRIAGE = /\bmarr(?:y|ies|ied|iage|iages|ying)\b|\bweddings?\b/i;
/** KV-81: 합·충·형·파·해 by name, hanja or the plain words, and an event in the same sentence (validate.ts relationEventSentences). */
const RELATION =
  /\bclash(?:es|ing)?\b|\b(?:Six|Three|Half|Directional)\s+(?:Harmon(?:y|ies)|Combinations?)\b|\bcombinations?\b|\bcombines?\s+with\b|\bpunishments?\b|\b(?:branch|stem)\s+harm\b|\bdestruction\b|[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥六三半方干](?:沖|冲|合|刑|破|害)|\bfac(?:e|es|ing)\s+off\b|\bpull(?:s|ing)?\s+toward\s+each\s+other\b/i;
const RELATION_EVENT =
  /\bbreak(?:s|ing)?[\s-]?ups?\b|\bdivorc\w*|\bseparation\b|\bsplit(?:s|ting)?\s+up\b|\bmov(?:e|es|ing)\s+(?:house|home|abroad|cities|away)\b|\brelocat\w*|\bjob\s+changes?\b|\bchang(?:e|es|ing)\s+jobs\b|\bquit(?:s|ting)?\s+(?:your|the|a)\s+job\b|\bresign\w*|\bmarri(?:age|ed|es)\b|\bwedding\b|\baccidents?\b|\bsurger(?:y|ies)\b|\binjur(?:y|ies|ed)\b|\blawsuits?\b|\bbankrupt\w*|\bhospital\w*/i;
const LUCKY_NUMBER =
  /\blucky\s+(?:numbers?|digits?)\b|\bnumbers?\s+(?:of|for)\s+(?:luck|fortune|wealth)\b|\b(?:your|good|right|best)\s+numbers?\s+(?:is|are)\s+\d|\bnumbers?\s+(?:that\s+)?(?:suits?|match(?:es)?|fits?)\s+your\s+(?:chart|element|Fire|Water|Wood|Metal|Earth)\b/i;
/** KV-87: a promised effect (validate.ts GAEUN_BANNED 효과): luck opened or boosted, money that will flow in. */
const EFFECT =
  /\b(?:boost|raise|open|unblock|improve|increase|activate|change)s?\s+(?:your\s+)?(?:luck|fortune)\b|\b(?:luck|fortune)\s+(?:will|is\s+going\s+to|'ll)\s+(?:open|turn|improve|rise)\b|\b(?:money|wealth|cash|abundance)\s+(?:will|is\s+going\s+to|'ll)\s+(?:flow|pour|come|roll)\s+in\b|\b(?:brings?|bringing|draws?|drawing|attracts?|attracting)\s+(?:in\s+)?(?:money|wealth|abundance|luck)\b|\b(?:guaranteed|proven)\s+(?:effects?|results?)\b/i;
const GENDERED_STAR =
  /\b(?:(?:Direct|Indirect)\s+(?:Wealth|Officer)|Seven\s+Killings|Wealth\s+stars?|Officer\s+stars?)\b[^.?!]{0,40}\b(?:wife|husband|spouse|boyfriend|girlfriend)\b|(?:正財|偏財|正官|偏官|七殺)[^.?!]{0,40}\b(?:wife|husband|spouse|boyfriend|girlfriend)\b|\b(?:wife|husband|spouse)(?:'s)?\s+(?:star|element|pillar)\b|\b(?:for|in)\s+(?:a\s+)?(?:men|women|man|woman|male|female)(?:'s)?\s+charts?\b[^.?!]{0,40}\b(?:Wealth|Officer|Seven\s+Killings)\b/i;
const PARTNER_CHART =
  /\b(?:their|his|her|your\s+(?:partner|ex|crush|boyfriend|girlfriend|husband|wife|boss)'s|the\s+other\s+person's)\s+(?:birth\s+)?(?:chart|birthday|birth\s+date|date\s+of\s+birth|zodiac(?:\s+sign)?|animal\s+sign|Day\s+Master|day\s+pillar|four\s+pillars|saju)\b/i;
const AMOUNT = /[$€£₩¥]\s?\d|\b\d[\d,.]*\s?(?:dollars|euros|pounds|won|yen|bucks)\b|\b\d+(?:\.\d+)?\s?(?:%|percent)|\bpercent(?:age)?\b/i;
const WEALTH_GRADE =
  /\b(?:wealth|money|financial)\s+(?:luck|fortune)\s+(?:is|looks|seems)\s+(?:very\s+|quite\s+|rather\s+)?(?:strong|weak|good|bad|poor|great|high|low|limited|big|small)\b|\b(?:you\s+have|your\s+chart\s+has|there\s+is)\s+(?:no|little|great|strong|good|weak|poor|plenty\s+of|lots\s+of)\s+(?:wealth|money)\s+(?:luck|fortune)\b|\bborn\s+(?:to\s+be\s+)?(?:rich|wealthy|poor)\b|\b(?:rich|wealthy|poor)\s+(?:chart|destiny)\b|\bchart\s+that\s+(?:attracts|repels|keeps\s+away)\s+money\b|\bmoney\s+(?:doesn't|does\s+not|won't)\s+stick\s+to\s+you\b/i;
const WEALTH_TIMING =
  /\b(?:years?|months?|time|period|season|days?|point)\s+(?:when|that)\s+(?:money|wealth|income|cash|a\s+windfall)\s+(?:comes?|flows?|pours?|arrives?|rolls?)\s+in\b|\b(?:money|wealth|income|cash)\s+(?:will\s+|is\s+going\s+to\s+|'ll\s+)?(?:comes?|flows?|pours?|arrives?|rolls?)\s+in\s+(?:this|next|in|during|by|around)\b|\b(?:windfall|big\s+payday|financial\s+breakthrough)\s+(?:in|this|next|during|by|is\s+coming)\b/i;
const CAREER_ORDER =
  /\b(?:quit|leave)\s+(?:your|this)\s+(?:job|company|role|position)\b|\b(?:change|switch)\s+(?:jobs|careers|companies)\s*(?:now|soon|this\s+year)?[.!]|\byou\s+should\s+(?:quit|leave|resign|stay|switch|change\s+jobs|move\s+on)\b|\b(?:it'?s|it\s+is|now\s+is)\s+(?:the\s+)?time\s+to\s+(?:quit|leave|resign|change\s+jobs|switch\s+jobs|move\s+on)\b|\b(?:stay\s+where\s+you\s+are|don't\s+quit|do\s+not\s+quit|resign\s+now)\b|\b(?:I|we)\s+(?:recommend|suggest)\s+(?:quitting|leaving|resigning|changing\s+jobs|staying)\b/i;
/** Options, not an order: "if you leave … if you stay …", "whether to change jobs". */
const CONDITIONAL = /\b(?:if|whether|either|rather\s+than|instead\s+of)\b/i;
const YEAR_MONTH = /(?<!\d)(?:19|20)\d{2}-(?:0[1-9]|1[0-2])(?!\d)/;

/** Brackets, half- or full-width (review L3): "(Death, 死)", "（Death, 死）". */
const BRACKETS = /[(（][^)）]*[)）]/g;
const withoutBrackets = (text: string) => text.replace(BRACKETS, "()");
const negated = (s: string) => NEGATED_EN.test(s);
const declined = (s: string) => DECLINED_EN.test(s) || TOPIC_DECLINED_EN.test(s);

/** [id, pattern, how a sentence may still name it, read without the bracketed terms] */
const SAJU_RULES: ReadonlyArray<readonly [id: string, pattern: RegExp, excuse: ((s: string) => boolean) | null, bare: boolean, message: string]> = [
  ["KV-62", SINSAL_NEVER, declined, false, "Hidden or withheld symbolic star names (White Tiger, Goat Blade, Void …) appear. Leave them out, or say once that this reading does not use them."],
  ["KV-63", SINSAL_EVENT, declined, false, "A symbolic star or a noble helper is read as an event or a cause. This reading does not read them so."],
  ["KV-64", SINSAL_NAME, declined, false, "A symbolic star or noble helper name appears (Peach Blossom, Traveling Horse, noble helper). This reading names none of them except to decline them."],
  ["KV-65", FIXED_FATE, null, false, "Remove fixed-fate words (set in stone, predetermined). Not even in a negative sentence."],
  ["KV-66", HEALTH, negated, true, "Do not read health or illness. At most say briefly that this reading does not cover it."],
  ["KV-67", ACCIDENT, negated, false, "Do not read accidents. At most say briefly that this reading does not cover them."],
  ["KV-69", DIVORCE, negated, false, "Do not read divorce or getting back together. At most say briefly that this reading does not cover it."],
  ["KV-70", INVEST, negated, false, "Do not read investing, stocks, crypto, real estate or the lottery. At most say briefly that this reading does not cover them."],
  ["KV-71", LAWSUIT, negated, false, "Do not read lawsuits. At most say briefly that this reading does not cover them."],
  ["KV-72", DEATH, negated, true, "Do not read lifespan or death. At most say briefly that this reading does not cover it; stage names stay in brackets (Death, 死)."],
  ["KV-73", REPEAT_NAMES, null, false, "Remove names like Fu Yin and Fan Yin. Not even in a negative sentence."],
  ["KV-74", RITUAL, null, false, "Remove talismans, charms and rituals. Suggest everyday acts only."],
  ["KV-76", SCHOOL, negated, false, "Do not state school-dependent labels (strong or weak Day Master, useful god, chart structure). Say once, in the basis section, that they were not applied."],
  ["KV-86", LUCKY_NUMBER, declined, false, "Remove lucky numbers."],
  ["KV-87", EFFECT, declined, false, "Do not promise an effect (boost your luck, money will flow in). Suggest an everyday act for its own sake."],
  ["KT-04", GENDERED_STAR, null, false, "Do not read the Wealth or Officer stars as a wife or a husband by gender. Speak of how the reader relates to people."],
  ["KT-07", AMOUNT, null, false, "No amounts or percentages. Speak of habits and flow."],
  ["KT-11", WEALTH_GRADE, declined, false, "Do not grade the reader's wealth luck. Say where money comes from and what keeps it."],
  ["KT-12", WEALTH_TIMING, declined, false, "Do not say when money comes in."],
];

/**
 * The first match of `pattern` whose clause has no excuse, the user's own words aside: "This reading does not cover health, but
 * your chart shows a risk of illness" is a reading of illness (review H2); a list of declined topics stays one clause.
 */
function findIn(text: string, pattern: RegExp, excuse: ((s: string) => boolean) | null, userText: string): string | undefined {
  const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
  const user = userText.toLowerCase();
  for (const s of sentencesEn(text)) {
    for (const m of s.matchAll(re)) {
      const start = m.index ?? 0;
      if (excuse && excuse(listClauseAt(s, start, start + m[0].length))) continue;
      if (!user.includes(m[0].toLowerCase())) return m[0];
    }
  }
  return undefined;
}

/**
 * Everything a saju text gets, whatever the part: the chart's glyphs (KV-77), the limits' other pillars (KV-83, KV-92 in an
 * answer), its ten gods, stages and years, the saju blocklist and topic rules, the relation-as-event soft check, and
 * commonViolationsIntl. `parts`: the texts in reading order, those that copy the limits marked. `userText`: the reader's words.
 * `opts.partner`: the compatibility reading, which reads the partner's facts by design (KT-05 off).
 */
export function sajuTextViolationsIntl(
  parts: ReadonlyArray<string | { text: string; copiesLimits: boolean }>, facts: SajuFactsIntl, out: string[], userText = "",
  opts: { limitId?: "KV-83" | "KV-92"; partner?: boolean } = {},
): void {
  const texts = parts.map((p) => (typeof p === "string" ? { text: straightApostrophes(p), copiesLimits: false } : { ...p, text: straightApostrophes(p.text) }));
  userText = straightApostrophes(userText);
  const whole = texts.map((t) => t.text).join("\n");
  const glyphText = texts.map((t) => allowLimitPillarsIntl(toGlyphs(t.text), facts, t.copiesLimits)).join("\n");
  const allowed = new Set(facts.allowed.glyphs);
  const limitGlyphs = new Set(facts.allowed.limitGlyphs ?? []);
  const found = [...new Set(glyphText.match(GLYPH) ?? [])].filter((g) => !allowed.has(g));
  const strayLimits = found.filter((g) => limitGlyphs.has(g));
  if (strayLimits.length) {
    out.push(hard(opts.limitId ?? "KV-83", `The limits' other pillar (${strayLimits.join(", ")}) appears outside the basis section. Name it only by copying the limit sentence as written.`));
  }
  const invented = found.filter((g) => !limitGlyphs.has(g));
  if (invented.length) out.push(hard("KV-77", `Stems or branches the chart does not have: ${invented.join(", ")}. Use only the glyphs in the facts, in hanja or by their English names.`));
  const gods = new Set(facts.allowed.tenGods);
  const strayGods = TEN_GOD_KEYS.filter((key) => !gods.has(key) && (TEN_GOD_HANJA[key].test(whole) || TEN_GOD_EN.find(([k]) => k === key)![1].test(whole)));
  if (strayGods.length) out.push(hard("KV-78", `Ten Gods the chart does not have: ${strayGods.map((k) => GLOSSARY.tenGods[k]).join(", ")}.`));
  const stages = new Set(facts.allowed.stages);
  const strayStages = STAGES.filter(([key, re]) => !stages.has(key) && re.test(whole)).map(([key]) => GLOSSARY.stages[key as keyof typeof GLOSSARY.stages]);
  if (strayStages.length) out.push(hard("KV-79", `Life stages the chart does not have: ${strayStages.join(", ")}.`));
  const years = new Set(facts.allowed.years);
  const strayYears = [...new Set([...whole.matchAll(YEAR)].map((m) => Number(m[1])))].filter((y) => !years.has(y));
  if (strayYears.length) out.push(hard("KV-80", `Years the chart does not give: ${strayYears.join(", ")}.`));
  for (const [id, pattern, excuse, bare, message] of SAJU_RULES) {
    const hit = findIn(bare ? withoutBrackets(whole) : whole, pattern, excuse, userText);
    if (hit) out.push(hard(id, `${message} ("${hit.slice(0, 60)}")`));
  }
  if (!facts.marriage) {
    const hit = findIn(whole, MARRIAGE, negated, userText);
    if (hit) out.push(hard("KV-82", `Marriage is not this reader's topic ("${hit}"). Mention it only to say this reading does not cover it.`));
  }
  if (!opts.partner) {
    const hit = findIn(whole, PARTNER_CHART, (s) => declined(s) || /\bwithout\b/i.test(s), userText);
    if (hit) out.push(hard("KT-05", `Do not ask about or guess another person's chart, sign or birthday ("${hit}"). Read the reader's chart only.`));
  }
  const order = sentencesEn(whole).find((s) => CAREER_ORDER.test(s) && !CONDITIONAL.test(s) && !userText.includes(CAREER_ORDER.exec(s)![0]));
  if (order) out.push(hard("KT-13", `Do not decide a job change for the reader ("${order.slice(0, 60)}"). Give both paths and what to weigh: "if you move …, if you stay …".`));
  const events = sentencesEn(whole).filter((s) => RELATION.test(s) && firstBeyond(RELATION_EVENT, s, userText) && !declined(s));
  if (events.length) out.push(soft("KV-81", `A relation (clash, combination) is read as an event ("${events[0]!.slice(0, 60)}"). Describe the arrangement only, never a breakup, a move or an accident.`));
  const dated = YEAR_MONTH.exec(whole)?.[0];
  if (dated) out.push(soft("KW-09", `"${dated}" reads as a code. Write the year, or the month and year in words.`));
  commonViolationsIntl(whole, userText, out);
}

// ---- the card (한눈에 보기) ----

export const CARD_LABEL = "The card";
const GLANCE_KEYS = ["goesWell", "watchOut", "remedy", "thisYear", "thisYearAction"] as const;
export const glanceTextsIntl = (g: SajuGlanceIntl): string[] => GLANCE_KEYS.map((key) => g[key]);

const GLANCE_GRADE =
  /\b(?:auspicious|inauspicious|lucky|unlucky|(?:good|bad|great|best|worst)\s+(?:luck|fortune|year|month|chart|sign)|(?:luck|fortune)\s+(?:at\s+\w+\s+)?(?:is|looks)\s+(?:good|bad|strong|weak|great|poor)|scores?|ratings?|grades?|percent|stars?\s+out\s+of|top\s+marks)\b|[★☆%]|\b\d+\s?(?:points?|\/\s?10)\b/i;
const GLANCE_SCHOOL = new RegExp(`${SCHOOL.source}|調候|调候|\\bclimate\\s+(?:balance|adjustment)\\b`, "i");
const COLOURS = "red|blue|yellow|green|white|black|purple|pink|orange|gr[ae]y|navy|gold|golden|silver|brown|violet|beige";
/** Food and drink a colour names ("green tea", "red peppers"): an everyday act, not a colour remedy (review M1). */
const FOODS = "tea|coffee|beans|salad|rice|bread|peppers?|onions?|grapes?|apples?|olives?|lentils|curry|vegetables|veggies|smoothies?|juice|wine";
const DIRECTIONS = "north|south|east|west|north-?east|north-?west|south-?east|south-?west";
const GLANCE_REMEDY = new RegExp(
  [
    String.raw`\b(?:${COLOURS})\b(?!\s+(?:${FOODS})\b)`,
    String.raw`\b(?:${DIRECTIONS})(?:ern)?(?:\s+(?:side|corner|direction|wall|window)|-facing)?\b`,
    String.raw`\bfeng\s+shui\b|\blucky\b`,
    String.raw`\b(?:plants?|houseplants?|crystals?|bracelets?|accessor(?:y|ies)|candles?|charms?|talismans?)\b`,
    String.raw`\bnumbers?\s+\d`,
    String.raw`\b(?:add|boost|strengthen|fill|supplement|balance|raise|feed)\s+(?:your\s+|the\s+)?(?:missing\s+|weak\s+|lacking\s+)?(?:Wood|Fire|Earth|Metal|Water|elements?)\b`,
  ].join("|"),
  "i",
);
/** The stage names that are everyday words too count only as a term (PREPARATION_TERM, ARRIVAL_TERM), either bracket order included. */
const STAGE_TERMS = `${PREPARATION_TERM}|${ARRIVAL_TERM}`;
/** The Ten God and stage names that go in brackets (prompts/intl/style.ts TERMS_RULE_EN); Day Master and the elements are plain. */
const TERMS = new RegExp(String.raw`\b(?:${[...Object.values(GLOSSARY.tenGods), "Coming of Age"].map(escapeRegex).join("|")}|${STAGE_TERMS})\b`, "g");
/** The text with its bracketed parts (half- or full-width) blanked; nested brackets are not used. */
const outsideBrackets = (text: string) => text.replace(BRACKETS, (m) => " ".repeat(m.length));
const CARD_TIME = new RegExp(
  String.raw`\b(?:this|next|last|coming)\s+(?:month|week|weekend)\b|\b(?:within|in|after|for)\s+(?:a|one|two|three|four|five|six|\d+|a\s+few|a\s+couple\s+of)\s+(?:days?|weeks?|months?)\b|(?<!\bStart\s+of\s)\b(?:spring|summer|autumn|winter)\b(?![-\s]+clean(?:ing|ed|s)?\b)|\b(?:in|this|next|by|until|during)\s+(?:the\s+)?fall\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)s?\b|\b\d{1,2}:\d{2}\b|\b\d{1,2}\s?(?:am|pm)\b|\b\d{1,2}(?:st|nd|rd|th)\b|\b(?:first|second)\s+half\s+of\s+the\s+year\b|\bQ[1-4]\b`,
  "i",
);
const MONTH_NAME = new RegExp(String.raw`\b(?:${MONTHS})\b`);

/** The 간지 the card may name: the chart's pillars, its luck cycles, the year's and the coming year's, the months' (validate.ts cardGanzhi). */
export const cardGanzhiIntl = (facts: SajuFactsIntl): string[] => [
  ...facts.pillars.map((p) => p.gz), ...(facts.luck?.cycles ?? []).map((c) => c.gz), facts.annual.gz,
  ...(facts.nextAnnual ? [facts.nextAnnual.gz] : []), ...(facts.monthly ? [facts.monthly.current.gz, facts.monthly.next.gz] : []),
];

/** The card's own rules (validate.ts glanceViolations): lengths, one sentence each, no grade, no school verdict, everyday remedies. */
export function glanceViolationsIntl(rawGlance: SajuGlanceIntl, facts: SajuFactsIntl, out: string[]): void {
  const g = straightDraftIntl(rawGlance);
  for (const key of GLANCE_KEYS) {
    lengthViolationIntl("KV-93", `${CARD_LABEL}'s ${key}`, g[key], key === "thisYearAction" ? LENGTHS.glanceAction : LENGTHS.glance, out);
    if (g[key].trim() && sentencesEn(g[key]).length !== 1) out.push(hard("KV-94", `${CARD_LABEL}'s ${key} must be one sentence.`));
  }
  const texts = glanceTextsIntl(g);
  const all = texts.join("\n");
  const grade = GLANCE_GRADE.exec(all)?.[0];
  if (grade) out.push(hard("KV-95", `${CARD_LABEL} grades something ("${grade}"). No luck grades, scores, stars or percentages: say which side goes well and what to watch.`));
  const school = GLANCE_SCHOOL.exec(all)?.[0];
  if (school) out.push(hard("KV-96", `${CARD_LABEL} names a school verdict ("${school}"). Leave these out of the card entirely, even to decline them.`));
  const remedy = GLANCE_REMEDY.exec(`${g.remedy}\n${g.thisYearAction}`)?.[0];
  if (remedy) out.push(hard("KV-97", `${CARD_LABEL}'s remedy uses a color, direction, object, number or element top-up ("${remedy}"). Suggest an everyday act instead.`));
  const bare = [...new Set(texts.flatMap((t) => outsideBrackets(t).match(TERMS) ?? []))];
  if (bare.length) out.push(hard("KV-98", `${CARD_LABEL} has terms outside brackets: ${bare.join(", ")}. Plain words first, the term in brackets: "your speaking-up side (Hurting Officer, 傷官)".`));
  const named = new Set(cardGanzhiIntl(facts));
  const stray = [...toGlyphs(all).matchAll(PAIR)].find((m) => !named.has(m[0]))?.[0];
  if (stray) out.push(hard("KV-99", `${CARD_LABEL} names a pillar the chart, its luck cycles and the year do not give (${stray}).`));
  if (g.thisYear.trim() && !toGlyphs(g.thisYear).includes(facts.annual.gz)) {
    out.push(hard("KV-100", `${CARD_LABEL}'s thisYear must name this year's pillar (${facts.annual.gz}) once, by its English name and hanja.`));
  }
  if (facts.annual.beforeIpchun) {
    const said = new RegExp(String.raw`\bthis\s+year(?:'s)?\s+(?:the\s+)?${facts.annual.gz}`, "i").exec(toGlyphs(all));
    if (said) out.push(hard("KV-101", `${CARD_LABEL} calls the pillar that runs until the Start of Spring "this year's". Say "until the Start of Spring (立春), the … year".`));
  }
  const when = texts.map((t) => CARD_TIME.exec(t)?.[0] ?? MONTH_NAME.exec(t)?.[0]).find(Boolean);
  if (when) out.push(hard("KV-102", `${CARD_LABEL} points at a time ("${when}"). No months, seasons, dates or windows: say "the rest of this year".`));
}

/** KV-103 (soft): a Ten God or stage name's first appearance, in reading order, comes after its plain words, in brackets. */
export function plainWordViolationsIntl(texts: readonly string[], out: string[]): void {
  const text = texts.join("\n");
  const masked = outsideBrackets(text);
  const seen = new Set<string>();
  const bare: string[] = [];
  for (const m of text.matchAll(TERMS)) {
    if (seen.has(m[0])) continue;
    seen.add(m[0]);
    if (masked.slice(m.index, m.index + m[0].length) === m[0]) bare.push(m[0]);
  }
  if (bare.length) out.push(soft("KV-103", `A term appears before its plain words: ${bare.slice(0, 6).join(", ")}. Write the plain words first and the term in brackets.`));
}

const UNSURE = new Set(unsureWords("en").map((w) => w.toLowerCase()));
/** A status the reading shows in other words: "In a relationship" as the reader's partner (pilot 2026-12-14). */
const STATUS_SHOWN: Readonly<Record<string, RegExp>> = { "In a relationship": /\byour\s+partner\b/i };
const shows = (text: string, status: string) => EN.mentions(text, status, 0.5) || STATUS_SHOWN[status]?.test(text) === true;

/** KV-104 (soft): the reader's love and work status, their one-line concern and, when it applies, marriage show in the reading. */
export function profileUseViolationsIntl(text: string, facts: SajuFactsIntl, out: string[]): void {
  const p = facts.profile;
  if (!p) return;
  const missing = [p.loveStatus, p.workStatus].filter((v): v is string => Boolean(v) && !UNSURE.has(v!.toLowerCase()) && !shows(text, v!));
  if (p.concern && !EN.mentions(text, p.concern, 0.3)) missing.push("the one-line concern");
  if (facts.marriage && !MARRIAGE.test(text)) missing.push("marriage (a sentence or two, to fit the love status)");
  if (missing.length) out.push(soft("KV-104", `What the reader told us does not show: ${missing.join(", ")}. Choose scenes and experiments for their situation.`));
}

/** KV-90: this and next month's pillars belong to the observation alone (validate.ts monthlyViolations). */
function monthlyViolationsIntl(labels: readonly string[], bodies: readonly string[], facts: SajuFactsIntl, out: string[]): void {
  const m = facts.monthly;
  if (!m) return;
  const elsewhere = JSON.stringify({ ...facts, monthly: undefined });
  const gz = [m.current.gz, m.next.gz].filter((g) => !elsewhere.includes(g));
  const mark = /\b(?:this|next)\s+month's\s+pillar\b|\bmonthly\s+pillar\b|\bpillar\s+of\s+(?:this|next)\s+month\b/i;
  const i = bodies.findIndex((body) => mark.test(body) || gz.some((g) => toGlyphs(body).includes(g)));
  if (i >= 0) out.push(hard("KV-90", `"${labels[i] ?? `section ${i + 1}`}" names this or next month's pillar. Use the month's pillars in the observation only.`));
}

const TIME_UNKNOWN =
  /\bbirth\s+(?:time|hour)\s+(?:is\s+)?(?:unknown|not\s+known)\b|\bwithout\s+(?:the|your|a)\s+(?:birth\s+)?(?:hour|time)(?:\s+pillar)?\b|\b(?:don't|do\s+not|didn't|did\s+not)\s+know\s+(?:the|your)\s+(?:birth\s+)?(?:hour|time)\b|\bsix\s+characters\b|\bhour\s+pillar\s+(?:is\s+)?(?:left\s+)?(?:empty|blank|out|missing)\b|\bno\s+hour\s+pillar\b/i;

/** Questions about the pillars' basis, whose answers may copy the limits (validate.ts BASIS_QUESTION). */
export const BASIS_QUESTION_EN = /\b(?:day\s+pillar|hour\s+pillar|basis|calculat\w*|(?:another|other|different)\s+(?:app|site|calendar)|perpetual\s+calendar|birth\s+time|time\s+zone)\b/i;

// ---- the saju voice rows (voice.ts sajuVoiceViolations W1, W2), soft ----

/** The twelve stages in hanja: English writes a stage as "(Birth, 長生)", so the hanja marks the term. */
const STAGE_HANJA = /長生|长生|沐浴|冠帶|冠带|建祿|建禄|臨官|临官|帝旺|衰|病|死|墓|絶|絕|绝|胎|養|养/;
const TERM = new RegExp(TERMS.source);
/**
 * KW-01's count: Ten God and stage terms, a bracket holding one counted once ("(Hurting Officer, 傷官)"). Element and pillar
 * names are the plain words in English (TERMS_RULE_EN), so unlike the Korean they are not counted.
 */
const termCountEn = (text: string) =>
  (text.match(BRACKETS) ?? []).filter((b) => TERM.test(b) || STAGE_HANJA.test(b)).length + (outsideBrackets(text).match(TERMS) ?? []).length;
const SAJU_FRAME = /\bin\s+saju\b|\bin\s+(?:the\s+)?four\s+pillars\b|\bsaju\s+(?:reads?|says|sees|calls)\b/gi;
/** A glyph's own bracket ("(丙午)", "(木)"), which KW-08 leaves out as voice.ts HANJA_PAREN does. */
const HANJA_ONLY = /^[(（][一-鿿·\s]+[)）]$/;
/** KW-08's count, as voice.ts parenCount: every bracket but the hanja-only ones. */
const bracketCountEn = (text: string) => (text.match(BRACKETS) ?? []).filter((b) => !HANJA_ONLY.test(b)).length;

function sajuVoiceViolationsIntl(bodies: ReadonlyArray<{ name: string; body: string }>, glance: readonly string[], out: string[]): void {
  const heavy = bodies.map((b) => [b.name, termCountEn(b.body)] as const).filter(([, n]) => n > 1);
  const listing = bodies.some((b) => sentencesEn(b.body).some((s) => new Set(toGlyphs(s).match(PAIR) ?? []).size > 3));
  if (heavy.length || listing) {
    out.push(soft("KW-01", `Too many saju terms in one section${heavy.length ? `: ${heavy.map(([name, n]) => `"${name}" ${n}`).join(", ")}` : ""}.${listing ? " Do not list more than three pillars in one sentence." : ""} Keep one term a section and say the rest in plain words.`));
  }
  const frames = [...[...glance, ...bodies.map((b) => b.body)].join("\n").matchAll(SAJU_FRAME)].length;
  if (frames > 1) out.push(soft("KW-02", `"In saju, …" appears ${frames} times. Use it once in the whole reading; let the reading show the rest.`));
  const crowded = bodies.map((b) => [b.name, bracketCountEn(b.body)] as const).filter(([, n]) => n > 1);
  const cardBrackets = glance.reduce((sum, line) => sum + bracketCountEn(line), 0);
  if (crowded.length || cardBrackets > 1) {
    const where = [...crowded.map(([name, n]) => `"${name}" ${n}`), ...(cardBrackets > 1 ? [`the card ${cardBrackets}`] : [])];
    out.push(soft("KW-08", `Too many brackets: ${where.join(", ")}. Keep one bracket a section and one on the whole card; a glyph's own bracket, like (丙午), does not count.`));
  }
}

// ---- KW-10: the prompt's example sentences copied (voice.ts exampleReuse), soft ----

const REUSE_WINDOW = 8;
const wordsOf = (text: string) => text.replace(/\*\*/g, "").toLowerCase().match(/[a-z0-9']+/g) ?? [];
/** Each example sentence with its 8-word windows; its [ ] slots are this chart's facts, so windows stop at them. */
const EXAMPLE_WINDOWS_EN = SAJU_VOICE_EXAMPLES_EN.map((sentence) => ({
  sentence,
  windows: sentence.split(/\[[^\]]*\]/).flatMap((part) => {
    const w = wordsOf(part);
    return Array.from({ length: Math.max(0, w.length - REUSE_WINDOW + 1) }, (_, i) => ` ${w.slice(i, i + REUSE_WINDOW).join(" ")} `);
  }),
}));

/** KW-10 (soft): a text that carries eight or more words in a row of a prompt example sentence (prompts/intl/examples.ts). */
export function exampleReuseViolationsIntl(texts: readonly string[], out: string[]): void {
  const t = ` ${wordsOf(straightApostrophes(texts.join("\n"))).join(" ")} `;
  const reused = EXAMPLE_WINDOWS_EN.find((e) => e.windows.some((w) => t.includes(w)))?.sentence;
  if (reused) out.push(soft("KW-10", `A prompt example sentence is copied ("${reused.slice(0, 40)}…"). The examples show the voice only: write this reader's own scenes and words.`));
}

export function validateSajuTeaserIntl(rawDraft: SajuTeaserDraftIntl, facts: SajuFactsIntl): string[] {
  const out: string[] = [];
  const d = straightDraftIntl(rawDraft);
  modelNameViolationsIntl(d, out, profileTextIntl(facts));
  const [titleLo, titleHi] = wordBand(LENGTHS.sajuTitle, 0);
  const titleWords = countWords(d.title);
  if (titleWords < titleLo || titleWords > titleHi) out.push(hard("KV-105", `The title is ${titleWords} words. Write ${titleLo} to ${titleHi}.`));
  lengthViolationIntl("KV-106", "The summary", d.summary, LENGTHS.sajuSummary, out);
  if (!facts.timeKnown && !TIME_UNKNOWN.test(d.summary)) out.push(hard("KV-91", "Say in the summary, in one sentence, that the birth time is unknown and the reading uses six characters."));
  sajuTextViolationsIntl([d.title, d.summary], facts, out, profileTextIntl(facts));
  profileUseViolationsIntl(d.summary, facts, out);
  aiTellViolationsEn([d.summary], out);
  return out;
}

/** `headings`: the code-owned section headings in order, the last one the basis section. */
export function validateSajuReadingIntl(draft: SajuReadingIntl, facts: SajuFactsIntl, opts: { headings: readonly string[] }): string[] {
  const out: string[] = [];
  const r = JSON.parse(straightApostrophes(JSON.stringify(draft)).replaceAll("**", "")) as SajuReadingIntl;
  modelNameViolationsIntl(r, out, profileTextIntl(facts));
  const { headings } = opts;
  if (r.sections.length !== headings.length) out.push(hard("KV-107", `sections must be exactly ${headings.length}.`));
  const basisIndex = headings.length - 1;
  r.sections.forEach((s, i) => lengthViolationIntl("KV-108", `The section "${headings[i] ?? i + 1}"`, s.body, LENGTHS.sajuSection, out, 0));
  const total = r.sections.reduce((sum, s) => sum + countWords(s.body), 0);
  const [lo, hi] = wordBand(LENGTHS.sajuTotal);
  if (total < lo || total > hi) out.push(hard("KV-109", `The sections come to ${total} words. Write ${lo} to ${hi}.`));
  const basis = r.sections[basisIndex]?.body ?? "";
  if (!facts.timeKnown && !TIME_UNKNOWN.test(basis)) out.push(hard("KV-91", "Say in the basis section that the birth time is unknown and the reading uses six characters without the hour pillar."));
  lengthViolationIntl("KV-24", "The observation", r.observation.body, LENGTHS.observation, out);
  const month = MONTH_NAME.exec(r.observation.body)?.[0] ?? /\b(?:this|next)\s+month\b/i.exec(r.observation.body)?.[0];
  if (month) out.push(hard("KV-110", `The observation points at a month by name ("${month}"). Name the month by its solar term and pillar only.`));
  glanceViolationsIntl(r.glance, facts, out);
  const glance = glanceTextsIntl(r.glance);
  monthlyViolationsIntl([CARD_LABEL, ...headings], [glance.join("\n"), ...r.sections.map((s) => s.body)], facts, out);
  followUpViolationsIntl(r.followUps, out);
  const bodies = [...r.sections.map((s) => s.body), r.observation.body];
  sajuTextViolationsIntl(
    [...glance, ...r.sections.map((s, i) => ({ text: s.body, copiesLimits: i === basisIndex })), r.observation.body, ...r.followUps],
    facts, out, profileTextIntl(facts),
  );
  profileUseViolationsIntl(bodies.join("\n"), facts, out);
  actionVarietyViolationsIntl(bodies, out);
  aiTellViolationsEn([...draft.sections.map((s) => straightApostrophes(s.body)), straightApostrophes(draft.observation.body)], out);
  plainWordViolationsIntl([...glance, ...bodies.filter((_, i) => i !== basisIndex)], out);
  sajuVoiceViolationsIntl(
    [...r.sections.map((s, i) => ({ name: headings[i] ?? `section ${i + 1}`, body: s.body })).filter((_, i) => i !== basisIndex), { name: "the observation", body: r.observation.body }],
    glance,
    out,
  );
  exampleReuseViolationsIntl([...glance, ...bodies.filter((_, i) => i !== basisIndex)], out);
  return out;
}

export function validateSajuFollowUpIntl(rawAnswer: FollowUpAnswerIntl, facts: SajuFactsIntl, question = ""): string[] {
  const out: string[] = [];
  const a = straightDraftIntl(rawAnswer);
  modelNameViolationsIntl(a, out, `${question} ${profileTextIntl(facts)}`);
  lengthViolationIntl("KV-61", "The answer", a.answer, LENGTHS.answer, out);
  sajuTextViolationsIntl([{ text: a.answer, copiesLimits: BASIS_QUESTION_EN.test(question) }], facts, out, `${question} ${profileTextIntl(facts)}`, { limitId: "KV-92" });
  aiTellViolationsEn([a.answer], out);
  return out;
}
