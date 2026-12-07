import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { isConstraintError } from "@/lib/db/sqlErrors";
import { migratedTestD1 } from "@/lib/db/testing/migrate";

/** migrations/0027_launch_notify.sql (plan 2026-12-07 task 1.2, design 4.6): one row per email and product. */

const insert = (db: D1Binding, id: string, email: string, productId: string) =>
  db
    .prepare(
      `INSERT INTO launch_notify (id, email, locale, product_id, source_path, consent_at, created_at, unsubscribe_token)
       VALUES (?, ?, 'en', ?, '/en/pricing', 1, 1, ?)`,
    )
    .bind(id, email, productId, `token_${id}`)
    .run();

describe("launch_notify (migrations/0027)", () => {
  it("takes one row, refuses the same email and product again, and takes the same email with another product", async () => {
    const db = migratedTestD1();
    await insert(db, "n_1", "reader@example.com", "tarot");
    expect(await db.prepare("SELECT id, email, locale, product_id, source_path, consent_at, created_at, unsubscribe_token, unsubscribed_at, notified_at FROM launch_notify").first()).toEqual({
      id: "n_1", email: "reader@example.com", locale: "en", product_id: "tarot", source_path: "/en/pricing", consent_at: 1, created_at: 1,
      unsubscribe_token: "token_n_1", unsubscribed_at: null, notified_at: null,
    });
    await expect(insert(db, "n_2", "reader@example.com", "tarot")).rejects.toSatisfy(isConstraintError);
    await insert(db, "n_3", "reader@example.com", "saju");
    expect((await db.prepare("SELECT id FROM launch_notify ORDER BY id").all<{ id: string }>()).results).toEqual([{ id: "n_1" }, { id: "n_3" }]);
  });

  it("has an index on each time the cron purges by (lib/pay/maintenance.ts), as 0013, 0022 and 0025 have for theirs, and a search by one of those times uses it", async () => {
    const db = migratedTestD1();
    const names = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'launch_notify' AND sql IS NOT NULL ORDER BY name").all<{ name: string }>()).results;
    expect(names.map((row) => row.name)).toEqual(["launch_notify_created", "launch_notify_notified", "launch_notify_unsubscribed"]);
    // The query plan straight from node:sqlite, with 0027 alone (the table stands on its own), as lib/db/d1BondsRepo.test.ts reads plans.
    const raw = new DatabaseSync(":memory:");
    raw.exec(readFileSync(new URL("../../migrations/0027_launch_notify.sql", import.meta.url), "utf8"));
    for (const [column, index] of [["notified_at", "launch_notify_notified"], ["unsubscribed_at", "launch_notify_unsubscribed"], ["created_at", "launch_notify_created"]] as const) {
      const plan = raw
        .prepare(`EXPLAIN QUERY PLAN SELECT id FROM launch_notify WHERE ${column} < ? LIMIT ?`)
        .all(1, 50)
        .map((row) => String((row as { detail: string }).detail));
      expect(plan, column).toEqual([`SEARCH launch_notify USING INDEX ${index} (${column}<?)`]);
    }
  });
});
