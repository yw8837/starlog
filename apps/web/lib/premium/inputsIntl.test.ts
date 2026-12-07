import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { MatchBody, MatchReadingBody, NewYearBody, NewYearReadingBody } from "./inputs";
import { MatchBodyIntl, MatchChapterBodyIntl, MatchReadingBodyIntl, NewYearBodyIntl, NewYearReadingBodyIntl } from "./inputsIntl";

/**
 * Plan 2026-12-07 task 5.1: the English twins of the premium bodies (lib/premium/inputs.ts) and of the 궁합 chapter body
 * (app/api/premium/match/chapter/route.ts), with BirthBodyIntl for every birth and the English name and question limits.
 * Births abroad are open here (NEXT_PUBLIC_SAJU_ABROAD=1; lib/api/inputsIntl.test.ts covers them closed).
 */

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const form = (placeId: string, patch: Partial<SajuForm> = {}): SajuForm => ({ ...DEFAULT_SAJU_FORM, placeId, timeKnown: true, hour: 12, minute: 0, ...patch });
const SG = form("sg-singapore", { year: 1975, month: 6, day: 15 });
const SEOUL = form("seoul");
const UNKNOWN = form("tokyo");
const READING = { unlock: { method: "paid" }, resume: "resume-token" } as const;
const CHAPTER = { readingId: "abcdefghij0123456789", resume: "resume-token" };

const match = (me: SajuForm, partner: SajuForm, extra: Record<string, unknown> = {}) => ({
  me: { birth: me, workStatus: "employee" },
  partner: { birth: partner, label: "Alex" },
  relation: "friend",
  concern: "We talk less these days.",
  ack: true,
  ...extra,
});

