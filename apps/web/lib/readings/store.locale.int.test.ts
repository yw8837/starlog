import { describe, expect, it } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { insertReadingStatement, listReadings, newReadingId, readingForUser, updateReadingChapter, type ReadingLocale, type ServerChapter } from "./store";

/**
 * Plan 2026-12-07 task 6.9 (design 5.11): a saved reading carries its language (migration 0030). Old and Korean rows read 'ko';
 * an English one is written 'en', listed and opened in English only, and never shown or opened from the Korean side, nor the
 * reverse.
 */

const SECRET = "account-secret-for-reading-locale-0123456789";

const chapter = (question: string): ServerChapter => ({
  kind: "tarot", question, conditions: [], note: "", cards: [], reading: { verdict: question }, chapterToken: "token", createdAt: 1, turns: [], followUpsLeft: 3,
});

async function setup(): Promise<D1Binding> {
  const db = migratedTestD1();
  await db.prepare("INSERT INTO users (id, kakao_key, nickname, customer_key, created_at, last_login_at) VALUES ('u_1', 'k_u_1', '별', 'c_u_1', 0, 0)").run();
  return db;
}

async function save(db: D1Binding, question: string, now: number, locale?: ReadingLocale): Promise<string> {
  const id = newReadingId();
  await (await insertReadingStatement(db, SECRET, { id, userId: "u_1", productId: "tarot", source: "paid", unlockId: null, chapter: chapter(question), now, ...(locale ? { locale } : {}) })).run();
  return id;
}

const localeOf = async (db: D1Binding, id: string) => (await db.prepare("SELECT locale FROM readings WHERE id = ?").bind(id).first<{ locale: string }>())?.locale;

describe("saved readings by language", () => {
  it("reads 'ko' for a row saved before the column was written, and for a Korean save that names no language", async () => {
    const db = await setup();
    // As a deploy before task 6.9 saved it: no locale column named.
    await db
      .prepare("INSERT INTO readings (id, user_id, kind, product_id, source, unlock_id, payload, key_version, created_at, updated_at) VALUES ('old00000000000000000', 'u_1', 'tarot', 'tarot', 'paid', NULL, 'x', 1, 5, 5)")
      .run();
    expect(await localeOf(db, "old00000000000000000")).toBe("ko");
    expect(await localeOf(db, await save(db, "Korean", 10))).toBe("ko");
    expect(await localeOf(db, await save(db, "Korean named", 11, "ko"))).toBe("ko");
  });

  it("round-trips an English reading: written 'en', listed and opened in English", async () => {
    const db = await setup();
    const id = await save(db, "English", 20, "en");
    expect(await localeOf(db, id)).toBe("en");
    expect((await readingForUser(db, SECRET, "u_1", id, "en"))?.chapter.question).toBe("English");
    expect((await listReadings(db, SECRET, "u_1", { locale: "en" })).readings.map((r) => r.id)).toEqual([id]);
  });

  it("keeps the two lists apart: the Korean list (the default) never shows an English reading, nor the English list a Korean one", async () => {
    const db = await setup();
    const ko = await save(db, "Korean", 10);
    const en = await save(db, "English", 20, "en");
    expect((await listReadings(db, SECRET, "u_1")).readings.map((r) => r.id)).toEqual([ko]);
    expect((await listReadings(db, SECRET, "u_1", { locale: "ko" })).readings.map((r) => r.id)).toEqual([ko]);
    expect((await listReadings(db, SECRET, "u_1", { locale: "en" })).readings.map((r) => r.id)).toEqual([en]);
  });

  it("pages within one language: the cursor never brings the other language in", async () => {
    const db = await setup();
    const older = await save(db, "Korean older", 10);
    await save(db, "English between", 15, "en");
    const newer = await save(db, "Korean newer", 20);
    const first = await listReadings(db, SECRET, "u_1", { limit: 1 });
    expect(first.readings.map((r) => r.id)).toEqual([newer]);
    const second = await listReadings(db, SECRET, "u_1", { limit: 1, before: first.next! });
    expect(second.readings.map((r) => r.id)).toEqual([older]);
  });

  it("opening a reading by id from the other language is not found, both ways; so is rewriting it", async () => {
    const db = await setup();
    const ko = await save(db, "Korean", 10);
    const en = await save(db, "English", 20, "en");
    expect(await readingForUser(db, SECRET, "u_1", en)).toBeNull();
    expect(await readingForUser(db, SECRET, "u_1", ko, "en")).toBeNull();
    expect(await readingForUser(db, SECRET, "u_1", ko)).not.toBeNull();
    const turn = (c: ServerChapter) => ({ ...c, turns: [{ question: "q", answer: "a" }] });
    expect(await updateReadingChapter(db, SECRET, "u_1", en, turn, 30)).toBe(false);
    expect(await updateReadingChapter(db, SECRET, "u_1", en, turn, 30, "en")).toBe(true);
    expect((await readingForUser(db, SECRET, "u_1", en, "en"))?.chapter.turns).toEqual([{ question: "q", answer: "a" }]);
  });
});
