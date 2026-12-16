import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ABROAD_PLACES, SajuError, ZONE_LONGITUDE_RANGE, computeChart, zoneOffsetMsAt, zoneWallClockInstants, type SajuChart, type SajuInput, type SajuNoteFact } from "../src/index";
// Importing west.ts registers the western zones (zones.ts registerZoneTable) and their longitude ranges, as the English code does.
import { BORROWED_ZONE_HISTORY, WESTERN_LONGITUDE_RANGE, WESTERN_PLACES, WESTERN_ZONES } from "../src/saju/west";
import { ZONE_TABLES } from "../src/saju/zoneTables";
import { ZONE_TABLES_WEST, ZONE_TABLES_WEST_LAST_YEAR, ZONE_TABLES_WEST_TZ_VERSION } from "../src/saju/zoneTablesWest";

/**
 * Births in the United States, the United Kingdom, Canada and Australia (owner decision 2026-12-15). Their zones read pinned
 * tables built from tz data through Intl (scripts/build-zone-tables.mjs, plan 2026-12-02 R5), so summer time, the 1942–45
 * war time, Britain's double summer time and each Australian state's own rules come from tz, never from a fixed offset.
 * The tables live in zoneTablesWest.ts, which only saju/west.ts loads (the English code paths): this file imports it as they do.
 *
 * Every expected value below is worked out by hand, the method of saju-abroad.test.ts and saju-abroad-dst.test.ts:
 *   1. wall clock − the tz offset in force = the UTC instant;
 *   2. UTC + longitude × 4 min = the LMT clock the day and hour pillars are read on (shown "HH:mm", seconds truncated);
 *      the correction is clock − wall in minutes to a tenth; the clock note's minutes are longitude × 4 − the standard
 *      offset, rounded ("약" when it has a fraction), after a DST_SHIFT note of offset − standard when they differ;
 *   3. day pillar: sexagenary index = (Julian day number + 49) mod 60, 0 = 甲子 (checked on saju.test.ts: 1990-01-01,
 *      JDN 2447893 → 2 丙寅; 2023-04-05, JDN 2460040 → 29 癸巳); stem = index mod 10, branch = index mod 12;
 *   4. hour pillar: branch by the LMT clock (子 23–01, 丑 01–03, 寅 03–05, 卯 05–07, 辰 07–09, 巳 09–11, 午 11–13, 未 13–15,
 *      申 15–17, 酉 17–19, 戌 19–21, 亥 21–23); stem of the 子 hour = 2 × (day stem mod 5), then one more per branch;
 *   5. year and month: by the 節 the UTC instant follows (all dates here are days away from one); month stem from the
 *      year stem (甲/己 years start 丙寅, 乙/庚 start 戊寅).
 * Longitudes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), read with Nominatim on 2026-12-15, the object
 * named in west.ts:
 *   New York −74.006 × 4 = −296.024 min = −4:56:01.44     London −0.128 × 4 = −0.512 min = −0:00:30.72
 *   Sydney 151.208 × 4 = 604.832 min = 10:04:49.92        Brisbane 153.024 × 4 = 612.096 min = 10:12:05.76
 *   Adelaide 138.6 × 4 = 554.4 min = 9:14:24               Phoenix −112.074 × 4 = −448.296 min = −7:28:17.76
 */

const newYork = { name: "New York", longitude: -74.006, timeZone: "America/New_York" };
const london = { name: "London", longitude: -0.128, timeZone: "Europe/London" };
const sydney = { name: "Sydney", longitude: 151.208, timeZone: "Australia/Sydney" };
const brisbane = { name: "Brisbane", longitude: 153.024, timeZone: "Australia/Brisbane" };
const adelaide = { name: "Adelaide", longitude: 138.6, timeZone: "Australia/Adelaide" };
const phoenix = { name: "Phoenix", longitude: -112.074, timeZone: "America/Phoenix" };

