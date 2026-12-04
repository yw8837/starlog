import { describe, expect, it, vi } from "vitest";
import { zoneOffsetMsAt } from "../src/index";
import { ZONE_TABLES, ZONE_TABLES_TZ_VERSION, type ZoneTable } from "../src/saju/zoneTables";

// R5 (plan 2026-12-02, Stage 4.1): births abroad read offsets pinned from tz data, because each browser ships its own
// tz history. The first block pins the tables with values written here; the second compares them with the Intl of the
// Node running this test, which is only meaningful when that Node has the tables' tz data version.

const SECOND = 1_000;
const MINUTE = 60_000;
const HOUR = 3_600_000;
const FROM = Date.UTC(1900, 0, 1);
const FROM_1800 = Date.UTC(1800, 0, 1);
const TO = Date.UTC(2101, 0, 1);
const PINNED = ["Asia/Hong_Kong", "Asia/Kuala_Lumpur", "Asia/Kuching", "Asia/Singapore", "Asia/Taipei", "Asia/Tokyo"];
/** Their local mean time ended before 1900 with another offset, so their tables start in 1800 (scripts/build-zone-tables.mjs). */
const FROM_1800_ZONES = ["Asia/Taipei", "Asia/Tokyo"];
const fromOf = (zone: string) => (FROM_1800_ZONES.includes(zone) ? FROM_1800 : FROM);

/** Singapore from tz (zone Asia/Singapore), each instant a local midnight in force just before it, as a UTC second. */
const SINGAPORE: ZoneTable = {
  initial: 24925, // 6:55:25 LMT, then the same offset as SMT until 1905
  transitions: [
    [-2038200925, 25200], // 1905-06-01 00:00 SMT -> +07:00
    [-1167634800, 26400], // 1933-01-01 00:00 +07:00 -> +07:20 (summer time 1933-35, then standard from 1936)
    [-894180000, 27000], // 1941-09-01 00:00 +07:20 -> +07:30
    [-879665400, 32400], // 1942-02-16 00:00 +07:30 -> +09:00 (occupation)
    [-767005200, 27000], // 1945-09-12 00:00 +09:00 -> +07:30
    [378662400, 28800], // 1981-12-31 16:00 UTC -> +08:00
  ],
};

/** Kuching (zone Asia/Kuching, rules NBorneo): +08:20 from 14 Sep to 14 Dec, local midnight, each year 1935–1941. */
const KUCHING_SUMMERS: [number, number][] = [];
for (let year = 1935; year <= 1941; year++) {
  KUCHING_SUMMERS.push([Date.UTC(year, 8, 14) / 1000 - 28800, 30000], [Date.UTC(year, 11, 14) / 1000 - 30000, 28800]);
}
const KUCHING: ZoneTable = {
  initial: 26480, // 7:21:20 LMT
  transitions: [
    [-1383463280, 27000], // 1926-03-01 00:00 LMT -> +07:30
    [-1167636600, 28800], // 1933-01-01 00:00 +07:30 -> +08:00
    ...KUCHING_SUMMERS,
    [-879667200, 32400], // 1942-02-16 00:00 +08:00 -> +09:00 (occupation)
    [-767005200, 28800], // 1945-09-12 00:00 +09:00 -> +08:00
  ],
};

