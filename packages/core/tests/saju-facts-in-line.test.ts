import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  DEFAULT_POLICY, computeChart, type SajuAnyNoteFact, type SajuInput, type SajuNoteFact, type SajuPolicy, type SajuWarningFact,
} from "../src/index";
import cases from "./fixtures/korean-text-corpus.cases.json";

/**
 * The 8th review's fact bugs (plan 2026-12-02, notes before Stage 5), which 5.2 needs fixed to word a chart from its facts:
 * - every note has a fact at its index: `allNoteFacts[i]` is what `notes[i]` states, the missing-hour and leap-only notes
 *   included (`noteFacts` keeps only the correction facts, as before);
 * - a warning and its fact share no object (`pillars` was the same object in both);
 * - a computed chart always has its facts, so the 윤달 '모름' chart can never put one fact against all its warnings.
 * The Korean each fact stands for is worked out here from the fact alone; the notes themselves are pinned by
 * saju-korean-text.golden.test.ts.
 */

const HANGUL = /[가-힣ㄱ-ㆎ]/;
const LABEL: Record<"LMT" | "LAT" | "FIXED_127_5", string> = { LMT: "경도 보정으로", LAT: "경도·균시차 보정으로", FIXED_127_5: "동경 127.5도 기준으로" };
const DAY = { [-1]: "전날 ", 0: "", 1: "다음 날 " } as const;

/** The note a fact stands for, as the Korean chart says it. */
function sentence(f: SajuAnyNoteFact): string {
  switch (f.code) {
    case "DST_SHIFT": return `서머타임 기간이라 ${f.minutes % 60 === 0 ? `${f.minutes / 60}시간` : `${f.minutes}분`} 빼서 계산했어요.`;
    case "ERA_STANDARD": return `당시 표준시(UTC+${Math.floor(f.standardOffsetMinutes / 60)}:${String(f.standardOffsetMinutes % 60).padStart(2, "0")}) 기준으로 계산했어요.`;
    case "CLOCK_SHIFT":
      return `${LABEL[f.clock]} 시각을 ${f.approximate ? "약 " : ""}${Math.abs(f.minutes)}분 ${f.minutes < 0 ? "앞당겨" : "늦춰"}(보정 시각 ${DAY[f.dayOffset]}${f.correctedLocalTime}) 계산했어요.`;
    case "TIME_UNKNOWN": return "태어난 시를 몰라 시주를 비웠어요. 시주가 다루는 해석은 하지 않아요.";
    case "DAY_PILLAR_BY_DATE":
      return `태어난 시를 몰라 일주는 날짜 기준으로 봤어요. ${f.windows
        .map(w => (w.dayOffset < 0 ? `${w.from}~${w.to} 사이에 태어났다면 일주가 전날로 바뀔 수 있어요.` : `${w.from} 이후에 태어났다면 일주가 다음 날로 바뀔 수 있어요.`))
        .join(" ")}`;
    case "LEAP_MONTH_ONLY": return `음력 ${f.lunarYear}년 ${f.lunarMonth}월 ${f.lunarDay}일은 윤달에만 있는 날이라 윤달로 계산했어요.`;
  }
}

const CORRECTION_CODES: readonly string[] = ["DST_SHIFT", "ERA_STANDARD", "CLOCK_SHIFT"] satisfies SajuNoteFact["code"][];

/** Every object and array reachable from `value`. */
function objectsIn(value: unknown, out = new Set<object>()): Set<object> {
  if (value !== null && typeof value === "object" && !out.has(value)) {
    out.add(value);
    for (const v of Object.values(value)) objectsIn(v, out);
  }
  return out;
}

/** No object or array reachable from `a` is reachable from `b`. */
function expectNothingShared(a: unknown, b: unknown, label: string) {
  const inB = objectsIn(b);
  expect([...objectsIn(a)].filter(o => inB.has(o)), label).toEqual([]);
}

type Chart = ReturnType<typeof computeChart>;