const at = (ymd: string, hm: string | null, place: SajuInput["place"]): SajuInput => {
  const [year, month, day] = ymd.split("-").map(Number) as [number, number, number];
  const [hour, minute] = (hm ?? "0:0").split(":").map(Number) as [number, number];
  return { calendar: "solar", year, month, day, time: hm === null ? null : { hour, minute }, gender: "female", place };
};
const four = (c: SajuChart) => [c.pillars.year, c.pillars.month, c.pillars.day, c.pillars.hour].map((p) => (p ? p.stem + p.branch : "null")).join(" ");
const lmt = (minutes: number, correctedLocalTime: string): SajuNoteFact =>
  ({ code: "CLOCK_SHIFT", clock: "LMT", minutes, approximate: true, correctedLocalTime, dayOffset: 0 });
const DST_1H: SajuNoteFact = { code: "DST_SHIFT", minutes: 60 };
const errorOf = (fn: () => unknown) => {
  try { fn(); } catch (e) { return { code: (e as SajuError).code, message: (e as SajuError).message }; }
  return null;
};

describe("offsets of the western zones come from the pinned tz tables", () => {
  it("keeps every western zone's table out of zoneTables.ts (the Korean pages' module) and in zoneTablesWest.ts", () => {
    expect(WESTERN_ZONES).toHaveLength(22);
    expect([...ZONE_TABLES_WEST.keys()]).toEqual([...WESTERN_ZONES]);
    for (const zone of WESTERN_ZONES) expect(ZONE_TABLES.has(zone), zone).toBe(false);
  });

  it("reads the registered tables, never Intl, for every western zone", () => {
    const spy = vi.spyOn(Intl, "DateTimeFormat");
    try {
      for (const zone of WESTERN_ZONES) zoneOffsetMsAt(Date.UTC(1990, 6, 4, 12), zone);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  // tz 2026a history, in seconds (LMT keeps its seconds).
  it.each([
    ["America/New_York", "1883-01-01T12:00:00Z", -17762], // LMT −4:56:02 until 1883-11-18
    ["America/New_York", "1943-01-15T12:00:00Z", -4 * 3600], // war time 1942-02-09 to 1945-09-30, through the winters
    ["America/New_York", "1974-01-15T12:00:00Z", -4 * 3600], // the 1974 energy-crisis summer time from 01-06
    ["America/New_York", "1990-01-15T12:00:00Z", -5 * 3600],
    ["America/New_York", "1990-07-04T18:30:00Z", -4 * 3600],
    ["Europe/London", "1800-07-01T12:00:00Z", -75], // LMT −0:01:15 until 1847-12-01
    ["Europe/London", "1941-01-15T11:00:00Z", 3600], // BST through the winter of 1940–41
    ["Europe/London", "1943-07-01T10:00:00Z", 7200], // double summer time
    ["Europe/London", "1969-12-15T12:00:00Z", 3600], // British Standard Time 1968-10-27 to 1971-10-31
    ["Europe/London", "1985-01-15T08:00:00Z", 0],
    ["America/Phoenix", "1967-07-01T12:00:00Z", -6 * 3600], // Arizona's one summer time after the war
    ["America/Phoenix", "1990-07-04T22:45:00Z", -7 * 3600],
    ["Pacific/Honolulu", "1943-07-01T12:00:00Z", -9.5 * 3600], // war time −9:30 (standard −10:30 until 1947)
    ["Pacific/Honolulu", "1990-07-04T12:00:00Z", -10 * 3600],
    ["America/Anchorage", "1990-07-04T12:00:00Z", -8 * 3600],
    ["America/St_Johns", "1988-07-01T12:00:00Z", -1.5 * 3600], // Newfoundland's 1988 double summer time
    ["America/St_Johns", "1990-01-15T12:00:00Z", -3.5 * 3600],
    ["America/Regina", "1990-07-04T12:00:00Z", -6 * 3600], // Saskatchewan: CST all year since 1960
    ["America/Regina", "1990-01-15T12:00:00Z", -6 * 3600],
    ["Australia/Sydney", "1995-12-24T23:00:00Z", 11 * 3600],
    ["Australia/Brisbane", "1991-01-15T00:00:00Z", 11 * 3600], // Queensland's last summer time, 1989–92
    ["Australia/Brisbane", "1995-12-25T00:00:00Z", 10 * 3600],
    ["Australia/Adelaide", "1995-07-01T04:00:00Z", 9.5 * 3600],
    ["Australia/Adelaide", "1996-01-15T01:30:00Z", 10.5 * 3600],
    ["Australia/Perth", "2007-01-15T00:00:00Z", 9 * 3600], // Western Australia's 2006–09 trial
    ["Australia/Perth", "2010-01-15T00:00:00Z", 8 * 3600],
    ["Australia/Darwin", "1990-01-15T00:00:00Z", 9.5 * 3600],
  ] as const)("%s at %s: offset %i s", (zone, iso, seconds) => {
    expect(zoneOffsetMsAt(Date.parse(iso), zone)).toBe(seconds * 1000);
  });
});

const NODE_TZ = process.versions.tz;
const INTL_SKIP = NODE_TZ === ZONE_TABLES_WEST_TZ_VERSION ? "" : ` (SKIPPED: this Node has tz ${NODE_TZ ?? "unknown"}, the tables tz ${ZONE_TABLES_WEST_TZ_VERSION})`;

describe.skipIf(INTL_SKIP !== "")(`the western tables equal this Node's Intl${INTL_SKIP}`, () => {
  const formatters = new Map<string, Intl.DateTimeFormat>();
  const intlOffsetMs = (instantMs: number, zone: string) => {
    let f = formatters.get(zone);
    if (!f) {
      f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
      formatters.set(zone, f);
    }
    const n: Record<string, number> = {};
    for (const p of f.formatToParts(instantMs)) if (p.type !== "literal") n[p.type] = Number(p.value);
    return Date.UTC(n.year!, n.month! - 1, n.day!, n.hour!, n.minute!, n.second!) - Math.floor(instantMs / 1000) * 1000;
  };

  it.each(WESTERN_ZONES)("%s: at every transition ±1 minute, and in 1800, 1899 and mid-1950", (zone) => {
    const probes = [Date.UTC(1800, 0, 1, 12), Date.UTC(1899, 11, 31, 12), Date.UTC(1950, 6, 1, 12)];
    for (const [s] of ZONE_TABLES_WEST.get(zone)!.transitions) for (const d of [-60_000, -1000, 0, 60_000]) probes.push(s * 1000 + d);
    // Anchorage's table starts in 1900 (scripts/build-zone-tables.mjs): before it the 1900 LMT stands in for tz's +14:00:24
    const checked = zone === "America/Anchorage" ? probes.filter((t) => t >= Date.UTC(1900, 0, 1)) : probes;
    const bad = checked.filter((t) => zoneOffsetMsAt(t, zone) !== intlOffsetMs(t, zone)).slice(0, 5).map((t) => new Date(t).toISOString());
    expect(bad).toEqual([]);
  });
});

describe("charts for births in the US, the UK, Canada and Australia", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    // New York 1990-07-04 14:30 EDT (UTC−4): 18:30 UTC; clock 18:30 − 4:56:01.44 = 13:33:58.56, −56.024 min.
    // Day: JDN 2448077, (2448077 + 49) mod 60 = 6 → 庚午. Hour: 13:33 → 未; 庚 → 子 stem 丙 (2), 未 = 7 → 9 癸 → 癸未.
    // 1990 庚午 year; 07-04 is after 芒種 (06-06), before 小暑 (07-07): 午 month, 庚 year → 壬午.
    // Notes: 60 min of summer time; −296.024 − (−300) = 3.976 → about 4 minutes later.
    ["New York 1990-07-04 14:30 (EDT)", newYork, "1990-07-04", "14:30", "1990-07-04T18:30:00.000Z", "13:33", -56, "庚午 壬午 庚午 癸未", [DST_1H, lmt(4, "13:33")]],
    // London 1985-01-15 08:00 GMT (UTC+0): 08:00 UTC; clock 07:59:29.28, −0.512 min → −0.5.
    // Day: JDN 2446081, (2446081 + 49) mod 60 = 50 → 甲寅. Hour: 07:59 → 辰; 甲 → 子 stem 甲 (0), 辰 = 4 → 戊辰.
    // Before 立春 (02-04): 1984 甲子 year; after 小寒 (01-05): 丑 month, 甲 year → 丁丑. Notes: −0.512 → about 1 minute earlier.
    ["London 1985-01-15 08:00 (GMT)", london, "1985-01-15", "08:00", "1985-01-15T08:00:00.000Z", "07:59", -0.5, "甲子 丁丑 甲寅 戊辰", [lmt(-1, "07:59")]],
    // London 1990-06-15 08:00 BST (UTC+1): 07:00 UTC; clock 06:59:29.28 (the longitude puts it before 07:00), −60.512 → −60.5.
    // Day: JDN 2448058 (07-04 − 19), (2448058 + 49) mod 60 = 47 → 辛亥. Hour: 06:59 → 卯; 辛 → 子 stem 戊 (4), 卯 = 3 → 7 辛 → 辛卯.
    // 1990 庚午; after 芒種: 壬午. Notes: 60 min of summer time; −0.512 − 0 → about 1 minute earlier.
    ["London 1990-06-15 08:00 (BST)", london, "1990-06-15", "08:00", "1990-06-15T07:00:00.000Z", "06:59", -60.5, "庚午 壬午 辛亥 辛卯", [DST_1H, lmt(-1, "06:59")]],
    // Sydney 1995-12-25 10:00 AEDT (UTC+11; NSW summer time 1995-10-29 to 1996-03-31): 1995-12-24 23:00 UTC;
    // clock 23:00 + 10:04:49.92 = 09:04:49.92 on 12-25, −55.168 → −55.2.
    // Day: JDN 2450077, (2450077 + 49) mod 60 = 26 → 庚寅. Hour: 09:04 → 巳; 庚 → 丙 (2), 巳 = 5 → 7 辛 → 辛巳.
    // Before 立春 1996: 1995 乙亥 year; after 大雪 (12-08): 子 month, 乙 year → 戊子. Notes: 60 min of summer time; 604.832 − 600 = 4.832 → 5.
    ["Sydney 1995-12-25 10:00 (AEDT)", sydney, "1995-12-25", "10:00", "1995-12-24T23:00:00.000Z", "09:04", -55.2, "乙亥 戊子 庚寅 辛巳", [DST_1H, lmt(5, "09:04")]],
    // Brisbane 1995-12-25 10:00 AEST (UTC+10, Queensland has had no summer time since 1992): 00:00 UTC; clock 10:12:05.76,
    // +12.096 → 12.1. Day 庚寅 (same date as Sydney); 10:12 → 巳 → 辛巳; 乙亥 戊子. Notes: no summer time; 612.096 − 600 → 12.
    ["Brisbane 1995-12-25 10:00 (AEST, no summer time)", brisbane, "1995-12-25", "10:00", "1995-12-25T00:00:00.000Z", "10:12", 12.1, "乙亥 戊子 庚寅 辛巳", [lmt(12, "10:12")]],
    // Adelaide 1995-07-01 13:30 ACST (UTC+9:30, a half-hour zone; at +10:00 the clock would be 12:44, 午): 04:00 UTC;
    // clock 04:00 + 9:14:24 = 13:14:24, −15.6. Day: JDN 2449900 (12-25 − 177), (2449900 + 49) mod 60 = 29 → 癸巳.
    // Hour: 13:14 → 未; 癸 → 子 stem 壬 (8), 未 = 7 → 15 → 5 己 → 己未. 1995 乙亥; after 芒種, before 小暑 (07-08): 壬午.
    // Notes: no summer time; 554.4 − 570 = −15.6 → about 16 minutes earlier.
    ["Adelaide 1995-07-01 13:30 (ACST)", adelaide, "1995-07-01", "13:30", "1995-07-01T04:00:00.000Z", "13:14", -15.6, "乙亥 壬午 癸巳 己未", [lmt(-16, "13:14")]],
    // Adelaide 1996-01-15 12:00 ACDT (UTC+10:30; SA summer time 1995-10-29 to 1996-03-31): 01:30 UTC; clock 10:44:24, −75.6.
    // Day: JDN 2450098 (12-25 + 21), index 47 → 辛亥. Hour: 10:44 → 巳; 辛 → 戊 (4), 巳 = 5 → 9 癸 → 癸巳.
    // Before 立春 1996: 乙亥; after 小寒 (01-06): 丑 month → 己丑. Notes: 60 min of summer time; −15.6 → about 16 minutes earlier.
    ["Adelaide 1996-01-15 12:00 (ACDT)", adelaide, "1996-01-15", "12:00", "1996-01-15T01:30:00.000Z", "10:44", -75.6, "乙亥 己丑 辛亥 癸巳", [DST_1H, lmt(-16, "10:44")]],
    // Phoenix 1990-07-04 15:45 MST (UTC−7, Arizona keeps no summer time; at −6 the clock would be 14:16, 未): 22:45 UTC;
    // clock 22:45 − 7:28:17.76 = 15:16:42.24, −28.296 → −28.3. Day 庚午 (as New York). Hour: 15:16 → 申; 庚 → 丙 (2),
    // 申 = 8 → 10 → 0 甲 → 甲申. 庚午 壬午. Notes: no summer time; −448.296 − (−420) = −28.296 → about 28 minutes earlier.
    ["Phoenix 1990-07-04 15:45 (MST, no summer time)", phoenix, "1990-07-04", "15:45", "1990-07-04T22:45:00.000Z", "15:16", -28.3, "庚午 壬午 庚午 甲申", [lmt(-28, "15:16")]],
  ] as const)("%s", (_, place, ymd, hm, instant, clock, correction, pillars, noteFacts) => {
    const c = computeChart(at(ymd, hm, place));
    expect([c.instantUTC, c.correctedLocalTime, c.correctionMinutes]).toEqual([instant, clock, correction]);
    expect(four(c)).toBe(pillars);
    expect(c.noteFacts).toEqual(noteFacts);
  });

  it("names the 시진 boundaries the longitude puts these clocks near", () => {
    // London BST 06:59:29 is 1 minute before 07:00 (卯 → 辰); Sydney 09:04:49 is 4 minutes after 09:00 (辰 → 巳).
    expect(computeChart(at("1990-06-15", "08:00", london)).warningFacts).toContainEqual(expect.objectContaining({ code: "HOUR_BOUNDARY", boundaryHour: 7, minutes: 1, side: "before" }));
    expect(computeChart(at("1995-12-25", "10:00", sydney)).warningFacts).toContainEqual(expect.objectContaining({ code: "HOUR_BOUNDARY", boundaryHour: 9, minutes: 4, side: "after" }));
  });

  it("refuses New York 2021-03-14 02:30, a time the spring-forward skipped, as it refuses one in Korea", () => {
    // Clocks went from 02:00 EST (07:00 UTC) to 03:00 EDT. 02:30 at −5 would be 07:30 UTC, where the offset is already −4
    // (03:30); at −4 it would be 06:30 UTC, where the offset is still −5 (01:30). No instant shows 02:30: zoneWallClockInstants
    // finds none and chart.ts refuses with NONEXISTENT_CIVIL_TIME (the existing rule: never guess an instant for a skipped time).
    expect(zoneWallClockInstants(Date.UTC(2021, 2, 14, 2, 30), "America/New_York")).toEqual([]);
    expect(errorOf(() => computeChart(at("2021-03-14", "02:30", newYork)))).toEqual({
      code: "NONEXISTENT_CIVIL_TIME", message: "2021년 3월 14일 02:30은 시계를 앞당기며 건너뛴 시각이라 실제로는 없었어요. 출생 기록을 다시 확인해 주세요.",
    });
    // Either side of the gap exists: 01:59 EST is 06:59 UTC, 03:00 EDT is 07:00 UTC.
    expect(computeChart(at("2021-03-14", "01:59", newYork)).instantUTC).toBe("2021-03-14T06:59:00.000Z");
    expect(computeChart(at("2021-03-14", "03:00", newYork)).instantUTC).toBe("2021-03-14T07:00:00.000Z");
  });

  it("reads New York 2021-11-07 01:30, a time shown twice, as the earlier instant (EDT) and says so", () => {
    // Clocks went back from 02:00 EDT (06:00 UTC) to 01:00 EST: 01:30 is 05:30 UTC (EDT) and 06:30 UTC (EST). chart.ts takes
    // the earlier one, its existing rule for Korea and the Asian zones (AMBIGUOUS_CIVIL_TIME, dst: the earlier is summer time).
    // Clock 05:30 − 4:56:01.44 = 00:33:58.56 on 11-07. Day: JDN 2459526, (2459526 + 49) mod 60 = 55 → 己未 (00:33 under the
    // split 子 hour keeps 11-07). Hour: 00:33 → 子; 己 → 子 stem 甲 (0) → 甲子. (The later instant would give 01:33:58, 丑 → 乙丑.)
    // Notes: 60 min of summer time; 3.976 → about 4 minutes later.
    expect(zoneWallClockInstants(Date.UTC(2021, 10, 7, 1, 30), "America/New_York").map((r) => r.instantMs)).toEqual([Date.UTC(2021, 10, 7, 5, 30), Date.UTC(2021, 10, 7, 6, 30)]);
    const c = computeChart(at("2021-11-07", "01:30", newYork));
    expect([c.instantUTC, c.correctedLocalTime]).toEqual(["2021-11-07T05:30:00.000Z", "00:33"]);
    expect([c.pillars.day.stem + c.pillars.day.branch, c.pillars.hour!.stem + c.pillars.hour!.branch]).toEqual(["己未", "甲子"]);
    expect(c.warningFacts!.filter((f) => f.code === "AMBIGUOUS_CIVIL_TIME")).toEqual([{ code: "AMBIGUOUS_CIVIL_TIME", dst: true }]);
    expect(c.noteFacts).toEqual([DST_1H, lmt(4, "00:33")]);
  });

  it.each([
    // War time (tz: summer time, 1942-02-09 to 1945-09-30) and its end: 12:00 at −4 is 16:00 UTC, at −5 17:00 UTC.
    ["New York", "1943-01-15", newYork, "1943-01-15T16:00:00.000Z", 60],
    ["New York", "1945-10-15", newYork, "1945-10-15T17:00:00.000Z", null],
    // Arizona's war time (to 1944-01-01, then 1944-04-01 to 10-01): 12:00 at −6 is 18:00 UTC.
    ["Phoenix", "1943-07-01", phoenix, "1943-07-01T18:00:00.000Z", 60],
    // Britain 1940–45 (tz: BST through the winters, double summer time in the summers): +1 → 11:00 UTC, +2 → 10:00 UTC.
    ["London", "1941-01-15", london, "1941-01-15T11:00:00.000Z", 60],
    ["London", "1943-07-01", london, "1943-07-01T10:00:00.000Z", 120],
    // Britain 1947 in steps: BST from 03-16, double from 04-13, BST from 08-10, GMT from 11-02.
    ["London", "1947-04-01", london, "1947-04-01T11:00:00.000Z", 60],
    ["London", "1947-06-01", london, "1947-06-01T10:00:00.000Z", 120],
    ["London", "1947-09-01", london, "1947-09-01T11:00:00.000Z", 60],
    ["London", "1947-12-01", london, "1947-12-01T12:00:00.000Z", null],
    // 1968: summer time (+1) from 02-18 ran on into British Standard Time (tz: +1 as standard time from 1968-10-27 00:00
    // local, 10-26 23:00 UTC, to 1971-10-31) with no change of offset; west.ts splits the one table period at 10-26 23:00 UTC.
    ["London", "1968-06-15", london, "1968-06-15T11:00:00.000Z", 60],
    ["London", "1968-12-15", london, "1968-12-15T11:00:00.000Z", null],
    ["London", "1969-12-15", london, "1969-12-15T11:00:00.000Z", null],
    // Back to GMT from 1971-10-31 03:00 BST (02:00 UTC); summer time again from 1972-03-19.
    ["London", "1971-12-15", london, "1971-12-15T12:00:00.000Z", null],
    ["London", "1972-06-15", london, "1972-06-15T11:00:00.000Z", 60],
  ] as const)("%s %s 12:00: summer time from tz, by its real amount", (_, ymd, place, instant, dst) => {
    const c = computeChart(at(ymd, "12:00", place));
    expect(c.instantUTC).toBe(instant);
    expect(c.noteFacts!.filter((f) => f.code === "DST_SHIFT")).toEqual(dst === null ? [] : [{ code: "DST_SHIFT", minutes: dst }]);
  });

  it("states two hours of summer time in Korean as 2시간", () => {
    expect(computeChart(at("1943-07-01", "12:00", london)).notes[0]).toBe("서머타임 기간이라 2시간 빼서 계산했어요.");
  });

  it("charts a London birth with the time unknown by its date", () => {
    // Day pillar by the wall date (1990-06-15 → 辛亥, as above), no hour; 庚午 壬午.
    const c = computeChart(at("1990-06-15", null, london));
    expect(four(c)).toBe("庚午 壬午 辛亥 null");
  });

  it("refuses a place outside every zone with chart.ts's sentence, unchanged; with the flag off, Korea's alone", () => {
    // chart.ts is shared with the Korean pages and keeps its six-country sentence (the English pages show their own, by code).
    const paris = { name: "Paris", longitude: 2.352, timeZone: "Europe/Paris" };
    expect(errorOf(() => computeChart(at("1990-06-15", "12:00", paris)))).toEqual({
      code: "UNSUPPORTED_PLACE", message: "지금은 한국, 일본, 대만, 홍콩, 싱가포르, 말레이시아에서 태어난 경우만 계산할 수 있어요.",
    });
    // A New York longitude on London's clock is outside Europe/London's range.
    expect(errorOf(() => computeChart(at("1990-06-15", "12:00", { ...london, longitude: newYork.longitude })))?.code).toBe("UNSUPPORTED_PLACE");
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    const korean = { code: "UNSUPPORTED_PLACE", message: "지금은 한국에서 태어난 경우만 계산할 수 있어요." };
    for (const place of [newYork, london, sydney, paris]) expect(errorOf(() => computeChart(at("1990-06-15", "12:00", place))), place.name).toEqual(korean);
  });
});

