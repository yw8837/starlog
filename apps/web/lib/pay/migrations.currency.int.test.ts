import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { isConstraintError } from "@/lib/db/sqlErrors";
import { migratedTestD1 } from "@/lib/db/testing/migrate";

/**
 * migrations/0028_order_currency.sql (plan 2026-12-07 task 2.2, design 5.2): orders gain currency_code, provider, market, locale
 * and provider_ref; payments is rebuilt with Dodo's two modes and currency_code. A database as production holds it before the
 * migration (every earlier one applied) is seeded with a Toss, a Play and a mock order, then 0028 runs on it: every old row
 * reads back as it was, plus the defaults.
 */

const SQL_0028 = readFileSync(new URL("../../migrations/0028_order_currency.sql", import.meta.url), "utf8");

const ORDER_COLUMNS = "id, user_id, product_id, amount_krw, order_name, status, return_to, withdrawal_ack_at, payment_key, fail_code, cancel_attempt, created_at, updated_at";
const PAYMENT_COLUMNS = "payment_key, order_id, method, total_amount, status, approved_at, receipt_url, canceled_amount, canceled_at, mode, updated_at";

async function seed(db: D1Binding): Promise<void> {
  await db.prepare("INSERT INTO users (id, kakao_key, nickname, customer_key, created_at, last_login_at) VALUES ('u_1', 'k_1', '별', 'c_1', 0, 0)").run();
  const order = (id: string, product: string, amount: number, status: string, key: string | null, failCode: string | null, attempt: number) =>
    db
      .prepare(`INSERT INTO orders (${ORDER_COLUMNS}) VALUES (?, 'u_1', ?, ?, '스타로그 풀이', ?, '/tarot/result', 11, ?, ?, ?, 12, 13)`)
      .bind(id, product, amount, status, key, failCode, attempt)
      .run();
  await order("o_toss", "tarot", 2900, "paid", "pk_toss", null, 1);
  await order("o_play", "saju", 4900, "refunded", "tok_play", null, 2);
  await order("o_mock", "set-2027", 18900, "paid", "pk_mock", null, 2);
  await order("o_open", "tarot", 2900, "created", null, null, 1);
  const payment = (key: string, orderId: string, method: string | null, total: number, status: string, approved: string | null, receipt: string | null, canceled: number, canceledAt: string | null, mode: string) =>
    db.prepare(`INSERT INTO payments (${PAYMENT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 20)`).bind(key, orderId, method, total, status, approved, receipt, canceled, canceledAt, mode).run();
  await payment("pk_toss", "o_toss", "카드", 2900, "DONE", "2026-10-01T12:00:00+09:00", "https://receipt.example/1", 0, null, "live");
  await payment("tok_play", "o_play", "Google Play", 4900, "CANCELED", null, null, 4900, "2026-10-02T00:00:00.000Z", "play");
  await payment("pk_mock", "o_mock", "카드", 18900, "PARTIAL_CANCELED", "2026-12-01T12:00:00+09:00", null, 4000, "2026-12-02T00:00:00.000Z", "mock");
}

const all = async (db: D1Binding, sql: string) => (await db.prepare(sql).all<Record<string, unknown>>()).results;

describe("migrations/0028_order_currency.sql", () => {
  it("keeps every order and payment as it was, adds KRW / toss (play for a Play payment) / kr / ko, and takes a Dodo mode", async () => {
    const db = migratedTestD1({ without: "0028_order_currency.sql" });
    await seed(db);
    const ordersBefore = await all(db, `SELECT ${ORDER_COLUMNS} FROM orders ORDER BY id`);
    const paymentsBefore = await all(db, `SELECT ${PAYMENT_COLUMNS} FROM payments ORDER BY payment_key`);
    db.exec(SQL_0028);

    expect(await all(db, `SELECT ${ORDER_COLUMNS} FROM orders ORDER BY id`)).toEqual(ordersBefore);
    expect(await all(db, `SELECT ${PAYMENT_COLUMNS} FROM payments ORDER BY payment_key`)).toEqual(paymentsBefore);
    expect(await all(db, "SELECT id, currency_code, provider, market, locale, provider_ref FROM orders ORDER BY id")).toEqual([
      { id: "o_mock", currency_code: "KRW", provider: "toss", market: "kr", locale: "ko", provider_ref: null },
      { id: "o_open", currency_code: "KRW", provider: "toss", market: "kr", locale: "ko", provider_ref: null },
      { id: "o_play", currency_code: "KRW", provider: "play", market: "kr", locale: "ko", provider_ref: null },
      { id: "o_toss", currency_code: "KRW", provider: "toss", market: "kr", locale: "ko", provider_ref: null },
    ]);
    expect(await all(db, "SELECT payment_key, currency_code FROM payments ORDER BY payment_key")).toEqual([
      { payment_key: "pk_mock", currency_code: "KRW" },
      { payment_key: "pk_toss", currency_code: "KRW" },
      { payment_key: "tok_play", currency_code: "KRW" },
    ]);

    // A new order written the old way (no new column named) gets the defaults: the code live while 0028 lands keeps working.
    await db
      .prepare(`INSERT INTO orders (${ORDER_COLUMNS}) VALUES ('o_later', 'u_1', 'tarot', 2900, '스타로그 풀이', 'created', '/', 1, NULL, NULL, 1, 2, 2)`)
      .run();
    expect(await db.prepare("SELECT currency_code, provider, market, locale, provider_ref FROM orders WHERE id = 'o_later'").first()).toEqual({
      currency_code: "KRW", provider: "toss", market: "kr", locale: "ko", provider_ref: null,
    });

    // Dodo's modes insert; an unknown mode is refused.
    await db
      .prepare(
        `INSERT INTO orders (${ORDER_COLUMNS}, currency_code, provider, market, locale, provider_ref)
         VALUES ('o_dodo', 'u_1', 'tarot', 399, 'Tarot reading', 'paid', '/en', 1, 'pay_1', NULL, 1, 2, 2, 'USD', 'dodo', 'intl', 'en', 'cks_1')`,
      )
      .run();
    await db
      .prepare(`INSERT INTO payments (${PAYMENT_COLUMNS}, currency_code) VALUES ('pay_1', 'o_dodo', NULL, 399, 'succeeded', NULL, NULL, 0, NULL, 'dodo_live', 3, 'USD')`)
      .run();
    expect(await db.prepare("SELECT mode, currency_code, total_amount FROM payments WHERE order_id = 'o_dodo'").first()).toEqual({ mode: "dodo_live", currency_code: "USD", total_amount: 399 });
    await expect(
      db.prepare(`INSERT INTO payments (${PAYMENT_COLUMNS}) VALUES ('pk_x', 'o_open', NULL, 2900, 'DONE', NULL, NULL, 0, NULL, 'stripe', 3)`).run(),
    ).rejects.toSatisfy(isConstraintError);
    // dodo_test inserts too, and the rebuilt table still holds one payment per order (UNIQUE order_id).
    await db.prepare(`INSERT INTO payments (${PAYMENT_COLUMNS}) VALUES ('pk_t', 'o_open', NULL, 2900, 'DONE', NULL, NULL, 0, NULL, 'dodo_test', 3)`).run();
    await expect(
      db.prepare(`INSERT INTO payments (${PAYMENT_COLUMNS}) VALUES ('pk_t2', 'o_open', NULL, 2900, 'DONE', NULL, NULL, 0, NULL, 'live', 3)`).run(),
    ).rejects.toSatisfy(isConstraintError);
  });
});