/** Notes, warnings and their facts line up index by index, with no Korean in the facts and no object shared. */
function expectInLine(c: Chart, label: string) {
  expect(c.allNoteFacts.map(sentence), label).toEqual(c.notes);
  expect(c.allNoteFacts.filter(f => CORRECTION_CODES.includes(f.code)), label).toEqual(c.noteFacts);
  expect(c.warningFacts.map(f => f.code), label).toEqual(c.warnings.map(w => w.code));
  expect(JSON.stringify([c.allNoteFacts, c.warningFacts]), label).not.toMatch(HANGUL);
  expectNothingShared(c.warnings, c.warningFacts, label);
  expectNothingShared(c.noteFacts, c.allNoteFacts, label);
}

/** "DAY_PILLAR_BY_DATE -1 1" for a fact with both windows; the code for the others. */
const shape = (f: SajuAnyNoteFact) => (f.code === "DAY_PILLAR_BY_DATE" ? `${f.code} ${f.windows.map(w => w.dayOffset).join(" ")}` : f.code);

const PROFILES = {
  D: DEFAULT_POLICY,
  DU: { ...DEFAULT_POLICY, jasi: "DAY_CHANGES_AT_23" },
  DL: { ...DEFAULT_POLICY, clock: "LAT" },
  ES: { ...DEFAULT_POLICY, clock: "ERA_STANDARD" },
  FX: { ...DEFAULT_POLICY, clock: "FIXED_127_5" },
  R: { ...DEFAULT_POLICY, clock: "WALL", applyHistoricalDst: false },
} satisfies Record<string, SajuPolicy>;

type Case = Omit<SajuInput, "isLeapMonth"> & { id: string; isLeapMonth?: boolean };
const inputOf = (k: Case): SajuInput => ({
  calendar: k.calendar, year: k.year, month: k.month, day: k.day, time: k.time, gender: k.gender, place: k.place,
  ...(k.calendar === "lunar" ? { isLeapMonth: k.isLeapMonth ?? false } : {}),
});

const seoul = { name: "서울", longitude: 126.98 };
/** 128.5°E: 514 min = UTC+8:34, exactly 26 min behind KST (the P13 tests in saju.test.ts) */
const gyeongbuk = { name: "경북", longitude: 128.5 };
const at = (ymd: string, hm: string | null, place: SajuInput["place"] = seoul): SajuInput => {
  const [year, month, day] = ymd.split("-").map(Number) as [number, number, number];
  const [hour, minute] = hm ? (hm.split(":").map(Number) as [number, number]) : [0, 0];
  return { calendar: "solar", year, month, day, time: hm ? { hour, minute } : null, gender: "female", place };
};
const lunar = (year: number, month: number, day: number, isLeapMonth: boolean | "unknown", hm: string | null = null): SajuInput => ({
  ...at("2000-01-01", hm), calendar: "lunar", year, month, day, isLeapMonth,
});

/**
 * Time unknown and 윤달 cases beside the corpus: 2023 has 윤2월 (평달 chart with LEAP_MONTH_UNKNOWN), 2033 윤11-20 is
 * 2034-01-10, 1952 5/30 exists only in 윤5월 (the leap-only note), 2024-02-04 is 입춘 day.
 */
const EXTRA: [string, SajuInput][] = [
  ["1990-01-01 time unknown", at("1990-01-01", null)], ["2024-02-04 time unknown", at("2024-02-04", null)],
  ["2023 2/15 unknown 12:00", lunar(2023, 2, 15, "unknown", "12:00")], ["2023 2/15 unknown", lunar(2023, 2, 15, "unknown")],
  ["2023 윤2/15", lunar(2023, 2, 15, true)], ["2033 11/20 unknown", lunar(2033, 11, 20, "unknown")],
  ["1952 5/30 unknown 12:00", lunar(1952, 5, 30, "unknown", "12:00")], ["1952 5/30 unknown", lunar(1952, 5, 30, "unknown")],
  ["1952 윤5/30", lunar(1952, 5, 30, true)], ["1988-05-10 01:30", at("1988-05-10", "01:30")], ["1958-01-15 00:50", at("1958-01-15", "00:50")],
];

