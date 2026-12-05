import { ABROAD_PLACES, SajuError, computeChart } from "@starlog/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BirthBody, SajuBody } from "@/lib/api/inputs";
import { factsFromBirth } from "@/lib/api/sajuRequest";
import { MatchBody, NewYearBody } from "@/lib/premium/inputs";
import { INTL_COUNTRIES, INTL_PLACE_GROUPS, INTL_PLACES, findAnyPlace, sanitizeSajuFormIntl, toSajuInputIntl } from "./birthPlacesIntl";
import { LEGACY_PLACE_IDS } from "./birthPlaces";
import { BIRTH_PLACES, BIRTH_PLACE_GROUPS, DEFAULT_SAJU_FORM, checkSajuForm, findPlace, sanitizeSajuForm, toSajuInput, type SajuForm } from "./sajuForm";

const flag = (on: boolean) => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", on ? "1" : "");
const form = (placeId: string, patch: Partial<SajuForm> = {}): SajuForm => ({ ...DEFAULT_SAJU_FORM, placeId, timeKnown: true, hour: 12, minute: 0, ...patch });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the English form's places", () => {
  it("lists the six countries in order, Korea first", () => {
    expect(INTL_COUNTRIES).toEqual([
      { id: "KR", label: "South Korea" }, { id: "SG", label: "Singapore" }, { id: "MY", label: "Malaysia" },
      { id: "JP", label: "Japan" }, { id: "TW", label: "Taiwan" }, { id: "HK", label: "Hong Kong" },
    ]);
    expect(INTL_PLACE_GROUPS.map((g) => [g.id, g.places.length])).toEqual([["KR", 17], ["SG", 1], ["MY", 6], ["JP", 8], ["TW", 4], ["HK", 1]]);
    expect(INTL_PLACE_GROUPS.flatMap((g) => g.places)).toEqual(INTL_PLACES);
  });

  it("offers the 8 cities of the Korean select's first group and the 9 province ids from before, at their existing longitudes", () => {
    const korea = INTL_PLACES.filter((p) => p.country === "KR");
    expect(korea.map((p) => p.id)).toEqual([...BIRTH_PLACE_GROUPS[0]!.places.map((p) => p.id), ...Object.keys(LEGACY_PLACE_IDS)]);
    expect(korea.map((p) => p.label)).toEqual([
      "Seoul", "Busan", "Daegu", "Incheon", "Gwangju", "Daejeon", "Ulsan", "Sejong",
      "Gyeonggi", "Gangwon", "North Chungcheong", "South Chungcheong", "North Jeolla", "South Jeolla", "North Gyeongsang", "South Gyeongsang", "Jeju",
    ]);
    // a province id reads as the city it stood for (경기 → 수원), as on the Korean form
    for (const place of korea) expect(place.longitude, place.id).toBe(findPlace(place.id)!.longitude);
    expect(korea.find((p) => p.id === "gyeonggi")!.longitude).toBe(findPlace("gyeonggi-suwon")!.longitude);
  });

  it("offers every place abroad under its country, with its English name and longitude", () => {
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
    const abroad = INTL_PLACES.filter((p) => p.country !== "KR");
    expect([...abroad].sort(byId)).toEqual(ABROAD_PLACES.map((p) => ({ id: p.id, country: p.country, label: p.names.en, longitude: p.longitude })).sort(byId));
    expect(INTL_PLACE_GROUPS.find((g) => g.id === "MY")!.places.map((p) => p.label)).toEqual(["Kuala Lumpur", "George Town", "Johor Bahru", "Ipoh", "Kota Kinabalu", "Kuching"]);
  });

  it("has unique ids, none of them a Korean id, and plain English labels only", () => {
    expect(new Set(INTL_PLACES.map((p) => p.id)).size).toBe(INTL_PLACES.length);
    for (const place of ABROAD_PLACES) expect(findPlace(place.id), place.id).toBeUndefined();
    for (const text of [...INTL_COUNTRIES.map((c) => c.label), ...INTL_PLACES.map((p) => p.label)]) expect(text).toMatch(/^[A-Za-z][A-Za-z ]*$/);
  });
});

describe("findAnyPlace", () => {
  it("knows every Korean id the Korean form knows, as it is there, and every id abroad whatever the flag", () => {
    for (const on of [false, true]) {
      flag(on);
      for (const id of ["seoul", "gyeonggi", "gyeongbuk-pohang", "jeju-seogwipo"]) expect(findAnyPlace(id), id).toEqual(findPlace(id));
      for (const place of ABROAD_PLACES) expect(findAnyPlace(place.id), place.id).toEqual(place);
      for (const id of ["tokyo", "constructor", "__proto__", ""]) expect(findAnyPlace(id), id).toBeUndefined();
    }
  });
});

