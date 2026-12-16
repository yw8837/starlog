/**
 * Engine values the English guide articles show, pasted as literals from the scratchpad run of compute.ts (2026-12-15,
 * @starlog/core computeChart, solarTermsOfYear, branchRelations, stemRelations, relationsWithin and lib/birthCard.ts).
 * Nothing here is computed at load time, so the article pages carry no engine code; guideArticlesEn.test.ts recomputes
 * every value with the engine and fails if one of them drifts.
 *
 * Every birth below is fictional: the dates are examples, not real people. All charts are for Seoul (longitude
 * 126.978), wall clock in Korea Standard Time.
 */

/** Element keys as the engine writes them, with the English names (packages/core/src/i18n/data/en.json). */
export const ELEMENT_EN = { 목: "Wood", 화: "Fire", 토: "Earth", 금: "Metal", 수: "Water" } as const;
export type ElementKey = keyof typeof ELEMENT_EN;
export const ELEMENT_ORDER: readonly ElementKey[] = ["목", "화", "토", "금", "수"];

/** The 22 major arcana in number order, as CARDS names them in English. */
export const MAJOR_NAMES_EN: readonly string[] = [
  "The Fool", "The Magician", "The High Priestess", "The Empress", "The Emperor", "The Hierophant", "The Lovers", "The Chariot",
  "Strength", "The Hermit", "Wheel of Fortune", "Justice", "The Hanged Man", "Death", "Temperance", "The Devil", "The Tower",
  "The Star", "The Moon", "The Sun", "Judgement", "The World",
];

// ---- Article 1 and 2: the birth card rule (lib/birthCard.ts) ----

/** Birth card number for each of the 365 days of 2027: card number → days. Cards missing here get no day in 2027. */
export const BIRTH_CARD_2027: ReadonlyArray<readonly [number, number]> = [
  [0, 36], [3, 3], [4, 1], [5, 32], [6, 23], [7, 19], [8, 15], [9, 12], [10, 9], [11, 6], [13, 4], [14, 10], [15, 18], [16, 23],
  [17, 25], [18, 29], [19, 30], [20, 34], [21, 36],
];

/** pairCardOf: card number → its pair card number (10 to 21 only). */
export const PAIR_CARDS: ReadonlyArray<readonly [number, number]> = [
  [10, 1], [11, 2], [12, 3], [13, 4], [14, 5], [15, 6], [16, 7], [17, 8], [18, 9], [19, 10], [20, 2], [21, 3],
];

/** The worked example: fictional birthday 1990-05-15 → card 3. */
export const BIRTH_CARD_EXAMPLE = { year: 1990, month: 5, day: 15, card: 3 } as const;

// ---- Articles 7, 9, 10: the fictional 1990-05-15 12:00 Seoul chart ----

export interface PillarRow {
  pillar: "year" | "month" | "day" | "hour";
  stem: string;
  branch: string;
  /** Ten God of the stem (일간 for the Day Master) and of the branch's main hidden stem, in the engine's Korean keys. */
  stemGod: string;
  branchGod: string;
}

export const EXAMPLE_BIRTH = { year: 1990, month: 5, day: 15, hour: 12, minute: 0 } as const;

export const EXAMPLE_CHART = {
  pillars: [
    { pillar: "year", stem: "庚", branch: "午", stemGod: "비견", branchGod: "정관" },
    { pillar: "month", stem: "辛", branch: "巳", stemGod: "겁재", branchGod: "편관" },
    { pillar: "day", stem: "庚", branch: "辰", stemGod: "일간", branchGod: "편인" },
    { pillar: "hour", stem: "壬", branch: "午", stemGod: "식신", branchGod: "정관" },
  ] as readonly PillarRow[],
  dayMaster: "庚",
  elements: { 목: 0, 화: 3, 토: 1, 금: 3, 수: 1 } as Readonly<Record<ElementKey, number>>,
  /** The clock the day and hour pillars were read on (Seoul longitude correction). */
  correctedLocalTime: "11:27",
  /** The 절 that opened the month pillar, in KST: 立夏 (Start of Summer). */
  monthStartTermKST: "1990-05-06 03:35",
  /** relationsWithin: the one named relation inside the chart. */
  relations: [["자형(自刑)", "午(year)", "午(hour)"]] as ReadonlyArray<readonly string[]>,
} as const;

/** The same fictional date with the hour unknown: six characters. */
export const EXAMPLE_NO_TIME_ELEMENTS: Readonly<Record<ElementKey, number>> = { 목: 0, 화: 2, 토: 1, 금: 3, 수: 0 };

