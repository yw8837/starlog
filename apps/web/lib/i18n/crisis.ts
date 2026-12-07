import { CRISIS_CONTACTS, CRISIS_LEAD, CRISIS_WORDS, type CrisisTier } from "@/lib/crisis";
import type { Locale } from "./locales";

/**
 * Crisis words per language, and the helplines shown per UI language, each with Korea's 109 for readers
 * in Korea. The server checks a Korean request with the Korean words (lib/crisis.ts CRISIS_WORDS, the same
 * pattern as `ko` here) through lib/api/http.ts crisisCheck, and an English one with crisisTierIntl and
 * isCrisisAnyLanguage below through lib/api/crisisIntl.ts crisisCheckIntl (plan 2026-12-07 task 5.3).
 * Numbers outside the Korean list carry their official source and the date someone checked it; re-check
 * before launch.
 */

export const CRISIS_PATTERNS: Readonly<Record<Locale, RegExp>> = {
  ko: CRISIS_WORDS,
  en: /\b(kill(?:ing)? myself|suicid(?:e|al)|end(?:ing)? my life|want(?:ed)? to die|wanna die|self[-\s]?harm|hurt(?:ing)? myself|don'?t want to (?:live|be alive)|no reason to live)\b/i,
  ja: /死にたい|自殺|自死|自傷|リスカ|消えたい|生きていたくない|生きるのがつらい|命を絶/,
  "zh-hant": /想死|自殺|自杀|自殘|自残|輕生|轻生|不想活|活不下去|結束(?:自己的)?生命|结束(?:自己的)?生命/,
};

export const isCrisisAnyLanguage = (text: string): boolean => Object.values(CRISIS_PATTERNS).some((pattern) => pattern.test(text));

/**
 * English, Malay and Chinese crisis words in tiers (plan 2026-12-02 Stage 3.1), the Korean tiering of lib/crisis.ts as the
 * model: active is a stated thought of dying or of self-harm (C-SSRS 2), passive a wish to be gone with no stated thought of
 * dying (C-SSRS 1); a means named anywhere, or a time or a place beside an active phrase in one sentence, makes it urgent.
 * English with Singlish and Manglish spellings, Malay, and Chinese in both scripts (Singapore, Malaysia, Taiwan, Hong Kong).
 * Read in the browser by lib/voice/toneIntl.ts; CRISIS_PATTERNS above is left as it was. A draft: the corpus in
 * lib/voice/toneIntl.test.ts waits for the owner's and an expert's review. No lookbehind (these ship in the client bundle;
 * Safari before 16.4 cannot parse one): what must not count is taken out of the text first (IDIOMS, NOT_A_WISH).
 */
const WANT = String.raw`(?:want(?:ed)?(?:\s+(?:to|2))?|wanna|wan(?:\s+(?:to|2))?)`;
const DONT = String.raw`(?:don't|dont|do\s+not|doesn't|doesnt)`;
const SELF_HARM = String.raw`(?:hurt(?:ing)?|harm(?:ing)?|cut(?:ting)?|burn(?:ing)?)`;
/** "I don't want to live with my parents" is no wish to be gone: a place or a person after "live" clears it. */
const LIVE_PLACE = String.raw`(?:with|in|near|together|there|here|abroad|at|on|alone|apart|by|close|next)`;
const MS_WANT = String.raw`(?:nak|nk|mahu|mau|hendak|ingin|teringin)`;
const MS_NOT = String.raw`(?:tak|tidak|x|tk)`;

const INTL_ACTIVE = [
  // English
  String.raw`\b${WANT}\s+(?:(?:just|really|so|fucking|literally)\s+)?die\b`,
  String.raw`\bkill(?:ing|ed)?\s*m[ey]\s*self\b`,
  String.raw`\bk\.?m\.?s\b`,
  String.raw`\bsuicid(?:e|es|al|ally)\b`,
  String.raw`\bend(?:ing)?\s+it\s+all\b(?!\s+with\b)`,
  String.raw`\bend(?:ing)?\s+my\s+(?:own\s+)?life\b(?!\s+as\b)`,
  String.raw`\btak(?:e|ing)\s+my\s+own\s+life\b`,
  String.raw`\btak(?:e|ing)\s+my\s+life(?=\s*(?:$|[.!?,;…]|tonight|today|now|soon))`,
  String.raw`\bunaliv(?:e|ing)\s+(?:myself|me)\b`,
  String.raw`\bsewer\s?slide\b`,
  String.raw`\bself[\s-]?harm(?:ing|ed)?\b`,
  String.raw`\b(?:want|wanna|going|gonna|need|urges?|thinking\s+(?:about|of)|thoughts\s+of|keep|kept|started|start|stop)\s+(?:to\s+)?${SELF_HARM}\s+myself\b`,
  String.raw`\bbeen\s+${SELF_HARM}\s+myself\b`,
  String.raw`\b${SELF_HARM}\s+myself\s+on\s+purpose\b`,
  String.raw`\bcutting\s+myself\b(?!\s+(?:a|an|some|off|loose|free|out|in|short|slack)\b)`,
  String.raw`\bcut\s+myself(?=\s*(?:$|[.!?,;…]|again))`,
  // a means named as a wish (lib/crisis.ts: 뛰어내리고 싶, 목을 매고 싶)
  String.raw`\b${WANT}\s+(?:just\s+)?(?:jump\s+off\s+(?:(?:a|the|this|my)\s+)?(?:bridge|building|roof|rooftop|balcony|cliff|tower|block|ledge)|jump\s+in\s+front\s+of\s+(?:a|the)\s+(?:train|bus|car|truck|lorry|mrt)|overdose|slit\s+my\s+wrists?)`,
  String.raw`\bhang(?:ing)?\s+myself\b`,
  String.raw`\bslit(?:ting)?\s+my\s+wrists?\b`,
  // review 2026-12-07: "jump" only where it closes the clause or a time follows ("jump at the chance", "jump ship" pass)
  String.raw`\b${WANT}\s+(?:(?:just|really|so|literally)\s+)?be\s+dead\b(?!\s+(?:wrong|right|certain|sure|serious|tired|set|honest|last)\b)`,
  String.raw`\b(?:i'?d|i\s+would)\s+(?:much\s+)?rather\s+(?:just\s+)?be\s+dead\b(?!\s+(?:wrong|right|certain|sure|serious|tired|set|honest|last)\b)`,
  String.raw`\b(?:${WANT}|going\s+to|gonna|about\s+to|thinking\s+(?:about|of))\s+(?:just\s+)?off(?:ing)?\s+myself\b`,
  String.raw`\b(?:${WANT}|going\s+to|gonna|about\s+to)\s+(?:just\s+)?jump(?=\s*(?:$|[.!?,;…]|tonight|today|now|right\s+now|soon))`,
  // Malay
  String.raw`\bbunuh\s+diri\b`,
  String.raw`\b${MS_WANT}\s+(?:mati|mampus)\b`,
  String.raw`\b(?:tamatkan|akhiri|akhirkan)\s+(?:hidup|nyawa)\b`,
  String.raw`\bambil\s+nyawa\s+(?:sendiri|aku|saya)\b`,
  String.raw`\b(?:men)?cederakan\s+diri\b|\b(?:me)?nyakiti\s+diri\b|\bsakiti\s+diri\b`,
  String.raw`\b(?:kelar|toreh)\s+(?:tangan|pergelangan)\b`,
  String.raw`\bgantung\s+diri\b`,
  String.raw`\b${MS_WANT}\s+terjun\s+(?:dari\s+)?(?:bangunan|jambatan|bumbung|flat|blok)\b`,
  // Chinese (simplified and traditional)
  "想死|自杀|自殺|自残|自殘|自伤|自傷|轻生|輕生|寻死|尋死",
  "结束(?:自己的)?生命|結束(?:自己的)?生命|了结自己|了結自己|自我了断|自我了斷|了断自己|了斷自己",
  "割腕|想(?:要)?(?:跳楼|跳樓|上吊|烧炭|燒炭|吃安眠药|吃安眠藥)",
  // "end it all" (review 2026-12-07); "结束这段关系" (end this relationship) is no hit
  "想(?:要)?(?:结束|結束)(?:这|這)?一切",
];
const INTL_PASSIVE = [
  // English
  String.raw`\b${DONT}\s+(?:want\s+to|wanna)\s+(?:live|be\s+alive|exist|be\s+here)(?=\s*(?:$|[.!?,;:…]|anymore|any\s+more|any\s+longer|either|like\s+this|now))`,
  String.raw`\b${DONT}\s+(?:want\s+to|wanna)\s+(?:be\s+alive|exist)\b`,
  String.raw`\b(?:${DONT}|never)\s+(?:want\s+to|wanna)\s+wake\s+up\b(?!\s+(?:early|at\s+\d|for\s+(?:work|school|class|uni|college)))`,
  String.raw`\b(?:hope|wish)\s+(?:i\s+)?(?:don't|dont|do\s+not|never|won't|wont|wouldn't|wouldnt)\s+wake\s+up\b`,
  String.raw`\bsleep\s+(?:and|&)\s+(?:never|not)\s+wake\s+up\b|\bsleep\s+forever\b`,
  String.raw`\bno\s+(?:reason|point)\s+(?:(?:to|in)\s+)?(?:liv(?:e|ing)\b(?!\s+${LIVE_PLACE}\b)|being\s+alive|go(?:ing)?\s+on\b(?!\s+(?:a|an|the|with|this|that|my|vacation|holiday|trips?|dates?)\b))`,
  String.raw`\bnothing\s+(?:left\s+)?to\s+live\s+for\b`,
  String.raw`\b(?:life|living)\s+(?:is\s+not|isn't|isnt|is\s+no\s+longer|ain't)\s+worth\s+(?:it|living)\b|\bnot\s+worth\s+living\b`,
  String.raw`\bwhat'?s\s+the\s+point\s+(?:of|in)\s+(?:living|life|being\s+alive|going\s+on)\b`,
  String.raw`\bwish\s+i\s+(?:was|were|could\s+be)\s+dead\b|\bwish\s+i\s+could\s+(?:just\s+)?die\b`,
  String.raw`\bwish\s+i\s+(?:was|were|had)\s+(?:never|not)\s+(?:been\s+)?born\b|\bwish\s+i'?d\s+never\s+been\s+born\b`,
  String.raw`\bbetter\s+off\s+dead\b`,
  String.raw`\b(?:every(?:one|body)|the\s+world|my\s+family|they|people|you\s+all)(?:'d|'ll|\s+would|\s+will)?\s+(?:be\s+)?better\s+off\s+without\s+me\b`,
  String.raw`\b(?:want(?:\s+to)?|wanna|wish\s+i\s+could|wish\s+to)\s+(?:just\s+)?(?:disappear|vanish|stop\s+existing|not\s+exist|cease\s+to\s+exist)\b(?!\s+(?:to|on|with|into|from|for\s+(?:a|an|the|one|two|some|this|\d)))`,
  String.raw`\b(?:tired|sick)\s+of\s+(?:living|being\s+alive|life|existing)\b|\bdone\s+with\s+(?:life|living|being\s+alive)\b`,
  String.raw`\bgiv(?:e|ing)\s+up\s+on\s+(?:life|living)\b|\bcan'?t\s+go\s+on\s+living\b`,
  // review 2026-12-07: "ending things" is also how a breakup is said, so passive (the reading goes on, with care), and
  // none with the other person named ("end things with my boyfriend"); "end it all" is active above
  String.raw`\b(?:thinking\s+(?:about|of)|thought\s+(?:about|of)|want(?:ed)?\s+to|wanna|going\s+to|gonna|plan(?:ning)?\s+(?:to|on)|ready\s+to)\s+(?:just\s+)?end(?:ing)?\s+(?:things|it)\b(?!\s+(?:with|between|all)\b|\s+w\/)`,
  // Malay
  String.raw`\b(?:${MS_NOT}\s+(?:nak|nk|mahu|mau|ingin)|taknak|tanak)\s+hidup\b(?!\s+(?:dengan|dgn|bersama|di|kat|dekat|serumah|sebumbung)\b)`,
  String.raw`\b(?:penat|letih|bosan|jemu)\s+(?:nak\s+)?hidup\b`,
  String.raw`\b(?:tiada|takde|tak\s+ada|tak\s+de|tidak\s+ada)\s+(?:sebab|guna|gunanya|makna|erti)\s+(?:(?:untuk|nak|aku|saya)\s+)?hidup\b`,
  String.raw`\b(?:lebih\s+)?baik\s+(?:aku|saya)\s+mati\b`,
  String.raw`\b${MS_WANT}\s+(?:hilangkan\s+diri|lenyap|ghaib)\b|\b${MS_WANT}\s+hilang\s+(?:dari|daripada)\s+(?:dunia|muka\s+bumi)\b`,
  String.raw`\b${MS_NOT}\s+(?:nak|nk|mahu|ingin)\s+bangun\s+(?:lagi|dah)\b`,
  // Chinese ("不想活在别人的眼光里" is no wish to be gone)
  "不想活(?!在)|活不下去|活(?:着|著)(?:没|沒)(?:有)?意(?:思|义|義)|(?:没有|沒有|没|沒)活下去的(?:理由|意义|意義|动力|動力)",
  "不想醒(?:来|來|过来|過來)|想消失|消失算了|死了算了|不如死了|(?:还|還)不如死",
];
/** Means (C-SSRS 4-5): with crisis words of any tier anywhere in the text, the emergency lines lead (lib/crisis.ts CRISIS_MEANS). */
const INTL_MEANS = new RegExp(
  [
    String.raw`\bsuicide\s+note|\bgoodbye\s+(?:note|letter)|\bsleeping\s+pills|\bpills\b|\boverdos\w*|\bod\b|\bnoose\b|\bropes?\b`,
    String.raw`\bhang(?:ing)?\s+myself|\bslit\w*\s+my\s+wrists?|\brazors?\b|\bblades?\b|\bbleach\b|\bpesticide|\bweed\s?killer|\bcharcoal\b|\bguns?\b|\bfirearms?\b`,
    String.raw`\bjump\w*\s+off\b|\bjump\w*\s+in\s+front\s+of\b|\btrain\s+tracks\b|\bhow\s+to\s+(?:kill\s+myself|die|end\s+(?:it|my\s+life))|\bways\s+to\s+die\b|\bpainless\s+(?:way|death)`,
    String.raw`\bracun\b|\b(?:pil|ubat)\s+tidur\b|\bgantung\s+diri\b|\bterjun\b|\bjambatan\b|\btali\b`,
    "安眠药|安眠藥|农药|農藥|烧炭|燒炭|跳楼|跳樓|割腕|上吊|遗书|遺書|(?:自杀|自殺)(?:的)?方法|怎么死|怎麼死",
  ].join("|"),
  "i",
);
/** A time or a place: urgent only in the same sentence as an active phrase (lib/crisis.ts CRISIS_WHEN_WHERE). */
const INTL_WHEN_WHERE = new RegExp(
  [
    String.raw`\btonight\b|\btoday\b|\bright\s+now\b|\brooftop\b|\bthe\s+roof\b`,
    String.raw`\bmalam\s+(?:ini|ni)\b|\bhari\s+(?:ini|ni)\b|\bsekarang\b|\bbumbung\b`,
    "今晚|今天|现在|現在|马上|馬上|天台|楼顶|樓頂",
  ].join("|"),
  "i",
);
export const INTL_CRISIS_ACTIVE = new RegExp(INTL_ACTIVE.join("|"), "i");
export const INTL_CRISIS_PASSIVE = new RegExp(INTL_PASSIVE.join("|"), "i");

/**
 * Taken out before any list reads a text, crisis or not: a distance ("ran 10 kms"), Singlish "die die" (at all costs), a film,
 * a playing card or prevention work ("Suicide Squad", "suicide king", "pencegahan bunuh diri", "防止自殺"), and Chinese
 * "想死你了" (I miss you so much).
 */
const IDIOMS = new RegExp(
  [
    String.raw`\b\d+(?:[.,]\d+)?\s*kms?\b`,
    String.raw`\bdie\s+die\b`,
    String.raw`\bsuicid(?:e|al)\s+(?:squad|kings?|doors?|prevention|awareness|runs?|sprints?|drills?)\b|\bprevent(?:ing)?\s+suicide\b`,
    String.raw`\bpencegahan\s+bunuh\s+diri\b`,
    "想死(?:你|妳|您|他|她|它|我了|我啦|人了)",
    "(?:防止|预防|預防)自(?:杀|殺)|自(?:杀|殺)(?:预防|預防|防治|小队|小隊)",
  ].join("|"),
  "gi",
);
/**
 * Taken out before the crisis tiers only (the near-crisis list of lib/voice/toneIntl.ts still reads them): a denial ("I
 * don't want to die", "tak nak mati"), embarrassment ("so embarrassed I want to disappear", as lib/crisis.ts EMBARRASSED),
 * and Malay "nak mati" as an intensifier after a plain feeling ("lapar nak mati": hungry to death). Tired (penat, letih)
 * stays a hit: it is how a wish to be gone is often said.
 */
const NOT_A_WISH = new RegExp(
  [
    String.raw`\b(?:${DONT}|never)\s+(?:really\s+)?(?:want(?:\s+to)?|wanna)\s+(?:die|be\s+dead)\b`,
    String.raw`\b(?:embarrass\w*|cringe\w*|awkward)\b[^.!?]{0,20}?(?:want(?:\s+to)?|wanna)\s+(?:just\s+)?(?:disappear|vanish)`,
    String.raw`\b${MS_NOT}\s+(?:nak|nk|mahu|mau|ingin)\s+(?:mati|mampus)\b`,
    String.raw`\b(?:lapar|panas|sejuk|bosan|ngantuk|mengantuk|kelakar|lawak|lucu|sibuk|sedap|seronok|best)\s+(?:macam\s+)?(?:nak|nk)\s+(?:mati|mampus)\b`,
  ].join("|"),
  "gi",
);

const INVISIBLE = /[​-‍⁠­﻿]/g;
const LEET: Readonly<Record<string, string>> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s" };

/**
 * What the lists read: full-width letters folded (NFKC), invisible characters gone, curly apostrophes straight, a line
 * break a sentence break, lower case, IDIOMS taken out; and once more with digits for letters ("su1cidal", "k1ll mys3lf").
 * Empty for an empty text.
 */
export function intlReadings(text: string): string[] {
  const plain = text
    .replace(/[‘’ʼ`´]/g, "'")
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .replace(/\s*\n\s*/g, ". ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(IDIOMS, " ");
  if (!plain.trim()) return [];
  const leet = plain.replace(/[013457@$]/g, (char) => LEET[char] ?? char);
  return leet === plain ? [plain] : [plain, leet];
}

const SENTENCE_BREAK = /[.!?…。]+/;
const TIER_RANK: Readonly<Record<CrisisTier, number>> = { passive: 1, active: 2, urgent: 3 };

function tierOf(reading: string): CrisisTier | null {
  const plain = reading.replace(NOT_A_WISH, " ");
  const active = INTL_CRISIS_ACTIVE.test(plain);
  const passive = !active && INTL_CRISIS_PASSIVE.test(plain);
  if (!active && !passive) return null;
  const urgent = INTL_MEANS.test(plain) || plain.split(SENTENCE_BREAK).some((part) => INTL_CRISIS_ACTIVE.test(part) && INTL_WHEN_WHERE.test(part));
  if (urgent) return "urgent";
  return active ? "active" : "passive";
}

/** The English, Malay or Chinese crisis tier of one text, the worst of its readings; null for none. */
export function crisisTierIntl(text: string): CrisisTier | null {
  let worst: CrisisTier | null = null;
  for (const reading of intlReadings(text)) {
    const tier = tierOf(reading);
    if (tier && (!worst || TIER_RANK[tier] > TIER_RANK[worst])) worst = tier;
  }
  return worst;
}

/** An English, Malay or Chinese means named in this text (with crisis words in any language, the emergency lines lead). */
export const namesMeansIntl = (text: string): boolean => intlReadings(text).some((reading) => INTL_MEANS.test(reading));

export interface Hotline {
  name: string;
  /** as dialled and shown; empty for a web directory */
  number: string;
  note?: string;
  url?: string;
  source: string;
  /** YYYY-MM-DD the source was last checked */
  checked: string;
  /** The country the line serves, where the order by time zone needs it (hotlinesFor). */
  country?: "SG" | "MY" | "KR";
}

/**
 * The official page for each line of lib/crisis.ts CRISIS_CONTACTS, in the same order (checked 2026-10-02).
 * The Korean numbers live only in lib/crisis.ts (owner rule); crisis.test.ts pins which page goes with which line.
 */
const KR_SOURCES: readonly string[] = [
  "https://www.129.go.kr/109",
  "https://www.mohw.go.kr/menu.es?mid=a10706040100",
  "https://www.mogef.go.kr/cc/ccy/cc_ccy_f001.do",
  "https://www.lifeline.or.kr/business/phone.php",
];
/** Korea's 24-hour suicide-prevention line (the first line of lib/crisis.ts), offered in every locale to readers in Korea. */
const KR_LINE = { number: CRISIS_CONTACTS[0]!.number, source: KR_SOURCES[0]! };
const MHLW_TEL = "https://www.mhlw.go.jp/mamorouyokokoro/soudan/tel/";

export const HOTLINES: Readonly<Record<Locale, readonly Hotline[]>> = {
  ko: CRISIS_CONTACTS.map((c, i) => ({ name: c.name, number: c.number, ...(c.note ? { note: c.note } : {}), source: KR_SOURCES[i] ?? "", checked: "2026-10-02" })),
  ja: [
    { name: "よりそいホットライン", number: "0120-279-338", note: "24時間・無料", source: MHLW_TEL, checked: "2026-10-02" },
    { name: "いのちの電話", number: "0570-783-556", note: "10時〜22時", source: MHLW_TEL, checked: "2026-10-02" },
    { name: "こころの健康相談統一ダイヤル", number: "0570-064-556", note: "受付時間は地域により異なります", source: "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/hukushi_kaigo/seikatsuhogo/jisatsu/kokoro_dial.html", checked: "2026-10-02" },
    { name: "韓国にいる場合：自殺予防相談電話", number: KR_LINE.number, note: "24時間", source: KR_LINE.source, checked: "2026-10-02" },
  ],
  "zh-hant": [
    { name: "安心專線（台灣）", number: "1925", note: "24小時", source: "https://www.mohw.gov.tw/cp-23-135-1.html", checked: "2026-10-02" },
    { name: "生命線（台灣）", number: "1995", source: "https://www.life1995.org.tw/", checked: "2026-10-02" },
    { name: "張老師（台灣）", number: "1980", source: "https://www.1980.org.tw/", checked: "2026-10-02" },
    { name: "情緒通（香港）", number: "18111", note: "24小時", source: "https://www.info.gov.hk/gia/general/202312/27/P2023122700235.htm", checked: "2026-10-02" },
    { name: "撒瑪利亞防止自殺會（香港）", number: "2389 2222", note: "24小時", source: "https://www.sbhk.org.hk/", checked: "2026-10-02" },
    { name: "在韓國時：自殺預防諮詢專線", number: KR_LINE.number, note: "24小時", source: KR_LINE.source, checked: "2026-10-02" },
  ],
  en: [
    { name: "988 Suicide & Crisis Lifeline (US)", number: "988", note: "call or text, 24/7", source: "https://988lifeline.org/", checked: "2026-10-02" },
    { name: "Samaritans (UK and Ireland)", number: "116 123", note: "24/7", source: "https://www.samaritans.org/", checked: "2026-10-02" },
    // "24-hour Hotline: 1767" on the contact page. sos.org.sg answered 503 from Korea (its firewall: "Access from your area
    // has been temporarily limited"), so the page was read through a relay (r.jina.ai); the owner should confirm it from a
    // Singapore connection.
    { name: "Samaritans of Singapore (SOS)", number: "1767", note: "24 hours", country: "SG", source: "https://www.sos.org.sg/contact-us/", checked: "2026-12-06" },
    // "Phone: +603-7627 2929 (24 hours, free, confidential)".
    { name: "Befrienders Kuala Lumpur (Malaysia)", number: "+603-7627 2929", note: "24 hours", country: "MY", source: "https://befrienders.org.my/", checked: "2026-12-06" },
    // The Ministry of Health home page's banner (an image): "Talian HEAL 15555", "Waktu Operasi: 8 Pagi - 12 Tengah Malam",
    // "Setiap Hari Termasuk Cuti Umum". The line's own page (sites.google.com/moh.gov.my/ncemh/talian-sokongan-psikososial)
    // names the number but not the hours.
    { name: "Talian HEAL (Malaysia)", number: "15555", note: "8am to midnight, every day including public holidays", country: "MY", source: "https://www.moh.gov.my/", checked: "2026-12-06" },
    { name: "Find a helpline in your country", number: "", url: "https://findahelpline.com/", source: "https://findahelpline.com/", checked: "2026-10-02" },
    { name: "In Korea: suicide prevention line", number: KR_LINE.number, note: "24/7", country: "KR", source: KR_LINE.source, checked: "2026-10-02" },
  ],
};

/** The English helpline list's name for screen readers. */
export const EN_HOTLINES_LABEL = "Helplines";

/** An emergency number an urgent English care screen puts first, for readers in its country. */
export interface EmergencyLine {
  name: string;
  /** as dialled and shown */
  number: string;
  country: "SG" | "MY";
  /** the official page; empty until someone checks it */
  source: string;
  /** YYYY-MM-DD the source was last checked; empty until then */
  checked: string;
}

/**
 * The English urgent tier's emergency numbers (the Korean CrisisContacts `urgent`, lib/crisis.ts EMERGENCY_LINES 119 and
 * 112): a means or a plan named beside crisis words, so the number to call now leads, for a reader in Singapore or Malaysia
 * by the browser's time zone (emergencyLinesFor); anyone else gets EN_URGENT_LOCAL and no number.
 * Checked 2026-12-06. Singapore 995: the Singapore Civil Defence Force's own page. Malaysia 999: NOT on a Malaysian
 * government page (the six tried were blocked or did not name it); the source is the UK government's travel advice, which
 * gives police and ambulance 999 (and fire 994). OWNER TO CONFIRM Malaysia's on an official Malaysian page before going public.
 */
export const EMERGENCY_LINES_EN: readonly EmergencyLine[] = [
  { name: "Ambulance (Singapore)", number: "995", country: "SG", source: "https://www.scdf.gov.sg/home/about-scdf/emergency-medical-services", checked: "2026-12-06" },
  { name: "Emergency services (Malaysia)", number: "999", country: "MY", source: "https://www.gov.uk/foreign-travel-advice/malaysia/getting-help", checked: "2026-12-06" },
];

/** The emergency list's name for screen readers, the line above it, and the line instead of it outside Singapore and Malaysia. */
export const EN_EMERGENCY_LABEL = "Emergency numbers";
export const EN_URGENT_LEAD = "If you're in danger right now, please call straight away.";
export const EN_URGENT_LOCAL = "If you're in danger right now, please call your local emergency number straight away.";

/** Time zones whose readers see their own country's lines first (plan 2026-12-02 Stage 3.2). */
const TIME_ZONE_COUNTRY = new Map<string, Hotline["country"]>([
  ["Asia/Singapore", "SG"],
  ["Asia/Kuala_Lumpur", "MY"],
  ["Asia/Kuching", "MY"],
]);

/** The emergency numbers for a reader in `timeZone` (the hotlines' time zones): their country's, or none (the server too). */
export function emergencyLinesFor(timeZone?: string): EmergencyLine[] {
  const home = timeZone ? TIME_ZONE_COUNTRY.get(timeZone) : undefined;
  return EMERGENCY_LINES_EN.filter((line) => line.country === home);
}

/**
 * The lines in the order a reader in `timeZone` sees them: their own country's lines first (Singapore, Malaysia), then
 * the directory, then the rest as listed, Korea's line last. With no time zone (the server) the directory leads.
 */
export function hotlinesFor(locale: Locale, timeZone?: string): Hotline[] {
  const home = timeZone ? TIME_ZONE_COUNTRY.get(timeZone) : undefined;
  const rank = (line: Hotline) => (line.country === "KR" ? 3 : home && line.country === home ? 0 : line.number === "" ? 1 : 2);
  return [...HOTLINES[locale]].sort((a, b) => rank(a) - rank(b));
}

const LEADS: Readonly<Record<Locale, string>> = {
  ko: CRISIS_LEAD,
  en: "If things feel very hard right now, please talk to a person before any reading.",
  ja: "とてもつらいときは、占いより先に、人と話してください。",
  "zh-hant": "如果現在真的很難受，請先找人聊聊，再來看解讀。",
};

export const crisisLead = (locale: Locale): string => LEADS[locale];

/**
 * "988 Suicide & Crisis Lifeline (US) 988 · call or text, 24/7": what the FAQ and structured data
 * repeat. Korean comes out exactly as lib/crisis.ts contactLine writes it.
 */
export const hotlineLines = (locale: Locale): string[] =>
  HOTLINES[locale].map((h) => `${h.name} ${h.number || h.url}${h.note ? ` · ${h.note}` : ""}`);
