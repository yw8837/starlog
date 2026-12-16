import { ABROAD_PLACES, sajuAbroadEnabled, type AbroadPlace, type SajuInput } from "@starlog/core";
// Also pins the US, UK, Canadian and Australian zones for computeChart (packages/core/src/saju/west.ts): English code only.
import { BORROWED_ZONE_HISTORY, WESTERN_PLACES } from "@starlog/core/west";
import { LEGACY_PLACE_IDS } from "./birthPlaces";
import { BIRTH_PLACE_GROUPS, findPlace, sanitizeSajuForm, toSajuInput, type BirthPlace, type SajuForm } from "./sajuForm";

/**
 * Birthplaces for the English saju form (plan 2026-12-02 4.4; the US, the UK, Canada and Australia from 2026-12-15): country, then place. English pages only: no Korean page
 * or component imports this module, so no English string reaches a Korean client bundle (scripts/check-client-bundle.mjs).
 *
 * Korea offers the 8 cities of the Korean select's first group (Seoul, Busan, Daegu, Incheon, Gwangju, Daejeon, Ulsan,
 * Sejong) and the 9 province ids of LEGACY_PLACE_IDS, each at the longitude the Korean
 * form already gives that id (a province at the city it stands for). Places abroad are core ABROAD_PLACES and
 * WESTERN_PLACES (@starlog/core/west, which no Korean code imports) with their English names. Both lists' longitudes come from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0; the objects
 * are named in lib/birthPlaces.ts, packages/core/src/saju/abroadPlaces.ts and west.ts): where this list is first rendered
 * (Stage 5.1) the page must show that credit, as the Korean select does with BIRTH_PLACE_CREDIT_URL.
 *
 * Korean requests stay Korean-only: the API validates their births with the Korean findPlace (lib/api/inputs.ts
 * BirthBody) and the server computes them with toSajuInput (checkSajuForm's default). An English request is validated
 * with findAnyPlace (lib/api/inputsIntl.ts, lib/premium/inputsIntl.ts) and computed with toSajuInputIntl, which its
 * route passes to checkSajuForm (plan 2026-12-07 tasks 5.1, 5.2). Ids abroad are computed here, by the English form's
 * own toSajuInputIntl and sanitizeSajuFormIntl, and only with NEXT_PUBLIC_SAJU_ABROAD=1. Labels are drafts.
 */

export type IntlCountry = "KR" | AbroadPlace["country"];

/** By likely audience (owner decision 2026-12-15): the US, the UK, Canada and Australia, then Asia; South Korea stays, last. */
export const INTL_COUNTRIES: readonly { id: IntlCountry; label: string }[] = Object.freeze([
  { id: "US", label: "United States" },
  { id: "GB", label: "United Kingdom" },
  { id: "CA", label: "Canada" },
  { id: "AU", label: "Australia" },
  { id: "SG", label: "Singapore" },
  { id: "MY", label: "Malaysia" },
  { id: "JP", label: "Japan" },
  { id: "TW", label: "Taiwan" },
  { id: "HK", label: "Hong Kong" },
  { id: "KR", label: "South Korea" },
]);

export interface IntlPlace {
  id: string;
  country: IntlCountry;
  label: string;
  /** degrees east */
  longitude: number;
}

/** English names of the Korean ids the English form offers: the 8 cities of the Korean select's first group, then the provinces. */
const KOREA_LABELS: Readonly<Record<string, string>> = {
  seoul: "Seoul", busan: "Busan", daegu: "Daegu", incheon: "Incheon", gwangju: "Gwangju", daejeon: "Daejeon", ulsan: "Ulsan", sejong: "Sejong",
  gyeonggi: "Gyeonggi", gangwon: "Gangwon", chungbuk: "North Chungcheong", chungnam: "South Chungcheong", jeonbuk: "North Jeolla",
  jeonnam: "South Jeolla", gyeongbuk: "North Gyeongsang", gyeongnam: "South Gyeongsang", jeju: "Jeju",
};

const KOREA_IDS = [...BIRTH_PLACE_GROUPS[0]!.places.map((place) => place.id), ...Object.keys(LEGACY_PLACE_IDS)];

