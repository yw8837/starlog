import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_POLICY, computeChart, type SajuInput, type SajuNoteFact, type SajuPolicy } from "../src/index";
import { ZONE_TABLES } from "../src/saju/zoneTables";

/**
 * Summer time abroad (plan 2026-12-02, "Before Stage 5"): the pinned tables hold offsets only, so zones.ts reads summer
 * time from the shape of the offset periods. A long change of the zone's own offset (an occupation's Tokyo time, a new
 * standard) is not summer time; a seasonal advance is, by its real number of minutes.
 *
 * Every value below is worked out by hand: wall clock − offset = UTC instant; UTC + longitude × 4 min = the LMT clock
 * (shown "HH:mm", seconds truncated); the clock note's minutes = longitude × 4 − the standard offset, rounded, "약" when
 * it has a fraction. Longitudes as in abroadPlaces.ts (OpenStreetMap, © OpenStreetMap contributors, ODbL 1.0):
 *   Tokyo 139.692° × 4 = 558.768 min = 9:18:46.08   Taipei 121.565° × 4 = 486.26 min = 8:06:15.6
 *   Hong Kong 114.169° × 4 = 456.676 min = 7:36:40.56   Singapore 103.852° × 4 = 415.408 min = 6:55:24.48
 *   Kuala Lumpur 101.694° × 4 = 406.776 min   Kuching 110.345° × 4 = 441.38 min = 7:21:22.8
 */

const tokyo = { name: "Tokyo", longitude: 139.692, timeZone: "Asia/Tokyo" };
const taipei = { name: "Taipei", longitude: 121.565, timeZone: "Asia/Taipei" };
const hongKong = { name: "Hong Kong", longitude: 114.169, timeZone: "Asia/Hong_Kong" };
const singapore = { name: "Singapore", longitude: 103.852, timeZone: "Asia/Singapore" };
const kualaLumpur = { name: "Kuala Lumpur", longitude: 101.694, timeZone: "Asia/Kuala_Lumpur" };
const kuching = { name: "Kuching", longitude: 110.345, timeZone: "Asia/Kuching" };

const at = (ymd: string, hm: string, place: SajuInput["place"]): SajuInput => {
  const [year, month, day] = ymd.split("-").map(Number) as [number, number, number];
  const [hour, minute] = hm.split(":").map(Number) as [number, number];
  return { calendar: "solar", year, month, day, time: { hour, minute }, gender: "female", place };
};

const DST_1H = "서머타임 기간이라 1시간 빼서 계산했어요.";
const lmt = (minutes: number, correctedLocalTime: string): SajuNoteFact =>
  ({ code: "CLOCK_SHIFT", clock: "LMT", minutes, approximate: true, correctedLocalTime, dayOffset: 0 });
const lmtNote = (minutes: number, clock: string) => `경도 보정으로 시각을 약 ${Math.abs(minutes)}분 ${minutes < 0 ? "앞당겨" : "늦춰"}(보정 시각 ${clock}) 계산했어요.`;

