import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ABROAD_PLACES, SajuError, ZONE_LONGITUDE_RANGE, computeChart, zoneOffsetMsAt, zoneWallClockInstants, type SajuInput } from "../src/index";

const H = 3_600_000;
const wall = (y: number, m: number, d: number, h: number, min = 0) => Date.UTC(y, m - 1, d, h, min);

describe("zone offsets: the pinned tables for the zones abroad, the runtime's tzdata for any other zone", () => {
  it.each([
    ["Asia/Tokyo", wall(1950, 7, 1, 3), 10],
    ["Asia/Tokyo", wall(1952, 7, 1, 3), 9],
    ["Asia/Taipei", wall(1974, 7, 1, 3), 9],
    ["Asia/Taipei", wall(1980, 7, 1, 3), 8],
    ["Asia/Hong_Kong", wall(1970, 7, 1, 3), 9],
    ["Asia/Hong_Kong", wall(1980, 1, 1, 3), 8],
  ])("%s at %i is UTC+%i", (zone, instant, hours) => {
    expect(zoneOffsetMsAt(instant, zone)).toBe(hours * H);
  });

  it("finds no instant in a spring-forward gap and two in a fall-back overlap", () => {
    expect(zoneWallClockInstants(wall(2021, 3, 14, 2, 30), "America/New_York")).toEqual([]);
    expect(zoneWallClockInstants(wall(2021, 11, 7, 1, 30), "America/New_York")).toHaveLength(2);
    expect(zoneWallClockInstants(wall(1950, 7, 1, 12), "Asia/Tokyo").map((r) => r.instantMs)).toEqual([wall(1950, 7, 1, 2)]);
  });
});

const tokyo = ABROAD_PLACES.find((p) => p.id === "jp-tokyo")!;
const input = (place: SajuInput["place"], hour: number, minute: number, extra: Partial<SajuInput> = {}): SajuInput => ({
  calendar: "solar", year: 1990, month: 6, day: 15, time: { hour, minute }, gender: "female", place, ...extra,
});

describe("charts for births abroad", () => {
  // Births abroad are behind the build flag (off by default; saju.test.ts checks the refusal).
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads a Tokyo birth on Tokyo's clock and longitude", () => {
    const chart = computeChart(input({ name: tokyo.names.en, longitude: tokyo.longitude, timeZone: tokyo.timeZone }, 12, 0));
    expect(chart.instantUTC).toBe("1990-06-15T03:00:00.000Z");
    expect(chart.correctedLocalTime).toBe("12:18");
  });

  it("gives a Tokyo noon birth the pillars of a Seoul birth at the same local mean time", () => {
    const t = computeChart(input({ name: "Tokyo", longitude: tokyo.longitude, timeZone: "Asia/Tokyo" }, 12, 0));
    const s = computeChart(input({ name: "서울", longitude: 126.978 }, 12, 51));
    expect(t.correctedLocalTime).toBe(s.correctedLocalTime);
    expect(t.pillars).toEqual(s.pillars);
  });

  it("applies Japan's 1950 summer time", () => {
    const chart = computeChart(input({ name: "Tokyo", longitude: tokyo.longitude, timeZone: "Asia/Tokyo" }, 12, 0, { year: 1950, month: 7, day: 1 }));
    expect(chart.instantUTC).toBe("1950-07-01T02:00:00.000Z");
  });

  it("refuses lunar dates, other zones and longitudes outside the zone", () => {
    const code = (fn: () => unknown) => {
      try { fn(); } catch (e) { return (e as SajuError).code; }
      return null;
    };
    expect(code(() => computeChart(input({ name: "Tokyo", longitude: tokyo.longitude, timeZone: "Asia/Tokyo" }, 12, 0, { calendar: "lunar" })))).toBe("UNSUPPORTED_CALENDAR");
    expect(code(() => computeChart(input({ name: "NYC", longitude: -74, timeZone: "America/New_York" }, 12, 0)))).toBe("UNSUPPORTED_PLACE");
    expect(code(() => computeChart(input({ name: "x", longitude: 100, timeZone: "Asia/Tokyo" }, 12, 0)))).toBe("UNSUPPORTED_PLACE");
  });

  // 13 until plan 2026-12-02 4.2 added Singapore and six Malaysian cities (the plan's own change to this count).
  it("lists 20 places with names in all four languages, each inside its zone's longitude range", () => {
    expect(ABROAD_PLACES).toHaveLength(20);
    for (const place of ABROAD_PLACES) for (const name of Object.values(place.names)) expect(name.length, place.id).toBeGreaterThan(0);
    for (const place of ABROAD_PLACES) {
      const range = ZONE_LONGITUDE_RANGE[place.timeZone];
      expect(place.longitude, place.id).toBeGreaterThanOrEqual(range.min);
      expect(place.longitude, place.id).toBeLessThanOrEqual(range.max);
    }
  });
});