describe("allNoteFacts: one per note, at the note's index", () => {
  it("over the cases.json corpus (each lunar birth also with 윤달 '모름'), time-unknown and 윤달 cases, under every profile", () => {
    const inputs: [string, SajuInput][] = [];
    for (const k of cases as Case[]) {
      inputs.push([k.id, inputOf(k)]);
      if (k.calendar === "lunar") inputs.push([`${k.id} 윤달 모름`, { ...inputOf(k), isLeapMonth: "unknown" }]);
    }
    inputs.push(...EXTRA);
    expect(inputs).toHaveLength(100 + 10 + EXTRA.length);
    const seen = new Set<string>();
    for (const [id, input] of inputs) {
      for (const [name, policy] of Object.entries(PROFILES)) {
        const c = computeChart(input, policy);
        expectInLine(c, `${id} ${name}`);
        for (const f of c.allNoteFacts) seen.add(shape(f));
      }
    }
    // every kind of note fact occurs, and the day-pillar note with the day before and with the next day
    expect([...seen].sort()).toEqual([
      "CLOCK_SHIFT", "DAY_PILLAR_BY_DATE -1", "DAY_PILLAR_BY_DATE 1", "DST_SHIFT", "ERA_STANDARD", "LEAP_MONTH_ONLY", "TIME_UNKNOWN",
    ]);
  });

  it("time unknown: the empty hour pillar, then the day-pillar windows on the civil clock (none under WALL)", () => {
    // as in saju-warning-facts.test.ts: D reads 00:00–00:32 as the day before, DU reads 23:33–23:59 as the next day
    expect(computeChart(at("1990-01-01", null)).allNoteFacts).toEqual([
      { code: "TIME_UNKNOWN" }, { code: "DAY_PILLAR_BY_DATE", windows: [{ dayOffset: -1, from: "00:00", to: "00:32" }] },
    ]);
    expect(computeChart(at("1990-01-01", null), PROFILES.DU).allNoteFacts).toEqual([
      { code: "TIME_UNKNOWN" }, { code: "DAY_PILLAR_BY_DATE", windows: [{ dayOffset: 1, from: "23:33", to: "23:59" }] },
    ]);
    const wall = computeChart(at("1990-01-01", null), PROFILES.R);
    expect(wall.notes).toEqual(["태어난 시를 몰라 시주를 비웠어요. 시주가 다루는 해석은 하지 않아요."]);
    expect(wall.allNoteFacts).toEqual([{ code: "TIME_UNKNOWN" }]);
  });

  it("a known time: the correction facts, as noteFacts has them", () => {
    const c = computeChart(at("1988-05-10", "01:30"));
    expect(c.allNoteFacts).toEqual([
      { code: "DST_SHIFT", minutes: 60 },
      { code: "CLOCK_SHIFT", clock: "LMT", minutes: -32, approximate: true, correctedLocalTime: "23:57", dayOffset: -1 },
    ]);
    expect(c.allNoteFacts).toEqual(c.noteFacts);
  });

  it("a lunar date only the 윤달 has (1952 5/30): the leap-only fact first, then the 윤달 chart's", () => {
    const c = computeChart(lunar(1952, 5, 30, "unknown", "12:00"));
    const leap = computeChart(lunar(1952, 5, 30, true, "12:00"));
    expect(c.allNoteFacts).toEqual([{ code: "LEAP_MONTH_ONLY", lunarYear: 1952, lunarMonth: 5, lunarDay: 30 }, ...leap.allNoteFacts]);
    expect(c.noteFacts).toEqual(leap.noteFacts);
    expect(computeChart(lunar(1952, 5, 30, "unknown")).allNoteFacts).toEqual([
      { code: "LEAP_MONTH_ONLY", lunarYear: 1952, lunarMonth: 5, lunarDay: 30 }, ...computeChart(lunar(1952, 5, 30, true)).allNoteFacts,
    ]);
  });
});

// Longitudes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), as in saju-abroad.test.ts.
const singapore = { name: "Singapore", longitude: 103.852, timeZone: "Asia/Singapore" };
const kualaLumpur = { name: "Kuala Lumpur", longitude: 101.694, timeZone: "Asia/Kuala_Lumpur" };
const kuching = { name: "Kuching", longitude: 110.345, timeZone: "Asia/Kuching" };

