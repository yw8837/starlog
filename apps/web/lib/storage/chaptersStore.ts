import { createLocalStore } from "@/lib/sessionStore";
import { clearMatchSeals, keepMatchSeals } from "./matchSeals";

/**
 * 내 기록's localStorage (the one store chapters.ts reads and writes) and the logout filter, apart from chapters.ts: that
 * module reads lib/premium, which no English page may reach (lib/i18n/enLinks.test.tsx), and the English account page
 * takes the account's readings off this device too.
 */

export const CHAPTERS_KEY = "starlog.chapters";

/**
 * What localStorage holds: `{v: 1, chapters: [...]}`. The entries stay as stored (raw), so a
 * save, update or delete touches only its own entry and never drops one this version cannot read
 * (a reading's only copy). The first versions stored a bare array; it reads as v1.
 */
export interface Envelope {
  v: 1;
  chapters: unknown[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const parseEnvelope = (value: unknown): Envelope | null => {
  if (Array.isArray(value)) return { v: 1, chapters: value };
  if (isRecord(value) && value.v === 1 && Array.isArray(value.chapters)) return { v: 1, chapters: value.chapters };
  return null;
};

export const chaptersStore = createLocalStore<Envelope>(CHAPTERS_KEY, parseEnvelope);

/**
 * After a logout or the account's deletion: every chapter that came from or went to the account
 * (it has a serverId) leaves this device, so the next person on a shared phone does not see its
 * birth data or questions. Chapters opened here without the account stay. Returns how many left.
 * A 궁합's sealed partner stays behind on its own after a logout (matchSeals.ts), so this device can ask follow-ups
 * again; after the account's deletion (`keepSeals: false`) nothing stays (review 2026-10-17 #5).
 */
export function removeServerChapters({ keepSeals = true }: { keepSeals?: boolean } = {}): number {
  const entries = chaptersStore.read()?.chapters ?? [];
  if (keepSeals) keepMatchSeals(entries);
  else clearMatchSeals();
  const kept = entries.filter((entry) => !(isRecord(entry) && "serverId" in entry));
  if (kept.length !== entries.length) chaptersStore.save({ v: 1, chapters: kept });
  return entries.length - kept.length;
}
