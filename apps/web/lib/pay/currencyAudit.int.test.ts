import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { orderHistory } from "./orders";
import { paidSale, seedUser } from "@/lib/testing/sales";

/**
 * Every reader of an order's amount (plan 2026-12-07 task 2.4; R1: orders.amount_krw counts in the smallest unit of
 * orders.currency_code, so a sum or comparison across orders must keep to one currency). The audit of 2026-12-09 found no
 * aggregate over a money column in the nine files below or in scripts/, and no revenue screen on the owner desk: every
 * reader reads one order's amount with that order. This test keeps it so: a new aggregate fails here and must add
 * `currency_code = 'KRW'` (or group by it) before it can pass.
 */

const WEB = fileURLToPath(new URL("../../", import.meta.url));
const FILES = [
  "lib/pay/catalog.ts",
  "lib/pay/ledgerSetContract.ts",
  "lib/pay/refunds.ts",
  "lib/pay/ledgerContract.ts",
  "lib/pay/ledger.ts",
  "lib/pay/orders.ts",
  "lib/pay/playOrders.ts",
  "app/api/pay/orders/route.ts",
  "app/api/pay/refund/route.ts",
];
const SCRIPTS = join(WEB, "../../scripts");
const AGGREGATE = /\b(SUM|TOTAL|AVG|MAX|MIN|GROUP_CONCAT)\s*\(\s*[\w.]*(amount_krw|total_amount|canceled_amount)\b/i;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name.startsWith(".")) return [];
    return statSync(path).isDirectory() ? filesUnder(path) : /\.(ts|tsx|js|mjs|cjs|sh|sql|py)$/.test(name) ? [path] : [];
  });
}

describe("money columns are never summed across currencies (R1)", () => {
  it("finds no aggregate over amount_krw, total_amount or canceled_amount in the nine readers or scripts/", () => {
    const found = [...FILES.map((file) => join(WEB, file)), ...filesUnder(SCRIPTS)].flatMap((path) =>
      readFileSync(path, "utf8")
        .split("\n")
        .flatMap((line, index) => (AGGREGATE.test(line) ? [`${path}:${index + 1}`] : [])),
    );
    // None today: if one appears, it keeps to one currency and this list names it.
    expect(found).toEqual([]);
  });

  it("each single-order read returns that order's own amount and currency", async () => {
    const db = migratedTestD1();
    await seedUser(db);
    const now = Date.parse("2026-12-09T03:00:00Z");
    const krw = await paidSale(db, { productId: "tarot", locale: "ko", mode: "live", now });
    const usd = await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_live", now: now + 1 });
    expect([krw.amount_krw, krw.currency_code, usd.amount_krw, usd.currency_code]).toEqual([2900, "KRW", 399, "USD"]);
    const listed = await orderHistory(db, "u_1", 50, "all");
    expect(listed.map((row) => [row.orderId, row.amount, row.currencyCode])).toEqual([
      [usd.id, 399, "USD"],
      [krw.id, 2900, undefined],
    ]);
  });
});
