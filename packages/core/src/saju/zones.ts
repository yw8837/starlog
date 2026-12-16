import type { ResolvedCivilTime } from "./policy";
import { ZONE_TABLES, type ZoneTable } from "./zoneTables";

/**
 * Civil time for births outside Korea (P6 spec §8), from the runtime's IANA tzdata through Intl
 * (Node and Workers ship full ICU). Korea keeps its own checked table in policy.ts; the zones in
 * zoneTables.ts read their pinned transitions instead of Intl (plan 2026-12-02 R5).
 */

const DAY_MS = 86_400_000;
/** ZONE_TABLES, plus the zones registerZoneTable adds (saju/west.ts, which only the English code paths load). */
const pinnedTables = new Map(ZONE_TABLES);
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    formatters.set(timeZone, f);
  }
  return f;
}

/** UTC offset (ms, LMT seconds included) in `timeZone` at `instantMs`. */
export function zoneOffsetMsAt(instantMs: number, timeZone: string): number {
  const pinned = pinnedTables.get(timeZone);
  if (pinned) {
    const seconds = Math.floor(instantMs / 1000);
    let offset = pinned.initial;
    for (const [at, next] of pinned.transitions) {
      if (at > seconds) break;
      offset = next;
    }
    return offset * 1000;
  }
  const parts = formatter(timeZone).formatToParts(new Date(instantMs));
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
  const wallMs = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wallMs - Math.floor(instantMs / 1000) * 1000;
}

/** Every instant a wall-clock reading (fields as UTC ms) denotes in `timeZone`, earliest first. */
export function zoneWallClockInstants(wallMs: number, timeZone: string): ResolvedCivilTime[] {
  const candidates = new Set<number>();
  for (const probe of [wallMs - DAY_MS, wallMs, wallMs + DAY_MS]) candidates.add(wallMs - zoneOffsetMsAt(probe, timeZone));
  return [...candidates]
    .filter((instantMs) => instantMs + zoneOffsetMsAt(instantMs, timeZone) === wallMs)
    .sort((a, b) => a - b)
    .map((instantMs) => {
      const offsetMinutes = zoneOffsetMsAt(instantMs, timeZone) / 60_000;
      return { instantMs, offsetMinutes, standardOffsetMinutes: standardOffsetMinutes(instantMs, timeZone) };
    });
}

const YEAR_SECONDS = 365 * 86_400;

/**
 * Each pinned zone's standard offsets: [from (UTC second; -Infinity for the table's first offset), seconds], one per
 * offset period. The tables hold offsets only, so summer time is read from their shape: a period is summer time when it
 * is above the standard offset before it, lasts less than a year, and either the clock goes back at its end or it follows
 * a summer period (Hong Kong's 1941 +08:30 after its +09:00 summer, both summer time in tz). Any other period is standard
 * time and sets the standard: the occupation's +09:00, Singapore's 1941 +07:30, Taipei's 1945 return to +08:00.
 */
function standardsOf(table: ZoneTable, longSummer?: LongSummer): readonly (readonly [number, number])[] {
  const periods: (readonly [number, number])[] = [[-Infinity, table.initial], ...table.transitions];
  let standard = table.initial;
  let previousSummer = false;
  return periods.map(([at, offset], i) => {
    const next = periods[i + 1];
    const summer = next !== undefined && offset > standard && ((next[0] - at < YEAR_SECONDS && (next[1] < offset || previousSummer)) || longSummer?.(periods, i, standard) === true);
    if (!summer) standard = offset;
    previousSummer = summer;
    return [at, standard] as const;
  });
}

const PINNED_STANDARDS = new Map([...ZONE_TABLES].map(([zone, table]) => [zone, standardsOf(table)] as const));

/** A registered zone's summer time the shape misses: whether period `i` of `periods` (above `standard`) is summer time too. */
export type LongSummer = (periods: readonly (readonly [number, number])[], i: number, standard: number) => boolean;

/**
 * Pins `zone` to `table` from now on, as ZONE_TABLES pins its zones, its standard offsets read as above plus `longSummer`.
 * Called by saju/west.ts, which only the English code paths load, so the Korean pages ship none of those tables.
 */
export function registerZoneTable(zone: string, table: ZoneTable, longSummer?: LongSummer): void {
  pinnedTables.set(zone, table);
  PINNED_STANDARDS.set(zone, standardsOf(table, longSummer));
}

/**
 * The standard offset (summer time removed) under the offset in force at `instantMs`: PINNED_STANDARDS for the pinned
 * zones, else the smaller of that UTC year's January and July offsets. Read by the ERA_STANDARD clock, by CLOCK_SHIFT
 * (its minutes count from the standard clock), DST_SHIFT (offset − standard) and AMBIGUOUS_CIVIL_TIME's `dst` (chart.ts).
 */
function standardOffsetMinutes(instantMs: number, timeZone: string): number {
  const pinned = PINNED_STANDARDS.get(timeZone);
  if (pinned) {
    const seconds = Math.floor(instantMs / 1000);
    let standard = pinned[0]![1];
    for (const [at, next] of pinned) {
      if (at > seconds) break;
      standard = next;
    }
    return standard / 60;
  }
  // Still used: zoneWallClockInstants (exported) for a zone without a pinned table, as saju-abroad.test.ts's America/New_York; computeChart refuses such zones (UNSUPPORTED_PLACE).
  const year = new Date(instantMs).getUTCFullYear();
  return Math.min(zoneOffsetMsAt(Date.UTC(year, 0, 15), timeZone), zoneOffsetMsAt(Date.UTC(year, 6, 15), timeZone)) / 60_000;
}