/** A second fictional chart, 1995-08-20 12:00 Seoul (article 10). */
export const EXAMPLE_2_BIRTH = { year: 1995, month: 8, day: 20, hour: 12, minute: 0 } as const;
export const EXAMPLE_2_CHART = {
  pillars: [
    { pillar: "year", stem: "乙", branch: "亥", stemGod: "식신", branchGod: "겁재" },
    { pillar: "month", stem: "甲", branch: "申", stemGod: "상관", branchGod: "정인" },
    { pillar: "day", stem: "癸", branch: "未", stemGod: "일간", branchGod: "편관" },
    { pillar: "hour", stem: "戊", branch: "午", stemGod: "정관", branchGod: "편재" },
  ] as readonly PillarRow[],
  elements: { 목: 2, 화: 1, 토: 2, 금: 1, 수: 2 } as Readonly<Record<ElementKey, number>>,
} as const;

// ---- Article 8: the ten Day Masters ----

/** STEMS with their English names and elements, in order. */
export const DAY_MASTERS: ReadonlyArray<readonly [string, string, ElementKey]> = [
  ["甲", "Yang Wood", "목"], ["乙", "Yin Wood", "목"], ["丙", "Yang Fire", "화"], ["丁", "Yin Fire", "화"], ["戊", "Yang Earth", "토"],
  ["己", "Yin Earth", "토"], ["庚", "Yang Metal", "금"], ["辛", "Yin Metal", "금"], ["壬", "Yang Water", "수"], ["癸", "Yin Water", "수"],
];

/** Day Master of each of the 365 noon charts of 2027 (Seoul): stem → days. */
/** Day stem of 2027-01-01 (noon, Seoul): the five stems from it onward get the 37th day. */
export const JAN_1_2027_DAY_STEM = "庚";

export const DAY_STEM_2027: ReadonlyArray<readonly [string, number]> = [
  ["甲", 37], ["乙", 36], ["丙", 36], ["丁", 36], ["戊", 36], ["己", 36], ["庚", 37], ["辛", 37], ["壬", 37], ["癸", 37],
];

// ---- Article 10: elements missing from the 365 noon charts of 2027 ----

export const MISSING_2027 = { days: 365, any: 273, by: { 목: 123, 화: 0, 토: 3, 금: 106, 수: 122 } as Readonly<Record<ElementKey, number>> } as const;

// ---- Article 11: 2027 ----

export const YEAR_2027 = {
  ganzhi: "丁未",
  /** 입춘 2027 in KST and UTC (solarTermsOfYear; the same minute as KASI's calendar data). */
  lichunKST: "2027-02-04 10:46",
  lichunUTC: "2027-02-04 01:46",
  /** Lunar 2027-01-01 (not a leap month) as a solar date, through the engine (manseryeok, KASI lunar). */
  lunarNewYear: "2027-02-07",
  /** Year pillars of fictional births on 2027-02-04 at 10:00 and 11:30, and on 2027-01-20 at 12:00. */
  before: "丙午",
  after: "丁未",
  january: "丙午",
} as const;

/** Goat years since 1967: year, year pillar, Lichun (KST) that opened it. */
export const GOAT_YEARS: ReadonlyArray<readonly [number, string, string]> = [
  [1967, "丁未", "1967-02-04 21:31"],
  [1979, "己未", "1979-02-04 19:12"],
  [1991, "辛未", "1991-02-04 17:08"],
  [2003, "癸未", "2003-02-04 15:05"],
  [2015, "乙未", "2015-02-04 12:58"],
  [2027, "丁未", "2027-02-04 10:46"],
];

// ---- Article 12: a fictional pair ----

export const PAIR_BIRTHS = {
  a: { year: 1999, month: 10, day: 3, hour: 20, minute: 30 },
  b: { year: 1993, month: 6, day: 11, hour: 7, minute: 20 },
} as const;

export const PAIR_CHARTS = {
  a: {
    pillars: [
      { pillar: "year", stem: "己", branch: "卯", stemGod: "겁재", branchGod: "정관" },
      { pillar: "month", stem: "癸", branch: "酉", stemGod: "정재", branchGod: "상관" },
      { pillar: "day", stem: "戊", branch: "子", stemGod: "일간", branchGod: "정재" },
      { pillar: "hour", stem: "壬", branch: "戌", stemGod: "편재", branchGod: "비견" },
    ] as readonly PillarRow[],
    elements: { 목: 1, 화: 0, 토: 3, 금: 1, 수: 3 } as Readonly<Record<ElementKey, number>>,
  },
  b: {
    pillars: [
      { pillar: "year", stem: "癸", branch: "酉", stemGod: "비견", branchGod: "편인" },
      { pillar: "month", stem: "戊", branch: "午", stemGod: "정관", branchGod: "편재" },
      { pillar: "day", stem: "癸", branch: "亥", stemGod: "일간", branchGod: "겁재" },
      { pillar: "hour", stem: "乙", branch: "卯", stemGod: "식신", branchGod: "식신" },
    ] as readonly PillarRow[],
    elements: { 목: 2, 화: 1, 토: 1, 금: 1, 수: 3 } as Readonly<Record<ElementKey, number>>,
  },
} as const;

