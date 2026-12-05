import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_POLICY, computeChart, type SajuChart, type SajuInput, type SajuNoteFact, type SajuPolicy } from "../src/index";
import cases from "./fixtures/korean-text-corpus.cases.json";

/**
 * SajuChart.noteFacts (plan 2026-12-02 R1, 4.3): the facts each DST, era-standard and clock-correction note states, in
 * the notes' order and without any wording, so another locale can say them. The Korean sentences are pinned by
 * saju-korean-text.golden.test.ts; here each fact, read back into that sentence, must give the note exactly.
 */

const LABEL: Record<"LMT" | "LAT" | "FIXED_127_5", string> = { LMT: "경도 보정으로", LAT: "경도·균시차 보정으로", FIXED_127_5: "동경 127.5도 기준으로" };
const DAY = { [-1]: "전날 ", 0: "", 1: "다음 날 " } as const;

/** The note a fact stands for, as the Korean chart says it. */
function sentence(f: SajuNoteFact): string {
  switch (f.code) {
    case "DST_SHIFT": return `서머타임 기간이라 ${f.minutes % 60 === 0 ? `${f.minutes / 60}시간` : `${f.minutes}분`} 빼서 계산했어요.`;
    case "ERA_STANDARD": return `당시 표준시(UTC+${Math.floor(f.standardOffsetMinutes / 60)}:${String(f.standardOffsetMinutes % 60).padStart(2, "0")}) 기준으로 계산했어요.`;
    case "CLOCK_SHIFT":
      return `${LABEL[f.clock]} 시각을 ${f.approximate ? "약 " : ""}${Math.abs(f.minutes)}분 ${f.minutes < 0 ? "앞당겨" : "늦춰"}(보정 시각 ${DAY[f.dayOffset]}${f.correctedLocalTime}) 계산했어요.`;
  }
}

const HANGUL = /[가-힣ㄱ-ㆎ]/;

