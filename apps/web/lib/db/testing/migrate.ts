import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createTestD1, type TestD1 } from "./sqliteD1";

const MIGRATIONS = fileURLToPath(new URL("../../../migrations/", import.meta.url));

/**
 * A fresh in-memory test D1 with every apps/web/migrations/NNNN_*.sql applied in name order, as wrangler does.
 * `without`: leave out the migrations whose file name contains it (a deploy that runs ahead of a migration).
 * `before`: stop at the first migration whose name sorts at or after it (the database as it stood before that one,
 * for tests of a migration that a later one rebuilds again, as 0028 rebuilds 0024's payments).
 */
export function migratedTestD1(options: { without?: string; before?: string } = {}): TestD1 {
  const db = createTestD1();
  for (const name of readdirSync(MIGRATIONS).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort()) {
    if (options.before && name >= options.before) break;
    if (options.without && name.includes(options.without)) continue;
    db.exec(readFileSync(`${MIGRATIONS}${name}`, "utf8"));
  }
  return db;
}
