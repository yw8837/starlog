import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { dodoSale, testDodo } from "@/lib/testing/dodoSales";
import { seedUser } from "@/lib/testing/sales";
import { evidenceFor } from "./disputeEvidence";
import { disputeEvidenceSql } from "./disputeEvidenceSql.mjs";
import { mockDodo } from "./providers/dodoMock";

/**
 * Dispute evidence (plan 2026-12-07 task 4.7) on a seeded database: when the order was placed and consented to, when it was
 * paid, when each reading was opened and generated, and the dispute rows; another order's openings never appear; never a
 * reading's sealed text.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");
const NY = "newyear-2027";
let db: D1Binding;
const dodo = testDodo("dodo_test");

beforeEach(async () => {
  mockDodo.reset();
  db = migratedTestD1();
  await seedUser(db);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("evidenceFor", () => {
  it("a set with 신년 opened: order and consent times, the payment, both lots, the one opening and its reading, the dispute", async () => {
    const { order, paymentId } = await dodoSale(db, dodo, { productId: "set-2027", now: NOW, opened: [NY] });
    // Another purchase of the same user, opened too: not part of this order's evidence.
    await dodoSale(db, dodo, { productId: "tarot", now: NOW + 100, opened: ["tarot"] });
    const unlock = (await db.prepare("SELECT id, created_at, settled_at FROM unlocks WHERE product_id = ?").bind(NY).first<{ id: string; created_at: number; settled_at: number }>())!;
    await db
      .prepare(
        `INSERT INTO readings (id, user_id, kind, product_id, source, unlock_id, payload, key_version, created_at, updated_at)
         VALUES ('rd_ny_1', 'u_1', 'saju', ?, 'paid', ?, 'sealed-text-never-shown', 1, ?, ?)`,
      )
      .bind(NY, unlock.id, NOW + 3, NOW + 3)
      .run();
    await db.prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, amount, currency_code, status, opened_at) VALUES ('dsp_1', 'dodo', ?, ?, 1999, 'USD', 'opened', ?)").bind(order.id, paymentId, NOW + 50).run();

    const evidence = await evidenceFor(db, order.id);
    expect(evidence).toEqual({
      order: { id: order.id, productId: "set-2027", amount: 1999, currencyCode: "USD", locale: "en", status: "paid", createdAt: NOW, consentAt: order.withdrawal_ack_at },
      payment: { paymentRef: paymentId, approvedAt: expect.any(String), amount: 1999, currencyCode: "USD", mode: "dodo_test", status: "succeeded", canceledAmount: 0 },
      lots: [
        expect.objectContaining({ status: "active" }),
        expect.objectContaining({ status: "active" }),
      ],
      openings: [{ unlockId: unlock.id, productId: NY, status: "delivered", openedAt: unlock.created_at, settledAt: unlock.settled_at, readingId: `r_${NY}_${order.id}` }],
      readings: [{ id: "rd_ny_1", productId: NY, generatedAt: NOW + 3 }],
      disputes: [{ id: "dsp_1", status: "opened", amount: 1999, currencyCode: "USD", openedAt: NOW + 50, closedAt: null }],
    });
    expect(JSON.stringify(evidence)).not.toContain("sealed-text-never-shown");
    expect(evidence!.lots.map((lot) => lot.productId).sort()).toEqual(["match", NY]);
  });

  it("no such order → null", async () => {
    expect(await evidenceFor(db, "ord_missing_000000000000")).toBeNull();
  });

  it("the ops script's form of the SQL (the id written in as a literal, one statement each) reads the same rows (review N2, N8)", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "set-2027", now: NOW, opened: [NY] });
    const evidence = (await evidenceFor(db, order.id))!;
    const parts: Record<string, unknown[]> = {};
    for (const [name, sql] of Object.entries(disputeEvidenceSql(`'${order.id}'`))) parts[name] = (await db.prepare(sql).all()).results;
    expect(parts.order).toEqual([expect.objectContaining({ part: "order", id: order.id, amount: 1999 })]);
    expect(parts.lots).toHaveLength(evidence.lots.length);
    expect(parts.openings).toEqual([expect.objectContaining({ part: "opening", id: evidence.openings[0]!.unlockId })]);
    expect(parts.disputes).toEqual([]);
  });

  it("the ops script imports that SQL and runs one --command per statement, never --file (review N2, N8)", () => {
    const script = readFileSync(new URL("../../../../scripts/ops/dispute-evidence.mjs", import.meta.url), "utf8");
    expect(script).toContain("apps/web/lib/pay/disputeEvidenceSql.mjs");
    expect(script).toContain('"--command"');
    expect(script).not.toContain('"--file"');
    expect(script).not.toMatch(/SELECT /);
  });
});