/** Known time: every note is a fact's. Time unknown: the notes are about the missing hour, and there is no fact. */
function expectFactsSayTheNotes(c: SajuChart, label: string) {
  expect(c.noteFacts, label).toBeDefined();
  expect(JSON.stringify(c.noteFacts), label).not.toMatch(HANGUL);
  if (c.input.time) expect(c.noteFacts!.map(sentence), label).toEqual(c.notes);
  else expect(c.noteFacts, label).toEqual([]);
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
const at = (ymd: string, hm: string | null, place: SajuInput["place"] = seoul): SajuInput => {
  const [year, month, day] = ymd.split("-").map(Number) as [number, number, number];
  const [hour, minute] = hm ? (hm.split(":").map(Number) as [number, number]) : [0, 0];
  return { calendar: "solar", year, month, day, time: hm ? { hour, minute } : null, gender: "female", place };
};

describe("noteFacts of Korean births", () => {
  it("over the cases.json corpus and every profile, say exactly what the notes say, with no Korean in them", () => {
    const seen = new Set<string>();
    for (const k of cases as Case[]) {
      for (const [name, policy] of Object.entries(PROFILES)) {
        const c = computeChart(inputOf(k), policy);
        expectFactsSayTheNotes(c, `${k.id} ${name}`);
        for (const f of c.noteFacts!) {
          seen.add(f.code === "CLOCK_SHIFT" ? `${f.code} ${f.clock} ${Math.sign(f.minutes)} ${f.dayOffset} ${f.approximate}` : f.code);
        }
      }
    }
    // every fact and every branch of the clock sentence occurs in the corpus
    expect([...seen].sort()).toEqual([
      "CLOCK_SHIFT FIXED_127_5 -1 -1 false", "CLOCK_SHIFT FIXED_127_5 -1 0 false",
      "CLOCK_SHIFT LAT -1 -1 true", "CLOCK_SHIFT LAT -1 0 true", "CLOCK_SHIFT LAT 1 0 true",
      "CLOCK_SHIFT LMT -1 -1 true", "CLOCK_SHIFT LMT -1 0 true", "CLOCK_SHIFT LMT 1 0 true",
      "DST_SHIFT", "ERA_STANDARD",
    ]);
  });

  it("DST and a corrected clock on the previous day (1988-05-10 01:30, 서울)", () => {
    const c = computeChart(at("1988-05-10", "01:30"));
    expect(c.noteFacts).toEqual([
      { code: "DST_SHIFT", minutes: 60 },
      { code: "CLOCK_SHIFT", clock: "LMT", minutes: -32, approximate: true, correctedLocalTime: "23:57", dayOffset: -1 },
    ]);
  });

  it("the UTC+8:30 era (1958-01-15 00:50, 서울)", () => {
    expect(computeChart(at("1958-01-15", "00:50")).noteFacts).toEqual([
      { code: "ERA_STANDARD", standardOffsetMinutes: 510 },
      { code: "CLOCK_SHIFT", clock: "LMT", minutes: -2, approximate: true, correctedLocalTime: "00:47", dayOffset: 0 },
    ]);
  });

  it("whole minutes are not approximate (FIXED_127_5, 1990-01-01 12:00)", () => {
    expect(computeChart(at("1990-01-01", "12:00"), { ...DEFAULT_POLICY, clock: "FIXED_127_5" }).noteFacts).toEqual([
      { code: "CLOCK_SHIFT", clock: "FIXED_127_5", minutes: -30, approximate: false, correctedLocalTime: "11:30", dayOffset: 0 },
    ]);
  });

  it("none for an unknown time, before 1908, or a clock without a correction (ERA_STANDARD, WALL)", () => {
    expect(computeChart(at("1990-01-01", null)).noteFacts).toEqual([]);
    expect(computeChart(at("1900-01-01", "12:00")).noteFacts).toEqual([]);
    expect(computeChart(at("1990-01-01", "12:00"), { ...DEFAULT_POLICY, clock: "ERA_STANDARD" }).noteFacts).toEqual([]);
    expect(computeChart(at("1990-01-01", "12:00"), PROFILES.R).noteFacts).toEqual([]);
  });

  it("a lunar date only the leap month has (1952 5/30) keeps the leap chart's facts (its first note, the leap one, has none)", () => {
    const c = computeChart({ ...at("2000-01-01", "12:00"), calendar: "lunar", year: 1952, month: 5, day: 30, isLeapMonth: "unknown" });
    const leap = computeChart({ ...at("2000-01-01", "12:00"), calendar: "lunar", year: 1952, month: 5, day: 30, isLeapMonth: true });
    expect(c.notes[0]).toBe("음력 1952년 5월 30일은 윤달에만 있는 날이라 윤달로 계산했어요.");
    expect(c.notes.slice(1)).toEqual(leap.notes);
    expect(c.noteFacts).toEqual(leap.noteFacts);
    expect(c.noteFacts!.map(sentence)).toEqual(c.notes.slice(1));
  });
});

// Longitudes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), as in saju-abroad.test.ts.
const singapore = { name: "Singapore", longitude: 103.852, timeZone: "Asia/Singapore" };
const kualaLumpur = { name: "Kuala Lumpur", longitude: 101.694, timeZone: "Asia/Kuala_Lumpur" };
const kuching = { name: "Kuching", longitude: 110.345, timeZone: "Asia/Kuching" };

describe("noteFacts of births in Singapore and Malaysia", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("the clock correction: Singapore 1975 (UTC+7:30), Kuala Lumpur 1990 (UTC+8), and a Singapore clock on the previous day", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    // 11:25:24.48 against the 12:00 standard clock: 34.592 min earlier
    expect(computeChart(at("1975-06-15", "12:00", singapore)).noteFacts).toEqual([
      { code: "CLOCK_SHIFT", clock: "LMT", minutes: -35, approximate: true, correctedLocalTime: "11:25", dayOffset: 0 },
    ]);
    // 10:46:46.56 against 12:00: 73.224 min earlier
    expect(computeChart(at("1990-06-15", "12:00", kualaLumpur)).noteFacts).toEqual([
      { code: "CLOCK_SHIFT", clock: "LMT", minutes: -73, approximate: true, correctedLocalTime: "10:46", dayOffset: 0 },
    ]);
    // 00:30 at UTC+8 is 16:30 UTC the day before; + 6:55:24.48 is 23:25:24.48 on 06-14, 64.592 min before 00:30
    expect(computeChart(at("1990-06-15", "00:30", singapore)).noteFacts).toEqual([
      { code: "CLOCK_SHIFT", clock: "LMT", minutes: -65, approximate: true, correctedLocalTime: "23:25", dayOffset: -1 },
    ]);
  });

  it("Kuching's 1938 +08:20 summer: 20 minutes of summer time, then the clock correction", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    // 15:00 at UTC+8:20 is 06:40 UTC: 14:40 standard, 14:01:22.8 corrected (38.62 min earlier)
    expect(computeChart(at("1938-10-01", "15:00", kuching)).noteFacts).toEqual([
      { code: "DST_SHIFT", minutes: 20 },
      { code: "CLOCK_SHIFT", clock: "LMT", minutes: -39, approximate: true, correctedLocalTime: "14:01", dayOffset: 0 },
    ]);
  });

  it("say exactly what the notes say across the zones' offset changes, with no Korean in them; none when the time is unknown", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    const births: [string, string | null, SajuInput["place"]][] = [
      ["1938-10-01", "15:00", kuching], ["1938-06-01", "15:00", kuching], ["1975-06-15", "12:00", singapore], ["1990-06-15", "00:30", singapore],
      ["1941-10-01", "12:00", singapore], ["1942-07-01", "12:00", singapore], ["1945-10-01", "12:00", singapore], ["1982-01-01", "00:10", singapore],
      ["1990-06-15", "12:00", kualaLumpur], ["1990-06-15", "23:50", kualaLumpur], ["1975-06-15", null, singapore], ["1938-10-01", null, kuching],
    ];
    for (const [ymd, hm, place] of births) expectFactsSayTheNotes(computeChart(at(ymd, hm, place)), `${place.name} ${ymd} ${hm}`);
  });
});
