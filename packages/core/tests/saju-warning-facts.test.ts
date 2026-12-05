import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_POLICY, computeChart, zoneWallClockInstants, type SajuChart, type SajuInput, type SajuPolicy, type SajuWarningFact } from "../src/index";
import cases from "./fixtures/korean-text-corpus.cases.json";

/**
 * SajuChart.warningFacts (plan 2026-12-02 R1, 4.3): one fact per warning, same order (index i describes warnings[i]),
 * holding the values its Korean message is built from, so another locale can say them. The Korean messages are
 * rendered from these facts and pinned by saju-korean-text.golden.test.ts and saju.test.ts; here the facts themselves
 * are checked against values worked out by hand. The warning codes of the births abroad (the last block) were first
 * observed from a run at cdeddfac, then recomputed by hand in review on 2026-12-05.
 *
 * Seoul (126.98°E) in the comments: 126.98 × 4 min = 507.92 min = UTC+8:27:55.2, so its local mean time (the default
 * clock, LMT) reads KST (UTC+9) minus 32 min 4.8 s.
 */

const HANGUL = /[가-힣ㄱ-ㆎ]/;

/** The chart's warning facts (those of `code` when given), after checking one per warning with the same code at the same index. */
function factsOf(c: SajuChart, code?: SajuWarningFact["code"]): SajuWarningFact[] {
  expect(c.warningFacts?.map(f => f.code)).toEqual(c.warnings.map(w => w.code));
  return code ? c.warningFacts!.filter(f => f.code === code) : c.warningFacts!;
}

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

describe("warningFacts over the cases.json corpus", () => {
  it("one per warning under every profile, the same code at the same index, with no Korean in them", () => {
    const seen = new Set<string>();
    for (const k of cases as Case[]) {
      for (const [name, policy] of Object.entries(PROFILES)) {
        const c = computeChart(inputOf(k), policy);
        const label = `${k.id} ${name}`;
        expect(c.warningFacts, label).toBeDefined();
        expect(c.warningFacts!.length, label).toBe(c.warnings.length);
        expect(c.warningFacts!.map(f => f.code), label).toEqual(c.warnings.map(w => w.code));
        expect(JSON.stringify(c.warningFacts), label).not.toMatch(HANGUL);
        for (const f of c.warningFacts!) seen.add(f.code);
      }
    }
    // the codes this corpus raises, whose Korean the golden therefore pins (the Korean of the other three, DST_BOUNDARY,
    // LEAP_MONTH_UNKNOWN and PRE_1908, is pinned by saju.test.ts)
    expect([...seen].sort()).toEqual([
      "AMBIGUOUS_CIVIL_TIME", "DAY_BOUNDARY", "DAY_PILLAR_WINDOW", "HOUR_BOUNDARY", "JASI_DAY_PILLAR", "PILLAR_AMBIGUOUS", "TERM_BOUNDARY",
    ]);
  });
});