describe("summer time in every offset period of the western zones", () => {
  it("is never negative and at most two hours, at mid-period noon", () => {
    for (const zone of WESTERN_ZONES) {
      const table = ZONE_TABLES_WEST.get(zone)!;
      const periods: [number, number][] = [[Date.UTC(1801, 0, 1) / 1000, table.initial], ...table.transitions.map(([s, o]): [number, number] => [s, o])];
      periods.forEach(([start, offset], i) => {
        const end = periods[i + 1]?.[0] ?? Date.UTC(2100, 0, 1) / 1000;
        const day = new Date((Math.floor((start + end) / 2) + offset) * 1000).toISOString().slice(0, 10);
        const [r] = zoneWallClockInstants(Date.parse(`${day}T12:00:00Z`), zone);
        const dst = r!.offsetMinutes - r!.standardOffsetMinutes;
        expect(dst >= 0 && dst <= 120, `${zone} ${day}: ${dst}`).toBe(true);
      });
    }
  });
});

describe("places in the US, the UK, Canada and Australia", () => {
  // OpenStreetMap objects (Nominatim, 2026-12-15), longitudes to 3 decimals, as west.ts names them.
  const EXPECTED: [string, string, string, number][] = [
    ["us-new-york", "US", "America/New_York", -74.006], ["us-los-angeles", "US", "America/Los_Angeles", -118.243], ["us-chicago", "US", "America/Chicago", -87.624],
    ["us-houston", "US", "America/Chicago", -95.368], ["us-phoenix", "US", "America/Phoenix", -112.074], ["us-seattle", "US", "America/Los_Angeles", -122.33],
    ["us-san-francisco", "US", "America/Los_Angeles", -122.408], ["us-miami", "US", "America/New_York", -80.194], ["us-denver", "US", "America/Denver", -104.985],
    ["us-honolulu", "US", "Pacific/Honolulu", -157.856], ["us-anchorage", "US", "America/Anchorage", -149.895],
    ["gb-london", "GB", "Europe/London", -0.128], ["gb-manchester", "GB", "Europe/London", -2.232], ["gb-birmingham", "GB", "Europe/London", -1.852],
    ["gb-glasgow", "GB", "Europe/London", -4.25], ["gb-edinburgh", "GB", "Europe/London", -3.188],
    ["ca-toronto", "CA", "America/Toronto", -79.384], ["ca-vancouver", "CA", "America/Vancouver", -123.114], ["ca-montreal", "CA", "America/Toronto", -73.57],
    ["ca-calgary", "CA", "America/Edmonton", -114.058], ["ca-edmonton", "CA", "America/Edmonton", -113.491], ["ca-ottawa", "CA", "America/Toronto", -75.69],
    ["ca-winnipeg", "CA", "America/Winnipeg", -97.138], ["ca-halifax", "CA", "America/Halifax", -63.586], ["ca-st-johns", "CA", "America/St_Johns", -52.707],
    ["ca-regina", "CA", "America/Regina", -104.616],
    ["au-sydney", "AU", "Australia/Sydney", 151.208], ["au-melbourne", "AU", "Australia/Melbourne", 144.963], ["au-brisbane", "AU", "Australia/Brisbane", 153.024],
    ["au-perth", "AU", "Australia/Perth", 115.861], ["au-adelaide", "AU", "Australia/Adelaide", 138.6], ["au-darwin", "AU", "Australia/Darwin", 130.841],
    ["au-hobart", "AU", "Australia/Hobart", 147.328], ["au-canberra", "AU", "Australia/Sydney", 149.101],
  ];

  it("lists the 34 places, in this order, each on its zone and inside that zone's longitude range, named in four languages", () => {
    const western = WESTERN_PLACES;
    expect(western.map((p) => [p.id, p.country, p.timeZone, p.longitude])).toEqual(EXPECTED);
    for (const place of western) {
      const range = (ZONE_LONGITUDE_RANGE as Readonly<Record<string, { min: number; max: number }>>)[place.timeZone];
      expect(range, place.id).toBeDefined();
      expect(place.longitude, place.id).toBeGreaterThanOrEqual(range!.min);
      expect(place.longitude, place.id).toBeLessThanOrEqual(range!.max);
      for (const name of Object.values(place.names)) expect(name.length, place.id).toBeGreaterThan(0);
    }
    expect(western.find((p) => p.id === "ca-st-johns")!.names.en).toBe("St. John's");
  });

  it("leaves the Korean pages' lists as they were: ABROAD_PLACES has no western place; the ranges come from west.ts", () => {
    expect(ABROAD_PLACES).toHaveLength(20);
    expect(ABROAD_PLACES.filter((p) => ["US", "GB", "CA", "AU"].includes(p.country))).toEqual([]);
    for (const zone of WESTERN_ZONES) expect((ZONE_LONGITUDE_RANGE as Readonly<Record<string, unknown>>)[zone], zone).toBe(WESTERN_LONGITUDE_RANGE[zone]);
  });
});

