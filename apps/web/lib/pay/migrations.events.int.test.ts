import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { isConstraintError } from "@/lib/db/sqlErrors";
import { migratedTestD1 } from "@/lib/db/testing/migrate";

/**
 * migrations/0029_provider_events.sql and 0030_reading_locale.sql (plan 2026-12-07 task 2.3, design 5.2): the tables Stages 3
 * and 4 write, and the language of a saved reading. Nothing reads them yet.
 */

const event = (db: D1Binding, provider: string, eventId: string) =>
  db
    .prepare("INSERT INTO provider_events (provider, event_id, type, payment_ref, object_id, received_at) VALUES (?, ?, 'payment.succeeded', 'pay_1', NULL, 1)")
    .bind(provider, eventId)
    .run();

const refund = (db: D1Binding, id: string, orderId: string, status: string, refundRef: string | null = null) =>
  db
    .prepare(
      `INSERT INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, created_at, updated_at)
       VALUES (?, ?, 'dodo', ?, 'pay_1', 399, 'USD', 'order', ?, 'ours', 1, 1)`,
    )
    .bind(id, refundRef, orderId, status)
    .run();

const dispute = (db: D1Binding, id: string, status: string) =>
  db
    .prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, amount, currency_code, status, opened_at) VALUES (?, 'dodo', 'o_1', 'pay_1', 399, 'USD', ?, 1)")
    .bind(id, status)
    .run();

describe("migrations/0029_provider_events.sql", () => {
  it("takes one row in each table, with the defaults the design names", async () => {
    const db = migratedTestD1();
    await event(db, "dodo", "evt_1");
    await refund(db, "pr_1", "o_1", "sending");
    await dispute(db, "dp_1", "opened");
    expect(await db.prepare("SELECT provider, event_id, type, payment_ref, object_id, received_at, handled_at FROM provider_events").first()).toEqual({
      provider: "dodo", event_id: "evt_1", type: "payment.succeeded", payment_ref: "pay_1", object_id: null, received_at: 1, handled_at: null,
    });
    expect(await db.prepare("SELECT id, refund_ref, basis, status, origin, needs_review FROM provider_refunds").first()).toEqual({
      id: "pr_1", refund_ref: null, basis: "order", status: "sending", origin: "ours", needs_review: 0,
    });
    expect(await db.prepare("SELECT id, status, closed_at FROM disputes").first()).toEqual({ id: "dp_1", status: "opened", closed_at: null });
  });

  it("refuses a second (provider, event_id), and takes the same event id from another provider", async () => {
    const db = migratedTestD1();
    await event(db, "dodo", "evt_1");
    await expect(event(db, "dodo", "evt_1")).rejects.toSatisfy(isConstraintError);
    await event(db, "other", "evt_1");
  });

  it("refuses a dispute status, a refund status, a basis or an origin it does not know", async () => {
    const db = migratedTestD1();
    for (const status of ["opened", "challenged", "won", "lost", "accepted", "cancelled", "expired"]) await dispute(db, `dp_${status}`, status);
    await expect(dispute(db, "dp_x", "closed")).rejects.toSatisfy(isConstraintError);
    await expect(refund(db, "pr_x", "o_x", "done")).rejects.toSatisfy(isConstraintError);
    await expect(
      db
        .prepare(
          `INSERT INTO provider_refunds (id, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, created_at, updated_at)
           VALUES ('pr_b', 'dodo', 'o_b', 'pay_b', 1, 'USD', 'whim', 'sending', 'ours', 1, 1)`,
        )
        .run(),
    ).rejects.toSatisfy(isConstraintError);
    await expect(
      db
        .prepare(
          `INSERT INTO provider_refunds (id, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, created_at, updated_at)
           VALUES ('pr_o', 'dodo', 'o_o', 'pay_o', 1, 'USD', 'order', 'sending', 'bank', 1, 1)`,
        )
        .run(),
    ).rejects.toSatisfy(isConstraintError);
  });

  it("allows one refund in flight per order: a second sending, pending or review row is refused; once the first succeeded another inserts", async () => {
    const db = migratedTestD1();
    await refund(db, "pr_1", "o_1", "sending");
    for (const status of ["sending", "pending", "review"]) await expect(refund(db, `pr_${status}`, "o_1", status)).rejects.toSatisfy(isConstraintError);
    // Another order is not held up.
    await refund(db, "pr_other", "o_2", "pending");
    await db.prepare("UPDATE provider_refunds SET status = 'succeeded', refund_ref = 'rf_1' WHERE id = 'pr_1'").run();
    await refund(db, "pr_2", "o_1", "sending");
    // A failed one holds nothing in flight either, and a refund id is recorded once.
    await db.prepare("UPDATE provider_refunds SET status = 'failed' WHERE id = 'pr_2'").run();
    await refund(db, "pr_3", "o_1", "pending", "rf_3");
    await expect(refund(db, "pr_4", "o_9", "succeeded", "rf_3")).rejects.toSatisfy(isConstraintError);
  });
});

describe("migrations/0030_reading_locale.sql", () => {
  it("reads every reading saved before it as Korean, and takes an English one", async () => {
    const db = migratedTestD1({ without: "0030_reading_locale.sql" });
    await db.prepare("INSERT INTO users (id, kakao_key, nickname, customer_key, created_at, last_login_at) VALUES ('u_1', 'k_1', '별', 'c_1', 0, 0)").run();
    const reading = (id: string) =>
      db
        .prepare("INSERT INTO readings (id, user_id, kind, product_id, source, unlock_id, payload, key_version, created_at, updated_at) VALUES (?, 'u_1', 'tarot', 'tarot', 'paid', NULL, 'sealed', 1, 1, 1)")
        .bind(id);
    await reading("r_old").run();
    db.exec(readFileSync(new URL("../../migrations/0030_reading_locale.sql", import.meta.url), "utf8"));
    await reading("r_new").run();
    await db
      .prepare("INSERT INTO readings (id, user_id, kind, product_id, source, unlock_id, payload, key_version, created_at, updated_at, locale) VALUES ('r_en', 'u_1', 'tarot', 'tarot', 'paid', NULL, 'sealed', 1, 1, 1, 'en')")
      .run();
    expect((await db.prepare("SELECT id, locale FROM readings ORDER BY id").all()).results).toEqual([
      { id: "r_en", locale: "en" },
      { id: "r_new", locale: "ko" },
      { id: "r_old", locale: "ko" },
    ]);
  });
});
