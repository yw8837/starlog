import "server-only";
import { READING_KEY_VERSION, openJson, sealJson } from "@/lib/account/secrets";
import type { D1Binding, D1Statement } from "@/lib/db/d1";
import type { PremiumId } from "@/lib/premium/products";
import { keyedHash } from "@/lib/security/sign";

/**
 * Readings kept in the account (spec 5.7). A reading opened with 결제, the signup gift or the owner pass
 * while logged in is saved automatically. Account sync (from SYNC_REVISION_DATE, lib/legal.ts): so is a
 * 오픈 기념 무료 reading (origin 'opening'), and a reading a device kept moves in when its user asks
 * (origin 'moved', lib/readings/move.ts).
 * - The payload is the chapter exactly as the device stores it (lib/storage/chapters.ts), sealed
 *   with AES-GCM under the row's key_version and bound to the row (`${userId}:${id}` as additional
 *   data: copied or moved to another row, it does not open). It holds the question, note or birth data.
 * - Two identical readings are two rows: each is a purchase. One unlock saves at most one row.
 * - Nothing is saved for a deleted account.
 */

export type ReadingSource = "paid" | "free" | "owner";
/**
 * The language a saved reading belongs to (migration 0030, plan 2026-12-07 task 6.9, design 5.11): every reading saved before
 * it, and every Korean one, is 'ko'. Lists and opens filter by it, so a reading is never shown or opened in the other language.
 */
export type ReadingLocale = "ko" | "en";
/** Where a saved reading came from (migration 0015); none: opened and saved with a purchase, the gift or the owner pass. */
export type ReadingOrigin = "opening" | "moved";

/** A chapter as the device keeps it (StoredChapter) without its local id. */
export interface ServerChapter {
  kind: "tarot" | "saju" | PremiumId;
  reading: Record<string, unknown>;
  chapterToken: string;
  createdAt: number;
  turns: Array<{ question: string; answer: string }>;
  followUpsLeft: number;
  [key: string]: unknown;
}

export interface SavedReading {
  id: string;
  createdAt: number;
  chapter: ServerChapter;
}

/** 20 characters of [a-z0-9]: also a valid device chapter id. */
/** What a reading's payload is bound to (the AES-GCM additional data). */
const sealedFor = (userId: string, id: string) => `${userId}:${id}`;

export function newReadingId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

/**
 * The id of a reading kept from a chapter (오픈 기념 무료 while logged in, or moved from a device): one per account and
 * chapter (chapterToken.ts chapterIdOf), so keeping the same chapter again, from a retry or another device, finds the
 * same row (ON CONFLICT DO NOTHING) instead of adding a copy. Keyed with the account secret: nobody can name another's.
 */
export async function chapterReadingId(secret: string, userId: string, chapterId: string): Promise<string> {
  const hash = await keyedHash(`${userId}:${chapterId}`, secret, "starlog-reading-id-v1");
  return Array.from(hash.slice(0, 20), (c) => (c.charCodeAt(0) % 36).toString(36)).join("");
}

/**
 * The INSERT for a reading, for a live account only (a deleted one gets nothing). A second insert
 * for the same unlock does nothing (ON CONFLICT DO NOTHING), so a retried delivery never fails on
 * its own first save. `whileReserved` (P5 premium): only while its unlock is still reserved, so in
 * deliverUnlock's batch the reading is saved exactly when its spend is.
 */
export async function insertReadingStatement(
  db: D1Binding,
  secret: string,
  input: {
    id: string; userId: string; productId: string; source: ReadingSource; unlockId: string | null; chapter: ServerChapter; now: number; whileReserved?: boolean;
    origin?: ReadingOrigin;
    /** "en" for an English reading; Korean ones name none and save as before (the column's default is 'ko') */
    locale?: ReadingLocale;
  },
): Promise<D1Statement> {
  const held = input.whileReserved ? " AND EXISTS (SELECT 1 FROM unlocks WHERE id = ? AND status = 'reserved')" : "";
  // origin is named only when there is one: a purchase, the gift or the owner pass saves as before the column existed,
  // so a deploy that runs ahead of its migration still saves them (only account sync's writes need it).
  const [originColumn, originValue] = input.origin ? [", origin", ", ?"] : ["", ""];
  const english = input.locale === "en";
  const [localeColumn, localeValue] = english ? [", locale", ", ?"] : ["", ""];
  return db
    .prepare(
      `INSERT INTO readings (id, user_id, kind, product_id, source, unlock_id, payload, key_version, created_at, updated_at${originColumn}${localeColumn})
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${originValue}${localeValue}
       WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL)${held}
       ON CONFLICT DO NOTHING`,
    )
    .bind(
      input.id,
      input.userId,
      input.chapter.kind,
      input.productId,
      input.source,
      input.unlockId,
      await sealJson(input.chapter, secret, sealedFor(input.userId, input.id)),
      READING_KEY_VERSION,
      input.now,
      input.now,
      ...(input.origin ? [input.origin] : []),
      ...(english ? ["en"] : []),
      input.userId,
      ...(input.whileReserved ? [input.unlockId] : []),
    );
}

