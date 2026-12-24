import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { randomId } from "@/lib/security/sign";
import type { OpinionPlace, OpinionReason, OwnerOpinions } from "./shared";

/** 의견 칸 rows and the forms' daily counts (migrations/0032_opinions_deck_news.sql). Nothing here logs. */

/** The new row's id: random, handed to the one screen that asked, so a line can follow its reason. */
export async function addOpinion(db: D1Binding, opinion: { place: OpinionPlace; reason: OpinionReason; day: string }): Promise<string> {
  const id = randomId(16);
  await db.prepare("INSERT INTO opinions (id, place, reason, day) VALUES (?, ?, ?, ?)").bind(id, opinion.place, opinion.reason, opinion.day).run();
  return id;
}

/** Adds the one line to an opinion, once. False when there is no such opinion or it has its line. */
export async function addOpinionNote(db: D1Binding, id: string, note: string): Promise<boolean> {
  const result = await db.prepare("UPDATE opinions SET note = ? WHERE id = ? AND note IS NULL").bind(note, id).run();
  return (result.meta?.changes ?? 0) > 0;
}

export async function removeOpinion(db: D1Binding, id: string): Promise<boolean> {
  const result = await db.prepare("DELETE FROM opinions WHERE id = ?").bind(id).run();
  return (result.meta?.changes ?? 0) > 0;
}

/** One more device saw the form `name` on `day`. */
export async function countSeen(db: D1Binding, name: string, day: string): Promise<void> {
  await db.prepare("INSERT INTO seen_counts (day, name, n) VALUES (?, ?, 1) ON CONFLICT (day, name) DO UPDATE SET n = n + 1").bind(day, name).run();
}

const NOTES_SHOWN = 200;

export async function ownerOpinions(db: D1Binding): Promise<OwnerOpinions> {
  const counts = await db.prepare("SELECT place, reason, COUNT(*) AS n FROM opinions GROUP BY place, reason").all<OwnerOpinions["counts"][number]>();
  const notes = await db
    .prepare("SELECT id, place, reason, note, day FROM opinions WHERE note IS NOT NULL ORDER BY day DESC, rowid DESC LIMIT ?")
    .bind(NOTES_SHOWN + 1)
    .all<OwnerOpinions["notes"][number]>();
  const seen = await db.prepare("SELECT name, SUM(n) AS n FROM seen_counts GROUP BY name").all<{ name: string; n: number }>();
  const deck = await db.prepare("SELECT COUNT(*) AS n FROM deck_news").first<{ n: number }>();
  return {
    counts: counts.results,
    notes: notes.results.slice(0, NOTES_SHOWN),
    moreNotes: notes.results.length > NOTES_SHOWN,
    seen: Object.fromEntries(seen.results.map(({ name, n }) => [name, n])),
    deckNews: deck?.n ?? 0,
  };
}
