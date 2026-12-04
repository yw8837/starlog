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
 * transition, plus one sample every 7 hours from `from` to 2100 (7 and 24 are coprime, so every hour of the day is hit).
 */
function* hourlyProbes(table: ZoneTable, from: number): Generator<number> {
  for (const [at] of table.transitions) for (let t = at * SECOND - 72 * HOUR; t <= at * SECOND + 72 * HOUR; t += HOUR) yield t;
  for (let t = from; t < TO; t += 7 * HOUR) yield t;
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