// Tokyo, Taipei and Hong Kong, copied from zoneTables.ts as committed in 8230b052 (tz 2026a, reviewed against tz
// history; plan 4.1, decided 2026-12-05) and never regenerated: a table rebuilt from other tz data fails here.
/** 9:18:59 LMT, JST from 1887-12-31 15:00 UTC, summer time 1948–51. */
const TOKYO: ZoneTable = { initial: 33539, transitions: [[-2587712400,32400],[-683802000,36000],[-672310800,32400],[-654771600,36000],[-640861200,32400],[-620298000,36000],[-609411600,32400],[-588848400,36000],[-577962000,32400]] };
/** 8:06 LMT, +08:00 from 1896, JST 1937-10-01 to 1945-09-21, then the summer times of 1946–61, 1974–75 and 1979. */
const TAIPEI: ZoneTable = { initial: 29160, transitions: [[-2335248360,28800],[-1017820800,32400],[-766224000,28800],[-745833600,32400],[-733827600,28800],[-716889600,32400],[-699613200,28800],[-683884800,32400],[-670669200,28800],[-652348800,32400],[-639133200,28800],[-620812800,32400],[-607597200,28800],[-589276800,32400],[-576061200,28800],[-562924800,32400],[-541760400,28800],[-528710400,32400],[-510224400,28800],[-497174400,32400],[-478688400,28800],[-465638400,32400],[-449830800,28800],[-434016000,32400],[-418208400,28800],[-402480000,32400],[-386672400,28800],[-370944000,32400],[-355136400,28800],[-339408000,32400],[-323600400,28800],[-302515200,32400],[-291978000,28800],[-270979200,32400],[-260442000,28800],[133977600,32400],[149785200,28800],[165513600,32400],[181321200,28800],[299606400,32400],[307551600,28800]] };
/** 7:36:42 LMT, +08:00 from 1904, the 1941 summer and winter times, JST 1941-12-25 to 1945, then summer times to 1979. */
const HONG_KONG: ZoneTable = { initial: 27402, transitions: [[-2056690800,28800],[-900910800,32400],[-891579600,30600],[-884248200,32400],[-761209200,28800],[-747907200,32400],[-728541000,28800],[-717049800,32400],[-697091400,28800],[-683785800,32400],[-668061000,28800],[-654755400,32400],[-636611400,28800],[-623305800,32400],[-605161800,28800],[-591856200,32400],[-573712200,28800],[-559801800,32400],[-541657800,28800],[-528352200,32400],[-510211800,28800],[-498112200,32400],[-478762200,28800],[-466662600,32400],[-446707800,28800],[-435213000,32400],[-415258200,28800],[-403158600,32400],[-383808600,28800],[-371709000,32400],[-352359000,28800],[-340259400,32400],[-320909400,28800],[-308809800,32400],[-288855000,28800],[-277360200,32400],[-257405400,28800],[-245910600,32400],[-225955800,28800],[-213856200,32400],[-194506200,28800],[-182406600,32400],[-163056600,28800],[-148537800,32400],[-132816600,28800],[-117088200,32400],[-101367000,28800],[-85638600,32400],[-69312600,28800],[-53584200,32400],[-37863000,28800],[-22134600,32400],[-6413400,28800],[9315000,32400],[25036200,28800],[40764600,32400],[56485800,28800],[72214200,32400],[88540200,28800],[104268600,32400],[119989800,28800],[126041400,32400],[151439400,28800],[167167800,32400],[182889000,28800],[198617400,32400],[214338600,28800],[295385400,32400],[309292200,28800]] };