describe("cities read by another city's clock rules (review 2026-12-17)", () => {
  const letters = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");
  const zoneCity = (zone: string) => zone.split("/").pop()!.replace(/_/g, " ");

  it("lists only western places, each with the city its zone is named after", () => {
    for (const [id, entry] of Object.entries(BORROWED_ZONE_HISTORY)) {
      const place = WESTERN_PLACES.find((p) => p.id === id);
      expect(place, id).toBeDefined();
      expect(entry.zoneCity, id).toBe(zoneCity(place!.timeZone));
      expect(letters(entry.zoneCity), id).not.toBe(letters(place!.names.en));
      expect(entry.before, id).toBe(place!.country === "US" ? 1967 : 1975);
    }
  });

  it("names every western city on another city's zone, except Britain's (one history) and Canberra (New South Wales)", () => {
    const borrowing = WESTERN_PLACES.filter((p) => letters(zoneCity(p.timeZone)) !== letters(p.names.en) && p.country !== "GB" && p.id !== "au-canberra");
    expect(borrowing.map((p) => p.id).sort()).toEqual(Object.keys(BORROWED_ZONE_HISTORY).sort());
    expect(borrowing).toHaveLength(7);
  });
});

describe("the generated western table", () => {
  it("has exactly the zones west.ts lists, in the order scripts/build-zone-tables.mjs lists them", () => {
    const script = readFileSync(new URL("../../../scripts/build-zone-tables.mjs", import.meta.url), "utf8");
    const list = /export const WESTERN_ZONES = \[([^\]]*)\]/.exec(script)?.[1] ?? "";
    const scriptZones = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(scriptZones.length).toBeGreaterThan(0);
    expect([...ZONE_TABLES_WEST.keys()]).toEqual(scriptZones);
    expect([...ZONE_TABLES_WEST.keys()]).toEqual([...WESTERN_ZONES]);
  });

  it("runs past the newest birth year the form offers (this year), so re-run scripts/build-zone-tables.mjs each January", () => {
    expect(ZONE_TABLES_WEST_LAST_YEAR).toBeGreaterThanOrEqual(new Date().getFullYear() + 1);
    const lastAt = Math.max(...[...ZONE_TABLES_WEST.values()].flatMap((t) => t.transitions.map(([at]) => at)));
    expect(lastAt).toBeLessThan(Date.UTC(ZONE_TABLES_WEST_LAST_YEAR + 1, 0, 1) / 1000);
  });
});