describe("warningFacts, code by code (Korean births)", () => {
  it("PRE_1908 has no value in its message (1900-01-01 12:00, before standard time began on 1908-04-01)", () => {
    expect(factsOf(computeChart(at("1900-01-01", "12:00")))).toEqual([{ code: "PRE_1908" }]);
  });

  it("AMBIGUOUS_CIVIL_TIME says whether the earlier reading, the one computed, is summer time", () => {
    // 1988-10-09: DST ended at 03:00 KDT (UTC+10) → 02:00 KST, so 02:30 happened twice; the earlier is KDT:
    // 02:30 − 10 h = 16:30Z on 10-08, offset 600 ≠ standard 540 → summer time
    expect(factsOf(computeChart(at("1988-10-09", "02:30")), "AMBIGUOUS_CIVIL_TIME")).toEqual([{ code: "AMBIGUOUS_CIVIL_TIME", dst: true }]);
    // 1954-03-21 00:00 (UTC+9) became 03-20 23:30 (UTC+8:30), a standard-time change: 23:45 happened twice; the
    // earlier is UTC+9 (14:45Z), offset 540 = standard 540 → not summer time
    expect(factsOf(computeChart(at("1954-03-20", "23:45")), "AMBIGUOUS_CIVIL_TIME")).toEqual([{ code: "AMBIGUOUS_CIVIL_TIME", dst: false }]);
  });

  it("DST_BOUNDARY: the year, which edge, whether KASI's table reads summer time, the hour its summer time starts, the other pillars", () => {
    // 1955 (standard UTC+8:30, DST UTC+9:30), KASI ends DST at 01:00, tzdata at 00:00 (span [09-09 00:00, 01:00), kasiDst).
    // tzdata: 00:30 at +8:30 = 16:00Z → LMT (+8:27:55.2) 00:27:55 on 09-09 (癸酉 day, 子 hour 壬子);
    // KASI: +9:30 = 15:00Z → 23:27:55 on 09-08 (壬申 day, late 子 hour, also 壬子): only the day differs
    expect(factsOf(computeChart(at("1955-09-09", "00:30")), "DST_BOUNDARY")).toEqual([
      { code: "DST_BOUNDARY", year: 1955, edge: "end", kasiDst: true, kasiDstStartHour: null, pillars: { day: ["壬申"] } },
    ]);
    // 1948 (standard UTC+9): KASI starts DST at 05-31 23:00 ("1948-05-31T23:00" → hour 23), tzdata at 24:00.
    // tzdata: 23:45 at +9 → 23:12:55 (子 hour); KASI subtracts the hour: 22:45 → 22:12:55, 亥 hour of 丙辰 day = 己亥
    expect(factsOf(computeChart(at("1948-05-31", "23:45")), "DST_BOUNDARY")).toEqual([
      { code: "DST_BOUNDARY", year: 1948, edge: "start", kasiDst: true, kasiDstStartHour: 23, pillars: { hour: ["己亥"] } },
    ]);
    // 1951: tzdata starts DST 23 hours before KASI (span [05-06 00:00, 23:00), not kasiDst).
    // tzdata: 12:00 at +10 = 02:00Z → 10:27:55 (巳 hour); KASI: +9 = 03:00Z → 11:27:55, 午 hour of 丙午 day = 甲午
    expect(factsOf(computeChart(at("1951-05-06", "12:00")), "DST_BOUNDARY")).toEqual([
      { code: "DST_BOUNDARY", year: 1951, edge: "start", kasiDst: false, kasiDstStartHour: null, pillars: { hour: ["甲午"] } },
    ]);
  });

  it("TERM_BOUNDARY: the term (index 2 = 입춘), its month, day and time on the birthplace's clock, the window in seconds", () => {
    // 입춘 2024 is 02-04 08:27Z = 17:27 KST; 17:26 is 60 s before it, inside DEFAULT_POLICY's 120 s window
    expect(factsOf(computeChart(at("2024-02-04", "17:26")), "TERM_BOUNDARY")).toEqual([
      { code: "TERM_BOUNDARY", termIndex: 2, month: 2, day: 4, localTime: "17:27", windowSeconds: 120 },
    ]);
  });

  it("HOUR_BOUNDARY: the corrected clock, the boundary hour, whole minutes to it, which side, the other pillars, the next day's 일주 into the 23:00 hour", () => {
    // 128.5°E: 07:30 − 26 min = 07:04, 4 minutes after the 07:00 boundary; a few minutes earlier is 卯 hour 己卯
    expect(factsOf(computeChart(at("1995-03-15", "07:30", gyeongbuk)))).toEqual([
      { code: "HOUR_BOUNDARY", correctedLocalTime: "07:04", boundaryHour: 7, minutes: 4, side: "after", pillars: { hour: ["己卯"] }, nextDayPillar: null },
    ]);
    // 07:26 − 26 min = 07:00 exactly: 0 whole minutes (the "1분 안쪽" case)
    expect(factsOf(computeChart(at("1995-03-15", "07:26", gyeongbuk)))).toEqual([
      { code: "HOUR_BOUNDARY", correctedLocalTime: "07:00", boundaryHour: 7, minutes: 0, side: "after", pillars: { hour: ["己卯"] }, nextDayPillar: null },
    ]);
    // 23:21 − 26 min = 22:55, 5 minutes before 23:00; a few minutes later is 子 hour on 丙午's stem (戊子), and calendars
    // that change the day at 23:00 show 1995-03-16's 丙午
    expect(factsOf(computeChart(at("1995-03-15", "23:21", gyeongbuk)))).toEqual([
      { code: "HOUR_BOUNDARY", correctedLocalTime: "22:55", boundaryHour: 23, minutes: 5, side: "before", pillars: { hour: ["戊子"] }, nextDayPillar: "丙午" },
    ]);
  });

  it("JASI_DAY_PILLAR: the corrected clock, the next day's 일주, and the 23:00 or midnight boundary when within the window", () => {
    // 128.5°E: 23:30 − 26 min = 23:04, 4 minutes after 23:00; a few minutes earlier is 亥 hour 丁亥
    expect(factsOf(computeChart(at("1995-03-15", "23:30", gyeongbuk)))).toEqual([
      { code: "JASI_DAY_PILLAR", correctedLocalTime: "23:04", nextDayPillar: "丙午", hourBoundary: { minutes: 4, pillars: { hour: ["丁亥"] } }, midnight: null },
    ]);
    // Seoul: 00:28 − 32:04.8 = 23:55:55.2 on 05-14 (壬申), shown 23:55, 5 minutes before midnight; 05-15 is 癸酉
    expect(factsOf(computeChart(at("2000-05-15", "00:28")))).toEqual([
      { code: "JASI_DAY_PILLAR", correctedLocalTime: "23:55", nextDayPillar: "癸酉", hourBoundary: null, midnight: { minutes: 5, pillars: { day: ["癸酉"] } } },
    ]);
    // Seoul: 00:10 − 32:04.8 = 23:37:55.2 on 09-29 (丙午), 37 and 22 minutes from the boundaries: neither; 09-30 is 丁未
    expect(factsOf(computeChart(at("2026-09-30", "00:10")))).toEqual([
      { code: "JASI_DAY_PILLAR", correctedLocalTime: "23:37", nextDayPillar: "丁未", hourBoundary: null, midnight: null },
    ]);
  });

  it("DAY_BOUNDARY: the corrected clock, whole minutes after midnight, the other pillars", () => {
    // Seoul: 00:37 − 32:04.8 = 00:04:55.2 → 4 minutes; a few minutes earlier is 05-14's 壬申
    expect(factsOf(computeChart(at("2000-05-15", "00:37")))).toEqual([
      { code: "DAY_BOUNDARY", correctedLocalTime: "00:04", minutes: 4, pillars: { day: ["壬申"] } },
    ]);
    // 00:33 − 32:04.8 = 00:00:55.2 → 0 whole minutes
    expect(factsOf(computeChart(at("2000-05-15", "00:33")))).toEqual([
      { code: "DAY_BOUNDARY", correctedLocalTime: "00:00", minutes: 0, pillars: { day: ["壬申"] } },
    ]);
  });

  it("PILLAR_AMBIGUOUS (time unknown on 입춘 day): the pillar, its two candidates, the civil time it switches", () => {
    // 입춘 2024-02-04 17:27 KST: before it 癸卯 year / 乙丑 month, from it 甲辰 / 丙寅. The day pillar is 戊戌; its
    // start window: 00:32 − 32:04.8 = 23:59:55 the day before, 00:33 → 00:00:55, so 00:00–00:32 reads 丁酉 (戊戌 − 1)
    expect(factsOf(computeChart(at("2024-02-04", null)))).toEqual([
      { code: "PILLAR_AMBIGUOUS", pillar: "year", before: "癸卯", after: "甲辰", switchesAt: "17:27" },
      { code: "PILLAR_AMBIGUOUS", pillar: "month", before: "乙丑", after: "丙寅", switchesAt: "17:27" },
      { code: "DAY_PILLAR_WINDOW", dayOffset: -1, from: "00:00", to: "00:32", dayPillar: "丁酉" },
    ]);
  });

  it("DAY_PILLAR_WINDOW: which neighbouring day, the civil-clock window, that day's pillar", () => {
    // D: 00:00–00:32 reads the day before (as above); 1990-01-01 is 丙寅, so 乙丑
    expect(factsOf(computeChart(at("1990-01-01", null)))).toEqual([
      { code: "DAY_PILLAR_WINDOW", dayOffset: -1, from: "00:00", to: "00:32", dayPillar: "乙丑" },
    ]);
    // DU: 23:33 − 32:04.8 = 23:00:55 is in the 23:00 hour, the next day (丁卯); 23:32 → 22:59:55 is not
    expect(factsOf(computeChart(at("1990-01-01", null), PROFILES.DU))).toEqual([
      { code: "DAY_PILLAR_WINDOW", dayOffset: 1, from: "23:33", to: "23:59", dayPillar: "丁卯" },
    ]);
  });

  it("LEAP_MONTH_UNKNOWN: the lunar year and month, the 윤달's solar date and pillars; then the 평달 chart's facts", () => {
    // 2023 has 윤2월: 윤2-15 is 2023-04-05 (G11: 癸卯 丙辰 癸巳 戊午), 2-15 is 03-06; month and day differ
    const c = computeChart(lunar(2023, 2, 15, "unknown", "12:00"));
    expect(factsOf(c)[0]).toEqual({ code: "LEAP_MONTH_UNKNOWN", lunarYear: 2023, lunarMonth: 2, leapSolarDate: "2023-04-05", pillars: { month: ["丙辰"], day: ["癸巳"] } });
    expect(c.warningFacts!.slice(1)).toEqual(computeChart(lunar(2023, 2, 15, false, "12:00")).warningFacts);
    // 2033 윤11-20 is 2034-01-10, in the next solar year
    expect(factsOf(computeChart(lunar(2033, 11, 20, "unknown")), "LEAP_MONTH_UNKNOWN")).toEqual([
      { code: "LEAP_MONTH_UNKNOWN", lunarYear: 2033, lunarMonth: 11, leapSolarDate: "2034-01-10", pillars: { month: ["乙丑"], day: ["丙寅"] } },
    ]);
    // a day only the 윤달 has (1952 5/30) is the 윤달 chart, facts included
    expect(computeChart(lunar(1952, 5, 30, "unknown")).warningFacts).toEqual(computeChart(lunar(1952, 5, 30, true)).warningFacts);
  });
});