/** Spot offsets from tz history, in seconds (LMT keeps its seconds), at 04:00 UTC on the day. */
const SPOTS: [string, string, number][] = [
  ["Asia/Singapore", "1975-07-01", 450 * 60],
  ["Asia/Singapore", "1990-07-01", 480 * 60],
  ["Asia/Singapore", "1943-07-01", 540 * 60],
  ["Asia/Kuala_Lumpur", "1975-07-01", 450 * 60],
  ["Asia/Kuala_Lumpur", "1990-07-01", 480 * 60],
  ["Asia/Kuala_Lumpur", "1943-07-01", 540 * 60],
  ["Asia/Kuching", "1943-07-01", 540 * 60],
  ["Asia/Kuching", "1990-07-01", 480 * 60],
  ["Asia/Tokyo", "1800-07-01", 33539], // 9:18:59 LMT until 1887-12-31 15:00 UTC
  ["Asia/Tokyo", "1900-07-01", 540 * 60],
  ["Asia/Tokyo", "1950-07-01", 600 * 60], // summer time 1948-51
  ["Asia/Tokyo", "1990-07-01", 540 * 60],
  ["Asia/Taipei", "1800-07-01", 29160], // 8:06 LMT until 1896-01-01
  ["Asia/Taipei", "1900-07-01", 480 * 60],
  ["Asia/Taipei", "1940-07-01", 540 * 60], // JST 1937-10-01 to 1945-09-21
  ["Asia/Taipei", "1975-07-01", 540 * 60], // summer time 1974-75
  ["Asia/Taipei", "1990-07-01", 480 * 60],
  ["Asia/Hong_Kong", "1900-07-01", 27402], // 7:36:42 LMT until 1904-10-29 17:00 UTC
  ["Asia/Hong_Kong", "1941-11-01", 510 * 60], // +08:30 winter time 1941-10-01 to 12-25
  ["Asia/Hong_Kong", "1943-07-01", 540 * 60], // JST
  ["Asia/Hong_Kong", "1970-07-01", 540 * 60], // summer time
  ["Asia/Hong_Kong", "1990-07-01", 480 * 60],
];

const formatters = new Map<string, Intl.DateTimeFormat>();
/** Node's own offset (ms, whole seconds as the wall clock shows them) in `zone` at `instantMs`. */
function intlOffsetMs(instantMs: number, zone: string): number {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    formatters.set(zone, f);
  }
  const n: Record<string, number> = {};
  for (const p of f.formatToParts(instantMs)) if (p.type !== "literal") n[p.type] = Number(p.value);
  return Date.UTC(n.year!, n.month! - 1, n.day!, n.hour!, n.minute!, n.second!) - Math.floor(instantMs / SECOND) * SECOND;
}

/** Every transition ±1 minute (and the second before it), then hourly samples (see hourlyProbes). */
function* transitionProbes(table: ZoneTable): Generator<number> {
  for (const [at] of table.transitions) for (const d of [-MINUTE, -SECOND, 0, MINUTE]) yield at * SECOND + d;
}

/**
 * Hourly samples within the table's range, kept to a few seconds: every hour of the 3 days either side of each
 * transition, plus one sample every 7 hours from 1900 to 2100 (7 and 24 are coprime, so every hour of the day is hit).
 * Before 1900 (Tokyo and Taipei, one transition each there, covered by its 3 days) one sample every 7 days and 1 hour.
 */
function* hourlyProbes(table: ZoneTable, from: number): Generator<number> {
  for (const [at] of table.transitions) for (let t = at * SECOND - 72 * HOUR; t <= at * SECOND + 72 * HOUR; t += HOUR) yield t;
  for (let t = from; t < FROM; t += 169 * HOUR) yield t;
  for (let t = FROM; t < TO; t += 7 * HOUR) yield t;
}

function mismatches(zone: string, probes: Iterable<number>, offsetAt: (instantMs: number) => number): string[] {
  const out: string[] = [];
  for (const t of probes) {
    const want = intlOffsetMs(t, zone);
    const got = offsetAt(t);
    if (got !== want && out.length < 10) out.push(`${new Date(t).toISOString()}: table ${got / SECOND}s, Intl ${want / SECOND}s`);
  }
  return out;
}

