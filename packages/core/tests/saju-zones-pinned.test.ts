import { describe, expect, it, vi } from "vitest";
import { zoneOffsetMsAt } from "../src/index";
import { ZONE_TABLES, ZONE_TABLES_TZ_VERSION, type ZoneTable } from "../src/saju/zoneTables";

// R5 (plan 2026-12-02, Stage 4.1): births in Singapore and Malaysia read offsets pinned from tz data, because each
// browser ships its own tz history. The oracle is the Intl of the Node running this test, read here on its own.

const SECOND = 1_000;
const MINUTE = 60_000;
const HOUR = 3_600_000;
const FROM = Date.UTC(1900, 0, 1);
const TO = Date.UTC(2101, 0, 1);
const PINNED = ["Asia/Kuala_Lumpur", "Asia/Kuching", "Asia/Singapore"];
const RUNTIME_ZONES = ["Asia/Tokyo", "Asia/Taipei", "Asia/Hong_Kong"];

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

/** A table's offset at `instantMs`: the last transition at or before it, else the initial offset. */
function readTable({ initial, transitions }: ZoneTable, instantMs: number): number {
  let offset = initial;
  for (const [at, next] of transitions) if (at * SECOND <= instantMs) offset = next;
  return offset * SECOND;
}

/** Every transition ±1 minute (and the second before it), then hourly samples (see HOURLY). */
function* transitionProbes(table: ZoneTable): Generator<number> {
  for (const [at] of table.transitions) for (const d of [-MINUTE, -SECOND, 0, MINUTE]) yield at * SECOND + d;
}

/**
 * Hourly samples within the table's range, kept to a few seconds: every hour of the 3 days either side of each
 * transition, plus one sample every 7 hours from 1900 to 2100 (7 and 24 are coprime, so every hour of the day is hit).
 */
function* hourlyProbes(table: ZoneTable): Generator<number> {
  for (const [at] of table.transitions) for (let t = at * SECOND - 72 * HOUR; t <= at * SECOND + 72 * HOUR; t += HOUR) yield t;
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

describe("pinned zone tables (Singapore, Malaysia)", () => {
  it("pins exactly the three zones and records the tz data version", () => {
    expect([...ZONE_TABLES.keys()].sort()).toEqual(PINNED);
    expect(ZONE_TABLES_TZ_VERSION).toMatch(/^\d{4}[a-z]+$/);
    for (const zone of PINNED) {
      const ats = ZONE_TABLES.get(zone)!.transitions.map(([at]) => at * SECOND);
      expect(ats, zone).toEqual([...ats].sort((a, b) => a - b));
      for (const at of ats) expect(at >= FROM && at < TO, zone).toBe(true);
    }
  });

  it("reads the pinned zones from the table and every other zone from Intl", () => {
    const formatToParts = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
    try {
      for (const zone of PINNED) zoneOffsetMsAt(Date.UTC(1975, 6, 1), zone);
      expect(formatToParts).not.toHaveBeenCalled();
      zoneOffsetMsAt(Date.UTC(1975, 6, 1), "Asia/Tokyo");
      expect(formatToParts).toHaveBeenCalled();
    } finally {
      formatToParts.mockRestore();
    }
  });

  it.each(PINNED)("%s: zoneOffsetMsAt equals Node's Intl at every transition ±1 minute", (zone) => {
    const table = ZONE_TABLES.get(zone)!;
    expect(table.transitions.length).toBeGreaterThan(0);
    expect(mismatches(zone, transitionProbes(table), (t) => zoneOffsetMsAt(t, zone))).toEqual([]);
  });

  it.each(PINNED)("%s: zoneOffsetMsAt equals Node's Intl at hourly samples", (zone) => {
    expect(mismatches(zone, hourlyProbes(ZONE_TABLES.get(zone)!), (t) => zoneOffsetMsAt(t, zone))).toEqual([]);
  });

  // zones.ts applies the first offset before 1900 too (the engine reads births from 1800); Node agrees for these zones.
  it.each(PINNED)("%s: before 1900 the table's first offset is still Node's", (zone) => {
    expect(mismatches(zone, [Date.UTC(1800, 0, 1, 12), Date.UTC(1899, 11, 31, 12)], (t) => zoneOffsetMsAt(t, zone))).toEqual([]);
  });

  it.each([
    ["Asia/Singapore", "1975-07-01", 450],
    ["Asia/Singapore", "1990-07-01", 480],
    ["Asia/Singapore", "1943-07-01", 540],
    ["Asia/Kuala_Lumpur", "1975-07-01", 450],
    ["Asia/Kuala_Lumpur", "1990-07-01", 480],
    ["Asia/Kuala_Lumpur", "1943-07-01", 540],
    ["Asia/Kuching", "1943-07-01", 540],
    ["Asia/Kuching", "1990-07-01", 480],
  ])("%s on %s is UTC+%i minutes, in the table and in Node", (zone, day, minutes) => {
    const instant = Date.parse(`${day}T04:00:00Z`);
    expect(intlOffsetMs(instant, zone)).toBe(minutes * MINUTE);
    expect(zoneOffsetMsAt(instant, zone)).toBe(minutes * MINUTE);
  });
});

// The 4.1 comparison runs inside the tables' range: Tokyo and Taipei leave local mean time before 1900, so a
// 1900–2100 table could not stand in for their earlier offsets anyway.
describe("Tokyo, Taipei and Hong Kong stay on the runtime's Intl", () => {
  it.each(RUNTIME_ZONES)("%s: a table built the same way equals Node's Intl, so it is not pinned", async (zone) => {
    const script = "../../../scripts/build-zone-tables.mjs";
    const { buildZoneTable } = (await import(script)) as { buildZoneTable: (zone: string) => ZoneTable };
    const table = buildZoneTable(zone);
    expect(ZONE_TABLES.has(zone)).toBe(false);
    expect(mismatches(zone, transitionProbes(table), (t) => readTable(table, t))).toEqual([]);
    expect(mismatches(zone, hourlyProbes(table), (t) => readTable(table, t))).toEqual([]);
  });
});