describe("MatchBodyIntl, MatchReadingBodyIntl and the chapter body", () => {
  it("take a birth in Singapore for me, for the other person, and for both", () => {
    for (const [me, partner] of [[SG, SEOUL], [SEOUL, SG], [SG, SG]] as const) {
      expect(MatchBodyIntl.safeParse(match(me, partner)).success).toBe(true);
      expect(MatchReadingBodyIntl.safeParse({ ...match(me, partner), ...READING }).success).toBe(true);
      expect(MatchChapterBodyIntl.safeParse({ ...CHAPTER, input: match(me, partner) }).success).toBe(true);
    }
  });

  it("take a Korean birth as the Korean bodies read it", () => {
    expect(MatchBodyIntl.parse(match(SEOUL, SEOUL))).toEqual(MatchBody.parse(match(SEOUL, SEOUL)));
    expect(MatchReadingBodyIntl.parse({ ...match(SEOUL, SEOUL), ...READING })).toEqual(MatchReadingBody.parse({ ...match(SEOUL, SEOUL), ...READING }));
  });

  it("refuse an unknown place for either person", () => {
    for (const [me, partner] of [[UNKNOWN, SEOUL], [SEOUL, UNKNOWN]] as const) {
      expect(MatchBodyIntl.safeParse(match(me, partner)).success).toBe(false);
      expect(MatchReadingBodyIntl.safeParse({ ...match(me, partner), ...READING }).success).toBe(false);
      expect(MatchChapterBodyIntl.safeParse({ ...CHAPTER, input: match(me, partner) }).success).toBe(false);
    }
  });

  it("refuse a name over 30 characters and a question over 150, and take them at the limit", () => {
    const partner = (label: string) => ({ birth: SEOUL, label });
    expect(MatchBodyIntl.safeParse(match(SEOUL, SEOUL, { partner: partner("A".repeat(30)) })).success).toBe(true);
    expect(MatchBodyIntl.safeParse(match(SEOUL, SEOUL, { partner: partner("A".repeat(31)) })).success).toBe(false);
    expect(MatchBodyIntl.safeParse(match(SEOUL, SEOUL, { concern: "a".repeat(150) })).success).toBe(true);
    expect(MatchBodyIntl.safeParse(match(SEOUL, SEOUL, { concern: "a".repeat(151) })).success).toBe(false);
    expect(MatchReadingBodyIntl.safeParse({ ...match(SEOUL, SEOUL, { partner: partner("A".repeat(31)) }), ...READING }).success).toBe(false);
    expect(MatchChapterBodyIntl.safeParse({ ...CHAPTER, input: match(SEOUL, SEOUL, { concern: "a".repeat(151) }) }).success).toBe(false);
  });

  it("keep the Korean rules on everything else: the consent, the relation, the way it opens", () => {
    expect(MatchBodyIntl.safeParse(match(SG, SEOUL, { ack: false })).success).toBe(false);
    expect(MatchBodyIntl.safeParse(match(SG, SEOUL, { relation: "boss" })).success).toBe(false);
    expect(MatchReadingBodyIntl.safeParse({ ...match(SG, SEOUL), unlock: { method: "free" } }).success).toBe(false);
    expect(MatchReadingBodyIntl.safeParse(match(SG, SEOUL)).success).toBe(false);
    expect(MatchChapterBodyIntl.safeParse({ readingId: "abcdefghij0123456789", sealed: "sealed-partner" }).success).toBe(true);
    expect(MatchChapterBodyIntl.safeParse({ ...CHAPTER, readingId: "not-an-id", input: match(SG, SEOUL) }).success).toBe(false);
  });

  it("take control and format characters out of the name and the question, never refusing for them (review 2026-12-07)", () => {
    const parsed = MatchBodyIntl.parse(match(SEOUL, SEOUL, { partner: { birth: SEOUL, label: "Al\u0000ex\u202E\u0007" }, concern: "Will\u200B he\ncall?\u202E" }));
    expect(parsed.partner.label).toBe("Alex");
    // a line break becomes a space, so no two words join before the crisis check reads them
    expect(parsed.concern).toBe("Will he call?");
    expect(MatchBodyIntl.parse(match(SEOUL, SEOUL, { partner: { birth: SEOUL, label: "Mary Jane" } })).partner.label).toBe("Mary Jane");
    // the limit counts what is left
    expect(MatchBodyIntl.safeParse(match(SEOUL, SEOUL, { partner: { birth: SEOUL, label: `${"A".repeat(30)}\u200B` } })).success).toBe(true);
    expect(MatchReadingBodyIntl.parse({ ...match(SEOUL, SEOUL, { concern: "ok\u0000" }), ...READING }).concern).toBe("ok");
  });

  it("leave the Korean MatchBody refusing the Singapore birth, and its 10-character name", () => {
    expect(MatchBody.safeParse(match(SG, SEOUL)).success).toBe(false);
    expect(MatchBody.safeParse(match(SEOUL, SG)).success).toBe(false);
    expect(MatchBody.safeParse(match(SEOUL, SEOUL, { partner: { birth: SEOUL, label: "A".repeat(11) } })).success).toBe(false);
    expect(MatchBody.safeParse(match(SEOUL, SEOUL, { concern: "a".repeat(61) })).success).toBe(false);
  });
});

describe("NewYearBodyIntl and NewYearReadingBodyIntl", () => {
  it("take a birth in Singapore and a Korean one; refuse an unknown place", () => {
    for (const birth of [SG, SEOUL]) {
      expect(NewYearBodyIntl.safeParse({ birth, loveStatus: "single" }).success).toBe(true);
      expect(NewYearReadingBodyIntl.safeParse({ birth, ...READING }).success).toBe(true);
    }
    expect(NewYearBodyIntl.safeParse({ birth: UNKNOWN }).success).toBe(false);
    expect(NewYearReadingBodyIntl.safeParse({ birth: UNKNOWN, ...READING }).success).toBe(false);
  });

  it("read a Korean birth as the Korean bodies do, and leave those refusing Singapore", () => {
    expect(NewYearBodyIntl.parse({ birth: SEOUL, workStatus: "student" })).toEqual(NewYearBody.parse({ birth: SEOUL, workStatus: "student" }));
    expect(NewYearReadingBodyIntl.parse({ birth: SEOUL, ...READING })).toEqual(NewYearReadingBody.parse({ birth: SEOUL, ...READING }));
    expect(NewYearBody.safeParse({ birth: SG }).success).toBe(false);
    expect(NewYearReadingBodyIntl.safeParse({ birth: SG, unlock: { method: "free" } }).success).toBe(false);
  });
});