describe("pinned zone tables (Singapore, Malaysia, Japan, Taiwan, Hong Kong)", () => {
  it("pins exactly the six zones and records the tz data version", () => {
    expect([...ZONE_TABLES.keys()].sort()).toEqual(PINNED);
    expect(ZONE_TABLES_TZ_VERSION).toMatch(/^\d{4}[a-z]+$/);
    for (const zone of PINNED) {
      const ats = ZONE_TABLES.get(zone)!.transitions.map(([at]) => at * SECOND);
      expect(ats, zone).toEqual([...ats].sort((a, b) => a - b));
      for (const at of ats) expect(at >= fromOf(zone) && at < TO, zone).toBe(true);
    }
  });

  it("reads the pinned zones from the table and every other zone from Intl", () => {
    const formatToParts = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
    try {
      for (const zone of PINNED) zoneOffsetMsAt(Date.UTC(1975, 6, 1), zone);
      expect(formatToParts).not.toHaveBeenCalled();
      zoneOffsetMsAt(Date.UTC(1975, 6, 1), "America/New_York");
      expect(formatToParts).toHaveBeenCalled();
    } finally {
      formatToParts.mockRestore();
    }
  });

  it("Singapore's table is its tz history: LMT, then every transition", () => {
    expect(ZONE_TABLES.get("Asia/Singapore")).toEqual(SINGAPORE);
  });

  it("Kuala Lumpur's table is Singapore's (tz links the zone to Singapore)", () => {
    expect(ZONE_TABLES.get("Asia/Kuala_Lumpur")).toEqual(SINGAPORE);
  });

  it("Kuching's table: LMT, 1926 and 1933, the 1935–41 +08:20 summers, 1942 and 1945", () => {
    expect(KUCHING_SUMMERS).toHaveLength(14);
    expect(ZONE_TABLES.get("Asia/Kuching")).toEqual(KUCHING);
  });

  it.each([
    ["Asia/Tokyo", 9, TOKYO],
    ["Asia/Taipei", 41, TAIPEI],
    ["Asia/Hong_Kong", 69, HONG_KONG],
  ] as const)("%s's table is the reviewed copy pinned here (%i transitions)", (zone, count, table) => {
    expect(table.transitions).toHaveLength(count);
    expect(ZONE_TABLES.get(zone)).toEqual(table);
  });

  it.each(SPOTS)("%s on %s is UTC+%is in the table", (zone, day, seconds) => {
    expect(zoneOffsetMsAt(Date.parse(`${day}T04:00:00Z`), zone)).toBe(seconds * SECOND);
  });
});

const NODE_TZ = process.versions.tz;
const INTL_SKIP =
  NODE_TZ === ZONE_TABLES_TZ_VERSION ? "" : ` (SKIPPED: this Node has tz ${NODE_TZ ?? "unknown"}, the tables were read from tz ${ZONE_TABLES_TZ_VERSION})`;
if (INTL_SKIP) console.warn(`saju-zones-pinned: Intl comparisons${INTL_SKIP}`);

describe.skipIf(INTL_SKIP !== "")(`pinned zone tables equal this Node's Intl${INTL_SKIP}`, () => {
  it.each(PINNED)("%s: zoneOffsetMsAt equals Node's Intl at every transition ±1 minute", (zone) => {
    const table = ZONE_TABLES.get(zone)!;
    expect(table.transitions.length).toBeGreaterThan(0);
    expect(mismatches(zone, transitionProbes(table), (t) => zoneOffsetMsAt(t, zone))).toEqual([]);
  });

  it.each(PINNED)(
    "%s: zoneOffsetMsAt equals Node's Intl at hourly samples",
    (zone) => {
      expect(mismatches(zone, hourlyProbes(ZONE_TABLES.get(zone)!, fromOf(zone)), (t) => zoneOffsetMsAt(t, zone))).toEqual([]);
    },
    // Hundreds of thousands of Intl reads per zone: a few seconds alone, more on this disk inside a larger run.
    20_000,
  );

  // zones.ts applies the first offset before the table's start too (the engine reads births from 1800).
  it.each(PINNED)("%s: in 1800 and 1899 the table's offset is still Node's", (zone) => {
    expect(mismatches(zone, [Date.UTC(1800, 0, 1, 12), Date.UTC(1899, 11, 31, 12)], (t) => zoneOffsetMsAt(t, zone))).toEqual([]);
  });

  it.each(SPOTS)("%s on %s is UTC+%is in Node too", (zone, day, seconds) => {
    expect(intlOffsetMs(Date.parse(`${day}T04:00:00Z`), zone)).toBe(seconds * SECOND);
  });
});