describe("summer time and standard time of births abroad", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    // Occupation (tz: 9:00 standard from 1942-02-16): 12:00 at +09:00 is 03:00 UTC; clock 09:55:24.48; standard +09:00 =
    // 540 min, 415.408 − 540 = −124.592 → about 125 minutes earlier. No summer time.
    ["Singapore", "1942-07-01", singapore, -125, "09:55"],
    // +07:30 again from 1945-09-12 00:00 (+09:00), i.e. 1945-09-11 15:00 UTC: 12:00 at +07:30 is 04:30 UTC; clock
    // 11:25:24.48; standard 450 min, 415.408 − 450 = −34.592 → about 35 minutes earlier.
    ["Singapore", "1945-10-01", singapore, -35, "11:25"],
    // +07:30 from 1941-09-01 (tz: a new standard, not summer time): same arithmetic as 1945-10-01.
    ["Singapore", "1941-10-01", singapore, -35, "11:25"],
    // +08:00 again from 1945-09-21 01:00 (+09:00): 12:00 at +08:00 is 04:00 UTC; clock 12:06:15.6; standard 480 min,
    // 486.26 − 480 = 6.26 → about 6 minutes later.
    ["Taipei", "1945-10-01", taipei, 6, "12:06"],
  ] as const)("%s %s: a change of the zone's own offset is not summer time", (_, ymd, place, minutes, clock) => {
    const c = computeChart(at(ymd, "12:00", place));
    expect(c.noteFacts).toEqual([lmt(minutes, clock)]);
    expect(c.notes).toEqual([lmtNote(minutes, clock)]);
  });

  it.each([
    // Japan 1950 (+10:00 from 05-07 to 09-10): 12:00 is 02:00 UTC; clock 11:18:46.08; 600 − 540 = 60 min of summer time;
    // 558.768 − 540 = 18.768 → about 19 minutes later.
    ["Tokyo", "1950-07-01", tokyo, 19, "11:18"],
    // Taiwan 1975 (+09:00 from 04-01 to 10-01): 12:00 is 03:00 UTC; clock 11:06:15.6; 540 − 480 = 60; 486.26 − 480 = 6.26.
    ["Taipei", "1975-07-01", taipei, 6, "11:06"],
    // Hong Kong 1970 (+09:00 from 04-19 to 10-18): 12:00 is 03:00 UTC; clock 10:36:40.56; 540 − 480 = 60;
    // 456.676 − 480 = −23.324 → about 23 minutes earlier.
    ["Hong Kong", "1970-07-01", hongKong, -23, "10:36"],
    // Hong Kong's summer from 1973-12-30 to 1974-10-20 (tz rule HK 1973 Dec 30 / 1974 Oct 20): same arithmetic as 1970.
    ["Hong Kong", "1974-07-01", hongKong, -23, "10:36"],
  ] as const)("%s %s: an hour of summer time, then the clock correction from standard time", (_, ymd, place, minutes, clock) => {
    const c = computeChart(at(ymd, "12:00", place));
    expect(c.noteFacts).toEqual([{ code: "DST_SHIFT", minutes: 60 }, lmt(minutes, clock)]);
    expect(c.notes).toEqual([DST_1H, lmtNote(minutes, clock)]);
  });

  it("Kuching 1938-10-01 in the +08:20 summer: 20 minutes of summer time", () => {
    // 12:00 at +08:20 is 03:40 UTC; clock 11:01:22.8; 500 − 480 = 20; 441.38 − 480 = −38.62 → about 39 minutes earlier.
    const c = computeChart(at("1938-10-01", "12:00", kuching));
    expect(c.noteFacts).toEqual([{ code: "DST_SHIFT", minutes: 20 }, lmt(-39, "11:01")]);
    expect(c.notes).toEqual(["서머타임 기간이라 20분 빼서 계산했어요.", lmtNote(-39, "11:01")]);
  });

  it("Hong Kong 1941-11-01 in the +08:30 winter time after the +09:00 summer: 30 minutes of summer time", () => {
    // tz: HK 1941 Jun 15 save 1:00, Oct 1 save 0:30, JST from Dec 25. 12:00 at +08:30 is 03:30 UTC; clock 11:06:40.56;
    // 510 − 480 = 30; 456.676 − 480 = −23.324 → about 23 minutes earlier. No "UTC+8:30" era note (that one is Korea's).
    const c = computeChart(at("1941-11-01", "12:00", hongKong));
    expect(c.noteFacts).toEqual([{ code: "DST_SHIFT", minutes: 30 }, lmt(-23, "11:06")]);
    expect(c.notes).toEqual(["서머타임 기간이라 30분 빼서 계산했어요.", lmtNote(-23, "11:06")]);
  });

  it.each([
    // Kuching's 1938 summer ended 12-14 00:00 (+08:20): 12:00 at +08:00 is 04:00 UTC; clock 11:21:22.8; −38.62 → −39.
    ["Kuching", "1938-12-14", kuching, -39, "11:21"],
    // Japan's 1950 summer ended 09-10 01:00 (+10:00): 12:00 at +09:00 is 03:00 UTC; clock 12:18:46.08; 18.768 → 19.
    ["Tokyo", "1950-09-10", tokyo, 19, "12:18"],
  ] as const)("%s %s, just after a summer: no summer time", (_, ymd, place, minutes, clock) => {
    const c = computeChart(at(ymd, "12:00", place));
    expect(c.noteFacts).toEqual([lmt(minutes, clock)]);
    expect(c.notes).toEqual([lmtNote(minutes, clock)]);
  });

  it.each([
    // HK set its clock back on 1974-10-20 03:30 (+09:00) = 10-19 18:30 UTC: 03:00 is 18:00 UTC at +09:00 (summer time)
    // and 19:00 UTC at +08:00; the chart takes the earlier.
    ["Hong Kong", "1974-10-20", "03:00", hongKong, "1974-10-19T18:00:00.000Z", true],
    // Kuching's summer ended 1938-12-14 00:00 (+08:20) = 12-13 15:40 UTC: 23:50 is 15:30 UTC at +08:20 and 15:50 UTC at +08:00.
    ["Kuching", "1938-12-13", "23:50", kuching, "1938-12-13T15:30:00.000Z", true],
    // Taiwan left Tokyo time on 1945-09-21 01:00 (+09:00) = 09-20 16:00 UTC: 00:30 is 15:30 UTC at +09:00 (standard time
    // since 1937) and 16:30 UTC at +08:00.
    ["Taipei", "1945-09-21", "00:30", taipei, "1945-09-20T15:30:00.000Z", false],
  ] as const)("%s %s %s happened twice: AMBIGUOUS_CIVIL_TIME says whether the earlier one is summer time", (_, ymd, hm, place, instant, dst) => {
    const c = computeChart(at(ymd, hm, place));
    expect(c.instantUTC).toBe(instant);
    expect(c.warningFacts!.filter(f => f.code === "AMBIGUOUS_CIVIL_TIME")).toEqual([{ code: "AMBIGUOUS_CIVIL_TIME", dst }]);
  });

  const era = { ...DEFAULT_POLICY, clock: "ERA_STANDARD" } satisfies SajuPolicy;

  it.each([
    // Occupation time (+09:00 from 1942-02-16 to 1945-09-11 15:00 UTC, over three years: standard time): 12:00 at +09:00 is
    // 03:00 UTC; the standard clock is 03:00 + 9:00 = 12:00, the 午 hour (11–13), no summer time. The January/July rule
    // that zones.ts used before took 1942's smaller offset, January's +07:30: 03:00 + 7:30 = 10:30, 巳 (review E2).
    ["Singapore", "1942-07-01", "12:00", singapore, "12:00", 0, "午", []],
    // Summer time (+09:00 from 1973-12-30 to 1974-10-20, standard +08:00): 11:30 at +09:00 is 02:30 UTC; the standard clock
    // is 02:30 + 8:00 = 10:30, the 巳 hour (09–11), 60 minutes of summer time. January/July (both +09:00 in 1974): 11:30, 午.
    ["Hong Kong", "1974-07-01", "11:30", hongKong, "10:30", -60, "巳", [{ code: "DST_SHIFT", minutes: 60 }]],
  ] as const)("%s %s %s on the ERA_STANDARD clock: the zone's standard time then, summer time removed, no longitude correction", (_, ymd, hm, place, clock, minutes, branch, facts) => {
    const c = computeChart(at(ymd, hm, place), era);
    expect([c.correctedLocalTime, c.correctionMinutes, c.pillars.hour!.branch]).toEqual([clock, minutes, branch]);
    expect(c.noteFacts).toEqual(facts);
  });
});