describe("toSajuInputIntl / sanitizeSajuFormIntl", () => {
  it("with the flag on, a Singapore birth reaches the engine on Singapore's zone and longitude", () => {
    flag(true);
    const input = toSajuInputIntl(form("sg-singapore", { year: 1975, month: 6, day: 15 }));
    expect(input).toEqual({ ...toSajuInput(form("sg-singapore", { year: 1975, month: 6, day: 15 })), place: { name: "Singapore", longitude: 103.852, timeZone: "Asia/Singapore" } });
    const chart = computeChart(input);
    expect([chart.instantUTC, chart.correctedLocalTime]).toEqual(["1975-06-15T04:30:00.000Z", "11:25"]);
    expect(toSajuInputIntl(form("my-kuching")).place).toEqual({ name: "Kuching", longitude: 110.345, timeZone: "Asia/Kuching" });
  });

  it("with the flag off, an id abroad is unknown, as on the Korean form", () => {
    flag(false);
    const input = toSajuInputIntl(form("sg-singapore"));
    expect(input).toEqual(toSajuInput(form("sg-singapore")));
    expect(input.place.longitude).toBeNaN();
    expect(() => computeChart(input)).toThrow(SajuError);
  });

  it("gives a Korean id exactly the Korean input, flag on or off", () => {
    for (const on of [false, true]) {
      flag(on);
      for (const id of [...INTL_PLACES.filter((p) => p.country === "KR").map((p) => p.id), "gyeongbuk-pohang"]) {
        expect(toSajuInputIntl(form(id)), id).toEqual(toSajuInput(form(id)));
      }
    }
  });

  it("reads a saved form with an id abroad back only with the flag on; anything else as the Korean form does", () => {
    const saved = JSON.parse(JSON.stringify(form("my-kuala-lumpur")));
    flag(true);
    expect(sanitizeSajuFormIntl(saved)).toEqual(form("my-kuala-lumpur"));
    expect(sanitizeSajuFormIntl({ ...saved, month: 13 })).toBeNull();
    expect(sanitizeSajuFormIntl({ ...saved, placeId: "tokyo" })).toBeNull();
    expect(sanitizeSajuFormIntl(null)).toBeNull();
    for (const on of [true, false]) {
      flag(on);
      for (const value of [form("seoul"), form("gyeongbuk-pohang", { timeKnown: false }), { ...form("jeju"), hour: 24 }]) {
        expect(sanitizeSajuFormIntl(JSON.parse(JSON.stringify(value)))).toEqual(sanitizeSajuForm(JSON.parse(JSON.stringify(value))));
      }
    }
    flag(false);
    expect(sanitizeSajuFormIntl(saved)).toBeNull();
  });

  it("refuses an id abroad with a lunar date (the engine computes births abroad from solar dates only); a Korean id keeps lunar", () => {
    flag(true);
    const lunar = { calendar: "lunar", isLeapMonth: false } as const;
    expect(sanitizeSajuFormIntl(JSON.parse(JSON.stringify(form("sg-singapore", lunar))))).toBeNull();
    expect(sanitizeSajuFormIntl(JSON.parse(JSON.stringify(form("seoul", lunar))))).toEqual(form("seoul", lunar));
    expect(sanitizeSajuFormIntl(JSON.parse(JSON.stringify(form("sg-singapore"))))).toEqual(form("sg-singapore"));
  });
});

describe("the Korean form and the server stay as they are with the flag on", () => {
  it("the Korean select lists its 161 places, and the Korean functions know no id abroad", () => {
    flag(true);
    expect(BIRTH_PLACE_GROUPS.flatMap((g) => g.places)).toEqual(BIRTH_PLACES);
    expect(BIRTH_PLACES).toHaveLength(161);
    expect(findPlace("sg-singapore")).toBeUndefined();
    expect(sanitizeSajuForm(form("sg-singapore"))).toBeNull();
    expect(toSajuInput(form("sg-singapore")).place.longitude).toBeNaN();
  });

  it("the API's birth validators refuse an id abroad (no paid or AI route gets a chart abroad in phase 1)", () => {
    flag(true);
    const birth = form("sg-singapore", { year: 1975, month: 6, day: 15 });
    expect(BirthBody.safeParse(form("seoul")).success).toBe(true);
    expect(BirthBody.safeParse(birth).success).toBe(false);
    expect(SajuBody.safeParse({ birth: form("seoul") }).success).toBe(true);
    expect(SajuBody.safeParse({ birth }).success).toBe(false);
    expect(NewYearBody.safeParse({ birth: form("seoul") }).success).toBe(true);
    expect(NewYearBody.safeParse({ birth }).success).toBe(false);
    const match = { me: { birth: form("seoul") }, partner: { birth: form("seoul") }, relation: "friend", ack: true };
    expect(MatchBody.safeParse(match).success).toBe(true);
    expect(MatchBody.safeParse({ ...match, me: { birth } }).success).toBe(false);
    expect(MatchBody.safeParse({ ...match, partner: { birth } }).success).toBe(false);
  });

  it("and the server's own chart refuses one that got past them", () => {
    flag(true);
    const birth = form("sg-singapore", { year: 1975, month: 6, day: 15 });
    expect("error" in checkSajuForm(birth, { year: 2026, month: 12, day: 5 })).toBe(true);
    const facts = factsFromBirth(birth, Date.parse("2026-12-05T03:00:00Z"));
    expect(facts instanceof Response && facts.status).toBe(400);
  });
});
