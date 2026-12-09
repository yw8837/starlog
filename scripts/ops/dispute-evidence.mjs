#!/usr/bin/env node
// Dispute evidence for one order (plan 2026-12-07 task 4.7): the same SQL as apps/web/lib/pay/disputeEvidence.ts evidenceFor
// (apps/web/lib/pay/disputeEvidenceSql.mjs; Stage 4 review N8): when the order was placed and the withdrawal notice ticked,
// when it was paid, each opening and reading time, the disputes. Read only. Never a reading's text, the buyer's name or login.
// One `wrangler d1 execute --command` per statement (review N2: its `--json` gives each SELECT's rows; `--file` is for
// imports and is not relied on for rows). Wrangler runs through Node itself: no shell, so nothing in the SQL is quoted twice.
// Usage (from the repo root): node scripts/ops/dispute-evidence.mjs <orderId> --remote   (production D1, read only)
//                             node scripts/ops/dispute-evidence.mjs <orderId> --local    (the local copy)
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { disputeEvidenceSql } from "../../apps/web/lib/pay/disputeEvidenceSql.mjs";

const [orderId, where] = process.argv.slice(2);
if (!orderId || !/^[A-Za-z0-9_-]{6,64}$/.test(orderId) || (where !== "--remote" && where !== "--local")) {
  console.error("usage: node scripts/ops/dispute-evidence.mjs <orderId> --remote|--local");
  process.exit(2);
}

const web = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "apps", "web");
const require = createRequire(join(web, "package.json"));
const wranglerPackage = require.resolve("wrangler/package.json");
const { bin } = JSON.parse(readFileSync(wranglerPackage, "utf8"));
const wrangler = join(dirname(wranglerPackage), typeof bin === "string" ? bin : bin.wrangler);

// The order id is checked above (letters, digits, _ and - only), so it is written into the SQL as a quoted literal.
const rows = [];
for (const sql of Object.values(disputeEvidenceSql(`'${orderId}'`))) {
  const run = spawnSync(process.execPath, [wrangler, "d1", "execute", "starlog", where, "--json", "--command", sql], { cwd: web, encoding: "utf8" });
  if (run.status !== 0) {
    console.error(run.stderr || run.stdout);
    process.exit(run.status ?? 1);
  }
  const answers = JSON.parse(run.stdout);
  rows.push(...(Array.isArray(answers) ? answers : [answers]).flatMap((answer) => answer.results ?? []));
}
if (!rows.some((row) => row.part === "order")) {
  console.error(`no order ${orderId}`);
  process.exit(1);
}
// Times are ms since the epoch: shown as UTC next to the number.
const when = (key, value) => (/_at$/.test(key) && typeof value === "number" && value > 0 ? `${value} (${new Date(value).toISOString()})` : value);
for (const row of rows) console.log(JSON.stringify(Object.fromEntries(Object.entries(row).map(([key, value]) => [key, when(key, value)]))));