const ABROAD: readonly AbroadPlace[] = [...ABROAD_PLACES, ...WESTERN_PLACES];

const PLACES: readonly IntlPlace[] = [
  ...KOREA_IDS.map((id): IntlPlace => ({ id, country: "KR", label: KOREA_LABELS[id]!, longitude: findPlace(id)!.longitude })),
  ...ABROAD.map((place): IntlPlace => ({ id: place.id, country: place.country, label: place.names.en, longitude: place.longitude })),
];

/** Every place of the English form, in the countries' order. */
export const INTL_PLACES: readonly IntlPlace[] = Object.freeze(INTL_COUNTRIES.flatMap((country) => PLACES.filter((place) => place.country === country.id)));

/** The country select, each country with its places. */
export const INTL_PLACE_GROUPS: readonly { id: IntlCountry; label: string; places: readonly IntlPlace[] }[] = Object.freeze(
  INTL_COUNTRIES.map((country) => ({ ...country, places: INTL_PLACES.filter((place) => place.country === country.id) })),
);

const abroadPlace = (id: string): AbroadPlace | undefined => ABROAD.find((place) => place.id === id);

/** A Korean id as the Korean form reads it (lib/sajuForm.ts findPlace), else a place abroad, whatever the flag. */
export function findAnyPlace(id: string): BirthPlace | AbroadPlace | undefined {
  return findPlace(id) ?? abroadPlace(id);
}

/**
 * The note for a birth in a city read by another city's clock rules (@starlog/core/west BORROWED_ZONE_HISTORY), before the
 * year those rules may not have been its own; null otherwise. English names, for the English form (review 2026-12-17).
 */
export function borrowedClockNote(placeId: string, year: number | null): { city: string; zoneCity: string; before: number } | null {
  const borrowed = BORROWED_ZONE_HISTORY[placeId];
  const city = WESTERN_PLACES.find((place) => place.id === placeId)?.names.en;
  if (!borrowed || !city || year === null || year >= borrowed.before) return null;
  return { city, zoneCity: borrowed.zoneCity, before: borrowed.before };
}

/**
 * toSajuInput, plus a place abroad (its zone and longitude) when the flag is on; otherwise exactly the Korean input.
 * Pass only a form that went through sanitizeSajuFormIntl: this does not check the calendar (the engine refuses a lunar date abroad in Korean).
 */
export function toSajuInputIntl(form: SajuForm): SajuInput {
  const abroad = sajuAbroadEnabled() ? abroadPlace(form.placeId) : undefined;
  if (!abroad) return toSajuInput(form);
  return { ...toSajuInput(form), place: { name: abroad.names.en, longitude: abroad.longitude, timeZone: abroad.timeZone } };
}

/**
 * Whether the server computes a birth at `placeId` from a `calendar` date: any Korean id; a place abroad only with the flag
 * on and a solar date (the engine refuses a lunar one abroad with UNSUPPORTED_CALENDAR). The one rule of
 * sanitizeSajuFormIntl and of the English API's BirthBodyIntl (lib/api/inputsIntl.ts), so the two cannot drift.
 */
export function intlBirthPlaceOk(placeId: string, calendar: SajuForm["calendar"]): boolean {
  if (findPlace(placeId)) return true;
  return abroadPlace(placeId) !== undefined && sajuAbroadEnabled() && calendar === "solar";
}

/**
 * sanitizeSajuForm, plus a place abroad where intlBirthPlaceOk allows it: the rest of the form is checked exactly as the
 * Korean one.
 */
export function sanitizeSajuFormIntl(value: unknown): SajuForm | null {
  const placeId = typeof value === "object" && value !== null ? (value as Record<string, unknown>).placeId : undefined;
  if (typeof placeId !== "string" || findPlace(placeId)) return sanitizeSajuForm(value);
  const form = sanitizeSajuForm({ ...(value as object), placeId: "seoul" });
  return form && intlBirthPlaceOk(placeId, form.calendar) ? { ...form, placeId } : null;
}