// Singapore and Malaysia (plan 4.2). Longitudes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), read with
// Nominatim on 2026-12-05: Singapore relation/17140517, Kuala Lumpur relation/2939672, Kuching node/4834272899.
const singapore = { name: "Singapore", longitude: 103.852, timeZone: "Asia/Singapore" };
const kualaLumpur = { name: "Kuala Lumpur", longitude: 101.694, timeZone: "Asia/Kuala_Lumpur" };
const kuching = { name: "Kuching", longitude: 110.345, timeZone: "Asia/Kuching" };
const errorOf = (fn: () => unknown) => {
  try { fn(); } catch (e) { return { code: (e as SajuError).code, message: (e as SajuError).message }; }
  return null;
};

describe("births in Singapore and Malaysia", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads a 1975 Singapore birth on UTC+7:30 and Singapore's longitude", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    // 12:00 at UTC+7:30 is 04:30 UTC; 103.852° × 4 min = 415.408 min = 6:55:24.48, so the clock is 11:25:24.48
    // (shown 11:25, seconds truncated), 34.592 min behind the wall clock (-34.6 to a tenth).
    const chart = computeChart(input(singapore, 12, 0, { year: 1975 }));
    expect(chart.instantUTC).toBe("1975-06-15T04:30:00.000Z");
    expect(chart.correctedLocalTime).toBe("11:25");
    expect(chart.correctionMinutes).toBe(-34.6);
  });

  it("reads a 1990 Kuala Lumpur birth on UTC+8", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    // 12:00 at UTC+8 is 04:00 UTC; 101.694° × 4 min = 406.776 min = 6:46:46.56, so the clock is 10:46:46.56.
    const chart = computeChart(input(kualaLumpur, 12, 0));
    expect(chart.instantUTC).toBe("1990-06-15T04:00:00.000Z");
    expect(chart.correctedLocalTime).toBe("10:46");
  });

  it("reads a Kuching birth in the 1938 +08:20 summer", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    // 15:00 at UTC+8:20 is 06:40 UTC; 110.345° × 4 min = 441.38 min = 7:21:22.8, so the clock is 14:01:22.8.
    const chart = computeChart(input(kuching, 15, 0, { year: 1938, month: 10, day: 1 }));
    expect(chart.instantUTC).toBe("1938-10-01T06:40:00.000Z");
    expect(chart.correctedLocalTime).toBe("14:01");
  });

  it("refuses a longitude outside the zone (a Borneo longitude on Singapore's clock)", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    expect(errorOf(() => computeChart(input({ ...singapore, longitude: kuching.longitude }, 12, 0)))?.code).toBe("UNSUPPORTED_PLACE");
  });

  it("refuses a place outside the zones with a sentence that names all six countries when the flag is on, and Korea's alone when it is off", () => {
    const newYork = { name: "NYC", longitude: -74, timeZone: "America/New_York" };
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    expect(errorOf(() => computeChart(input(newYork, 12, 0)))).toEqual({
      code: "UNSUPPORTED_PLACE", message: "지금은 한국, 일본, 대만, 홍콩, 싱가포르, 말레이시아에서 태어난 경우만 계산할 수 있어요.",
    });
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    expect(errorOf(() => computeChart(input(newYork, 12, 0)))).toEqual({ code: "UNSUPPORTED_PLACE", message: "지금은 한국에서 태어난 경우만 계산할 수 있어요." });
  });

  it("with the flag off refuses them exactly as an unsupported place", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    const unsupported = errorOf(() => computeChart(input({ name: "NYC", longitude: -74, timeZone: "America/New_York" }, 12, 0)));
    expect(unsupported?.code).toBe("UNSUPPORTED_PLACE");
    for (const place of [singapore, kualaLumpur, kuching]) {
      expect(errorOf(() => computeChart(input(place, 12, 0, { year: 1975 }))), place.name).toEqual(unsupported);
    }
  });
});