// Longitudes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), as in saju-abroad.test.ts.
const singapore = { name: "Singapore", longitude: 103.852, timeZone: "Asia/Singapore" };
const kualaLumpur = { name: "Kuala Lumpur", longitude: 101.694, timeZone: "Asia/Kuala_Lumpur" };
const kuching = { name: "Kuching", longitude: 110.345, timeZone: "Asia/Kuching" };

describe("warningFacts of births in Singapore and Malaysia", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("TERM_BOUNDARY gives the term's time on Singapore's clock", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    // 입춘 2024 at 08:27Z is 16:27 at UTC+8; a 16:27 birth is at the term itself
    expect(factsOf(computeChart(at("2024-02-04", "16:27", singapore)), "TERM_BOUNDARY")).toEqual([
      { code: "TERM_BOUNDARY", termIndex: 2, month: 2, day: 4, localTime: "16:27", windowSeconds: 120 },
    ]);
  });

  it("one per warning, same code at the same index, with no Korean in them, across the zones' offset changes", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    // Singapore set its clock back on 1945-09-11 at 15:00Z (09-12 00:00 at UTC+9 became 09-11 22:30 at UTC+7:30),
    // so 23:00 that evening happened twice: 14:00Z and 15:30Z
    expect(zoneWallClockInstants(Date.UTC(1945, 8, 11, 23, 0), "Asia/Singapore").map(r => new Date(r.instantMs).toISOString()))
      .toEqual(["1945-09-11T14:00:00.000Z", "1945-09-11T15:30:00.000Z"]);
    // The chart takes the earlier, at UTC+9. Its standard offset is also UTC+9 (zones.ts standardOffsetMinutes, from
    // PINNED_STANDARDS: the occupation's +09:00 ran from 1942-02-16 to this 15:00Z, over three years, so it is standard
    // time, not summer time), so that reading is not summer time
    const twice = computeChart(at("1945-09-11", "23:00", singapore));
    expect(twice.instantUTC).toBe("1945-09-11T14:00:00.000Z");
    expect(factsOf(twice, "AMBIGUOUS_CIVIL_TIME")).toEqual([{ code: "AMBIGUOUS_CIVIL_TIME", dst: false }]);
    // The expected codes were first observed from a run at cdeddfac, then recomputed by hand in review on 2026-12-05.
    const births: [string, string | null, SajuInput["place"], SajuWarningFact["code"][]][] = [
      ["1938-10-01", "15:00", kuching, []], ["1938-06-01", "15:00", kuching, []], ["1975-06-15", "12:00", singapore, []],
      ["1990-06-15", "00:30", singapore, ["JASI_DAY_PILLAR"]], ["1941-10-01", "12:00", singapore, []], ["1942-07-01", "12:00", singapore, []],
      ["1945-10-01", "12:00", singapore, []], ["1982-01-01", "00:10", singapore, ["JASI_DAY_PILLAR"]], ["1990-06-15", "12:00", kualaLumpur, []],
      ["1990-06-15", "23:50", kualaLumpur, []], ["1975-06-15", null, singapore, ["DAY_PILLAR_WINDOW"]], ["1938-10-01", null, kuching, ["DAY_PILLAR_WINDOW"]],
      ["2024-02-04", null, singapore, ["PILLAR_AMBIGUOUS", "PILLAR_AMBIGUOUS", "DAY_PILLAR_WINDOW"]], ["2024-02-04", "16:27", singapore, ["TERM_BOUNDARY"]],
      ["1945-09-11", "23:00", singapore, ["AMBIGUOUS_CIVIL_TIME", "HOUR_BOUNDARY"]],
    ];
    for (const [ymd, hm, place, codes] of births) {
      const c = computeChart(at(ymd, hm, place));
      factsOf(c);
      expect(c.warnings.map(w => w.code), `${place.name} ${ymd} ${hm}`).toEqual(codes);
      expect(JSON.stringify(c.warningFacts), `${place.name} ${ymd} ${hm}`).not.toMatch(HANGUL);
    }
  });
});