/** The engine's relation names (lib relations.ts, Korean) in English. */
export const RELATION_EN: Readonly<Record<string, string>> = {
  "육합(六合)": "Six Combination (六合)",
  "충(沖)": "Clash (沖)",
  "해(害)": "Harm (害)",
  "파(破)": "Break (破)",
  "형(刑)": "Punishment (刑)",
  "자형(自刑)": "Self-punishment (自刑)",
  "같은 글자": "Same character",
  "반합(半合, 나무 기운)": "Half combination toward Wood (半合)",
  "반합(半合, 불 기운)": "Half combination toward Fire (半合)",
  "반합(半合, 흙 기운)": "Half combination toward Earth (半合)",
  "반합(半合, 쇠 기운)": "Half combination toward Metal (半合)",
  "반합(半合, 물 기운)": "Half combination toward Water (半合)",
  "천간합(天干合)": "Stem combination (天干合)",
  "천간충(天干沖)": "Stem clash (天干沖)",
};

/**
 * Every named relation between a character of chart A and one of chart B (branchRelations and stemRelations, each pair
 * of pillars, A's pillar first): relation in English, A's character and pillar, B's character and pillar.
 */
export const PAIR_RELATIONS: ReadonlyArray<readonly [string, string, string]> = [
  ["Clash (沖)", "卯 (year)", "酉 (year)"],
  ["Break (破)", "卯 (year)", "午 (month)"],
  ["Half combination toward Wood (半合)", "卯 (year)", "亥 (day)"],
  ["Same character", "卯 (year)", "卯 (hour)"],
  ["Same character", "酉 (month)", "酉 (year)"],
  ["Same character", "癸 (month)", "癸 (year)"],
  ["Stem combination (天干合)", "癸 (month)", "戊 (month)"],
  ["Same character", "癸 (month)", "癸 (day)"],
  ["Clash (沖)", "酉 (month)", "卯 (hour)"],
  ["Break (破)", "子 (day)", "酉 (year)"],
  ["Stem combination (天干合)", "戊 (day)", "癸 (year)"],
  ["Clash (沖)", "子 (day)", "午 (month)"],
  ["Same character", "戊 (day)", "戊 (month)"],
  ["Stem combination (天干合)", "戊 (day)", "癸 (day)"],
  ["Punishment (刑)", "子 (day)", "卯 (hour)"],
  ["Harm (害)", "戌 (hour)", "酉 (year)"],
  ["Half combination toward Fire (半合)", "戌 (hour)", "午 (month)"],
  ["Six Combination (六合)", "戌 (hour)", "卯 (hour)"],
];

// ---- Shared English labels ----

export const STEM_EN: Readonly<Record<string, string>> = Object.fromEntries(DAY_MASTERS.map(([stem, name]) => [stem, name]));
export const BRANCH_EN: Readonly<Record<string, string>> = {
  子: "Rat", 丑: "Ox", 寅: "Tiger", 卯: "Rabbit", 辰: "Dragon", 巳: "Snake", 午: "Horse", 未: "Goat", 申: "Monkey", 酉: "Rooster", 戌: "Dog", 亥: "Pig",
};
/** Ten Gods: plain words first, the term in brackets (content/i18n/style/en.md). */
export const TEN_GOD_EN: Readonly<Record<string, string>> = {
  일간: "Day Master (you)",
  비견: "Peer strength (Companion, 比肩)",
  겁재: "Sharing through rivalry (Rob Wealth, 劫財)",
  식신: "Putting your talents to use (Eating God, 食神)",
  상관: "Expression beyond the rules (Hurting Officer, 傷官)",
  편재: "A wide-ranging money sense (Indirect Wealth, 偏財)",
  정재: "Steady saving and housekeeping (Direct Wealth, 正財)",
  편관: "Pressure and duty from outside (Seven Killings, 偏官)",
  정관: "Rules to keep and a role to fill (Direct Officer, 正官)",
  편인: "Learning you dig into alone (Indirect Resource, 偏印)",
  정인: "Support and learning that hold you up (Direct Resource, 正印)",
};
export const PILLAR_EN = { year: "Year", month: "Month", day: "Day", hour: "Hour" } as const;

/** "庚午" → "庚午 (Yang Metal Horse)". */
export const ganzhiEn = (stem: string, branch: string): string => `${stem}${branch} (${STEM_EN[stem]} ${BRANCH_EN[branch]})`;
/** Element counts as table cells in Wood, Fire, Earth, Metal, Water order. */
export const elementCells = (counts: Readonly<Record<ElementKey, number>>): string[] => ELEMENT_ORDER.map((key) => String(counts[key]));
