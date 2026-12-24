import { createLocalStore } from "@/lib/sessionStore";

/** What this device remembers, so the question never nags: on how many days it was seen, the last of them, and an answer. */
export interface OpinionMark {
  days: number;
  last: string;
  answered?: true;
}

/** Quiet this long after an answer, or after the last of DAYS_MAX days without one. */
const QUIET_DAYS = 90;
const DAYS_MAX = 3;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const daysSince = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Whether to ask on `today` (a KST date). */
export function opinionDue(mark: OpinionMark | null, today: string): boolean {
  if (!mark || daysSince(mark.last, today) >= QUIET_DAYS) return true;
  if (mark.answered) return false;
  return mark.last === today || mark.days < DAYS_MAX;
}

/** The mark once the question was on screen on `today`; the same object when that day is counted already. */
export function opinionSeen(mark: OpinionMark | null, today: string): OpinionMark {
  if (!mark || daysSince(mark.last, today) >= QUIET_DAYS) return { days: 1, last: today };
  return mark.last === today ? mark : { ...mark, days: mark.days + 1, last: today };
}

function parseMark(value: unknown): OpinionMark | null {
  if (typeof value !== "object" || value === null) return null;
  const { days, last, answered } = value as Record<string, unknown>;
  if (typeof days !== "number" || typeof last !== "string" || !DAY.test(last)) return null;
  return { days, last, ...(answered === true ? { answered } : {}) };
}

export const opinionStore = createLocalStore<OpinionMark>("starlog.opinion", parseMark);