interface Row {
  id: string;
  created_at: number;
  payload: string;
  key_version: number;
}

async function open(row: Row, secret: string, userId: string): Promise<SavedReading | null> {
  const chapter = await openJson<ServerChapter>(row.payload, secret, sealedFor(userId, row.id), row.key_version);
  if (!chapter) {
    console.error(JSON.stringify({ evt: "readings.unreadable", id: row.id, keyVersion: row.key_version }));
    return null;
  }
  return { id: row.id, createdAt: row.created_at, chapter };
}

/** Readings per page of GET /api/readings. */
export const READINGS_PAGE = 50;

const cursorOf = (row: Row) => `${row.created_at}.${row.id}`;

function parseCursor(cursor: string | undefined): [number, string] | null {
  const match = cursor ? /^(\d{1,16})\.([a-z0-9]{20})$/.exec(cursor) : null;
  return match ? [Number(match[1]), match[2]!] : null;
}

/** My readings in one language (Korean unless asked), newest first, a page at a time: `next` continues after the last one (null at the end). */
export async function listReadings(
  db: D1Binding,
  secret: string,
  userId: string,
  options: { before?: string; limit?: number; locale?: ReadingLocale } = {},
): Promise<{ readings: SavedReading[]; next: string | null }> {
  const limit = Math.min(Math.max(options.limit ?? READINGS_PAGE, 1), READINGS_PAGE);
  const after = parseCursor(options.before);
  const locale = options.locale ?? "ko";
  const { results } = await (after
    ? db
        .prepare(
          `SELECT id, created_at, payload, key_version FROM readings
           WHERE user_id = ? AND locale = ? AND (created_at < ? OR (created_at = ? AND id < ?))
           ORDER BY created_at DESC, id DESC LIMIT ?`,
        )
        .bind(userId, locale, after[0], after[0], after[1], limit + 1)
    : db
        .prepare("SELECT id, created_at, payload, key_version FROM readings WHERE user_id = ? AND locale = ? ORDER BY created_at DESC, id DESC LIMIT ?")
        .bind(userId, locale, limit + 1)
  ).all<Row>();
  const page = results.slice(0, limit);
  const readings: SavedReading[] = [];
  for (const row of page) {
    const saved = await open(row, secret, userId);
    if (saved) readings.push(saved);
  }
  return { readings, next: results.length > limit ? cursorOf(page[page.length - 1]!) : null };
}

/** One of my readings in one language (Korean unless asked): a reading of the other language is not found. */
export async function readingForUser(db: D1Binding, secret: string, userId: string, id: string, locale: ReadingLocale = "ko"): Promise<SavedReading | null> {
  const row = await db
    .prepare("SELECT id, created_at, payload, key_version FROM readings WHERE id = ? AND user_id = ? AND locale = ?")
    .bind(id, userId, locale)
    .first<Row>();
  return row ? open(row, secret, userId) : null;
}

/** The row is there (the settlement's recover(): a save whose answer was lost). */
export async function readingExists(db: D1Binding, userId: string, id: string): Promise<boolean> {
  return Boolean(await db.prepare("SELECT 1 AS x FROM readings WHERE id = ? AND user_id = ?").bind(id, userId).first());
}

/** Rewrites a saved chapter (follow-up turns, the newer chapter token). False when it is not this user's, or of another language. */
export async function updateReadingChapter(
  db: D1Binding,
  secret: string,
  userId: string,
  id: string,
  update: (chapter: ServerChapter) => ServerChapter,
  now: number,
  locale: ReadingLocale = "ko",
): Promise<boolean> {
  const saved = await readingForUser(db, secret, userId, id, locale);
  if (!saved) return false;
  const result = await db
    .prepare("UPDATE readings SET payload = ?, key_version = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .bind(await sealJson(update(saved.chapter), secret, sealedFor(userId, id)), READING_KEY_VERSION, now, id, userId)
    .run();
  return result.meta?.changes === 1;
}

export async function deleteReading(db: D1Binding, userId: string, id: string): Promise<boolean> {
  const result = await db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").bind(id, userId).run();
  return result.meta?.changes === 1;
}

export async function deleteAllReadings(db: D1Binding, userId: string): Promise<number> {
  return (await db.prepare("DELETE FROM readings WHERE user_id = ?").bind(userId).run()).meta?.changes ?? 0;
}