describe("allNoteFacts of births in Singapore and Malaysia", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("line up with the notes across the zones' offset changes, the time known or not", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    const births: [string, string | null, SajuInput["place"]][] = [
      ["1938-10-01", "15:00", kuching], ["1938-06-01", "15:00", kuching], ["1975-06-15", "12:00", singapore], ["1990-06-15", "00:30", singapore],
      ["1941-10-01", "12:00", singapore], ["1942-07-01", "12:00", singapore], ["1945-10-01", "12:00", singapore], ["1982-01-01", "00:10", singapore],
      ["1990-06-15", "12:00", kualaLumpur], ["1990-06-15", "23:50", kualaLumpur], ["1975-06-15", null, singapore], ["1938-10-01", null, kuching],
      ["2024-02-04", null, singapore], ["1945-09-11", "23:00", singapore],
    ];
    for (const [ymd, hm, place] of births) {
      for (const [name, policy] of Object.entries(PROFILES)) expectInLine(computeChart(at(ymd, hm, place), policy), `${place.name} ${ymd} ${hm} ${name}`);
    }
  });
});

/** Pushes a marker onto every array inside `value` and adds a key to every object in it. */
function scribble(value: unknown): void {
  if (Array.isArray(value)) {
    for (const v of value) scribble(v);
    value.push("甲子");
  } else if (value !== null && typeof value === "object") {
    for (const v of Object.values(value)) scribble(v);
    (value as Record<string, unknown>).scribbled = true;
  }
}

describe("a warning and its fact are separate objects", () => {
  /** One chart for each kind of warning that names pillars. */
  const charts = (): [string, Chart][] => [
    ["HOUR_BOUNDARY", computeChart(at("1995-03-15", "07:30", gyeongbuk))],
    ["DAY_BOUNDARY", computeChart(at("2000-05-15", "00:37"))],
    ["DST_BOUNDARY", computeChart(at("1955-09-09", "00:30"))],
    ["LEAP_MONTH_UNKNOWN", computeChart(lunar(2023, 2, 15, "unknown", "12:00"))],
    ["JASI_DAY_PILLAR", computeChart(at("1995-03-15", "23:30", gyeongbuk))], // within the window after 23:00
    ["JASI_DAY_PILLAR", computeChart(at("2000-05-15", "00:28"))], // within the window before midnight
  ];

  it("changing a warning's pillars leaves its fact as it was", () => {
    for (const [code, c] of charts()) {
      const i = c.warnings.findIndex(w => w.code === code);
      expect(c.warnings[i]?.pillars, code).toBeDefined();
      const fact = structuredClone(c.warningFacts[i]);
      scribble(c.warnings[i]!.pillars);
      expect(c.warningFacts[i], code).toEqual(fact);
    }
  });

  it("changing a fact leaves its warning as it was", () => {
    for (const [code, c] of charts()) {
      const i = c.warningFacts.findIndex(f => f.code === code);
      const warning = structuredClone(c.warnings[i]);
      scribble(c.warningFacts[i]);
      expect(c.warnings[i], code).toEqual(warning);
    }
  });

  it("the same holds between noteFacts and allNoteFacts", () => {
    const c = computeChart(at("1988-05-10", "01:30"));
    const notes = structuredClone(c.allNoteFacts);
    scribble(c.noteFacts);
    expect(c.allNoteFacts).toEqual(notes);
  });
});

describe("a computed chart always has its facts", () => {
  it("computeChart's type says so, so the 윤달 '모름' chart cannot take its warnings from a chart without facts", () => {
    expectTypeOf(computeChart).returns.toHaveProperty("warningFacts").toEqualTypeOf<SajuWarningFact[]>();
    expectTypeOf(computeChart).returns.toHaveProperty("noteFacts").toEqualTypeOf<SajuNoteFact[]>();
    expectTypeOf(computeChart).returns.toHaveProperty("allNoteFacts").toEqualTypeOf<SajuAnyNoteFact[]>();
  });

  it("the 윤달 '모름' chart: LEAP_MONTH_UNKNOWN first, then the 평달 chart's facts, one per warning", () => {
    const c = computeChart(lunar(2023, 2, 15, "unknown", "12:00"));
    const regular = computeChart(lunar(2023, 2, 15, false, "12:00"));
    expect(c.warningFacts.map(f => f.code)).toEqual(["LEAP_MONTH_UNKNOWN", ...regular.warningFacts.map(f => f.code)]);
    expect(c.warningFacts.map(f => f.code)).toEqual(c.warnings.map(w => w.code));
    expect(c.warningFacts.slice(1)).toEqual(regular.warningFacts);
    expect(c.warnings.slice(1)).toEqual(regular.warnings);
  });
});
