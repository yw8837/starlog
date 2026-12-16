import { ABROAD_PLACES } from "@starlog/core";
import { WESTERN_PLACES } from "@starlog/core/west";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BirthBody } from "@/lib/api/inputs";
import { sanitizeSajuFormIntl } from "@/lib/birthPlacesIntl";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { BirthBodyIntl, EN_NAME_MAX, EN_QUESTION_MAX } from "./inputsIntl";

/**
 * Plan 2026-12-07 task 5.1: the English twin of BirthBody takes a birth abroad; the Korean schema stays as it is. Births
 * abroad are open here (NEXT_PUBLIC_SAJU_ABROAD=1) unless a case turns them off.
 */

const form = (placeId: string, patch: Partial<SajuForm> = {}): SajuForm => ({ ...DEFAULT_SAJU_FORM, placeId, timeKnown: true, hour: 12, minute: 0, ...patch });
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("BirthBodyIntl, a place abroad only where the server computes it (review 2026-12-07)", () => {
  it("refuses a lunar date abroad, and any place abroad while births abroad are closed; a Korean id either way", () => {
    expect(BirthBodyIntl.safeParse(form("sg-singapore", { calendar: "lunar" })).success).toBe(false);
    expect(BirthBodyIntl.safeParse(form("seoul", { calendar: "lunar" })).success).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    for (const place of [...ABROAD_PLACES, ...WESTERN_PLACES]) expect(BirthBodyIntl.safeParse(form(place.id)).success, place.id).toBe(false);
    expect(BirthBodyIntl.safeParse(form("seoul")).success).toBe(true);
  });

  it("agrees with the English form's sanitizeSajuFormIntl, flag on and off", () => {
    for (const on of ["1", ""]) {
      vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", on);
      for (const body of [form("sg-singapore"), form("sg-singapore", { calendar: "lunar" }), form("my-kuala-lumpur"), form("seoul", { calendar: "lunar" })]) {
        expect(BirthBodyIntl.safeParse(body).success, `${on} ${body.placeId} ${body.calendar}`).toBe(sanitizeSajuFormIntl(body) !== null);
      }
    }
  });

  it("puts the issue on placeId, in English", () => {
    const issues = BirthBodyIntl.safeParse(form("sg-singapore", { calendar: "lunar" })).error?.issues ?? [];
    expect(issues.map((issue) => issue.path)).toEqual([["placeId"]]);
    for (const issue of issues) expect(issue.message).not.toMatch(HANGUL);
  });
});

describe("BirthBodyIntl", () => {
  it("takes Singapore and every other place abroad", () => {
    expect(BirthBodyIntl.safeParse(form("sg-singapore")).success).toBe(true);
    for (const place of [...ABROAD_PLACES, ...WESTERN_PLACES]) expect(BirthBodyIntl.safeParse(form(place.id)).success, place.id).toBe(true);
  });

  it("takes a Korean id, a 시·군 and a province id from before, exactly as BirthBody reads it", () => {
    for (const id of ["seoul", "gyeongbuk-pohang", "gyeonggi", "jeju"]) {
      const body = form(id, { calendar: "lunar", isLeapMonth: false });
      expect(BirthBodyIntl.parse(body), id).toEqual(BirthBody.parse(body));
    }
  });

  it("refuses an unknown id", () => {
    for (const id of ["tokyo", "constructor", "__proto__", "", "SG-SINGAPORE"]) expect(BirthBodyIntl.safeParse(form(id)).success, id).toBe(false);
  });

  it("keeps every other rule of BirthBody (date range, hour, gender)", () => {
    for (const patch of [{ year: 1799 }, { month: 13 }, { hour: 24 }, { gender: "other" }]) {
      expect(BirthBodyIntl.safeParse({ ...form("sg-singapore"), ...patch }).success, JSON.stringify(patch)).toBe(false);
    }
  });

  it("leaves the Korean BirthBody refusing an id abroad", () => {
    expect(BirthBody.safeParse(form("sg-singapore")).success).toBe(false);
    expect(BirthBody.safeParse(form("seoul")).success).toBe(true);
  });
});

describe("the English length limits", () => {
  it("are 30 characters for a name and 150 for a one-line question (the Korean 10 and 60, for Latin letters)", () => {
    expect([EN_NAME_MAX, EN_QUESTION_MAX]).toEqual([30, 150]);
  });
});