const FIRST = Date.UTC(1801, 0, 1) / 1000;
const LAST = Date.UTC(2100, 0, 1) / 1000;
const PLACE_OF: Record<string, SajuInput["place"]> = {
  "Asia/Tokyo": tokyo, "Asia/Taipei": taipei, "Asia/Hong_Kong": hongKong, "Asia/Singapore": singapore, "Asia/Kuala_Lumpur": kualaLumpur, "Asia/Kuching": kuching,
};

/** Noon on the local date in the middle of each offset period of a pinned zone (from 1801 to 2100). */
function midPeriodNoons(zone: string): { ymd: string; offset: number }[] {
  const table = ZONE_TABLES.get(zone)!;
  const periods: [number, number][] = [[FIRST, table.initial], ...table.transitions.map(([s, o]): [number, number] => [s, o])];
  return periods.map(([start, offset], i) => {
    const end = periods[i + 1]?.[0] ?? LAST;
    const local = new Date((Math.floor((Math.max(start, FIRST) + end) / 2) + offset) * 1000);
    return { ymd: local.toISOString().slice(0, 10), offset };
  });
}

describe("every offset period of the pinned zones, at mid-period noon", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("summer time only where tz has a seasonal summer, by its minutes; never a negative amount, never the Korean UTC+8:30 era", () => {
    // From tz history (rules Japan, Taiwan, HK, NBorneo): Japan 1948–51 (4 summers of 1 hour); Taiwan 1946–61, 1974, 1975
    // and 1979 (19); Hong Kong 1941 (+1:00 from Jun 15, then +0:30 from Oct 1, cut by JST on Dec 25), 1946–76 (31, the
    // 1974 one from 1973-12-30) and 1979: 33 of 1 hour and one of 30 minutes; Kuching 1935–41 (7 of 20 minutes);
    // Singapore and Kuala Lumpur none (1933–41 +07:20, 1941 +07:30 and 1942–45 +09:00 come out as standard time).
    const expected: Record<string, number[]> = {
      "Asia/Tokyo": Array(4).fill(60),
      "Asia/Taipei": Array(19).fill(60),
      "Asia/Hong_Kong": [60, 30, ...Array(32).fill(60)],
      "Asia/Kuching": Array(7).fill(20),
      "Asia/Singapore": [],
      "Asia/Kuala_Lumpur": [],
    };
    expect([...ZONE_TABLES.keys()].sort()).toEqual(Object.keys(expected).sort());
    for (const zone of ZONE_TABLES.keys()) {
      const summers: number[] = [];
      for (const { ymd } of midPeriodNoons(zone)) {
        const c = computeChart(at(ymd, "12:00", PLACE_OF[zone]!));
        const label = `${zone} ${ymd}`;
        for (const f of c.noteFacts!) {
          expect(f.code, label).not.toBe("ERA_STANDARD");
          if (f.code === "DST_SHIFT") summers.push(f.minutes);
        }
        for (const note of c.notes) {
          expect(note, label).not.toMatch(/-\d/);
          expect(note, label).not.toMatch(/\d\.\d+시간/);
        }
      }
      expect(summers, zone).toEqual(expected[zone]);
    }
  });
});
