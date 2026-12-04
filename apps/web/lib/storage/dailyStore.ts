import { createLocalStore } from "@/lib/sessionStore";

/**
 * 오늘의 한 장's localStorage (the one store daily.ts reads and writes) and its clearing, apart from daily.ts: that module
 * checks a kept card through lib/reading/validate (@starlog/core's cards, the saju topics' Korean headings), which the
 * English account page, taking today's card off the device at sign-out, must not bring into its bundle.
 */

export const DAILY_KEY = "starlog.daily";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** What localStorage holds, as JSON gave it (an object, else nothing): daily.ts checks it before anything shows it. */
export const rawDailyStore = createLocalStore<Record<string, unknown>>(DAILY_KEY, (value) => (isRecord(value) ? value : null));

export function clearDaily() {
  rawDailyStore.clear();
}
