/**
 * An English compatibility reading's follow-up chapter, kept in this browser only (plan 2026-12-07 task 8.4; the Korean compatibility
 * reading's rule, owner 2026-10-16): the account's copy carries no chapter token, because the token carries the other person's birth
 * details (sealed so only the server opens them). The browser the reading was written in keeps the token and the reading it was
 * issued with, with the questions asked since (the server keeps no turns of a compatibility reading). Gone after 30 days
 * (PREMIUM_CHAPTER_TTL_MS, held equal in followupTtl.test.ts), when the token has expired anyway.
 */

export const MATCH_DEVICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface MatchDeviceChapter {
  chapterToken: string;
  reading: unknown;
  turns: Array<{ question: string; answer: string }>;
  /** questions left, once one was asked here (before that, the account copy's count) */
  followUpsLeft?: number;
  /** when the reading was written (ms) */
  createdAt: number;
}

const key = (readingId: string) => `starlog.en.match-chapter.${readingId}`;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The kept chapter of `readingId`, or null (none, unreadable, or past its 30 days, which removes it). */
export function readMatchChapter(readingId: string, now = Date.now()): MatchDeviceChapter | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(readingId)) ?? "null");
    if (!isRecord(value) || typeof value.chapterToken !== "string" || !value.chapterToken || typeof value.createdAt !== "number" || !Array.isArray(value.turns)) return null;
    if (now - value.createdAt >= MATCH_DEVICE_TTL_MS) {
      localStorage.removeItem(key(readingId));
      return null;
    }
    const turns = value.turns.filter((t): t is { question: string; answer: string } => isRecord(t) && typeof t.question === "string" && typeof t.answer === "string");
    const left = typeof value.followUpsLeft === "number" ? { followUpsLeft: value.followUpsLeft } : {};
    return { chapterToken: value.chapterToken, reading: value.reading, turns, createdAt: value.createdAt, ...left };
  } catch {
    return null;
  }
}

/** Keeps (or replaces) the chapter of `readingId`. False when the browser would not keep it. */
export function keepMatchChapter(readingId: string, chapter: MatchDeviceChapter): boolean {
  try {
    localStorage.setItem(key(readingId), JSON.stringify(chapter));
    return true;
  } catch {
    return false;
  }
}
