import { describe, expect, it } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { lockPaidLotForRefund } from "../ledger";
import { markPaid, orderById, type OrderRow } from "../orders";
import { applyCancel } from "../refunds";
import type { TossPayment } from "../tossTypes";
import { canceledOf, tossCancelRecord, tossPaidRecord } from "./toss";

/** Toss behind the provider seam (plan 2026-12-07 tasks 2.5 and 2.6, design 5.1): the converters, and the rows they write. */

const NOW = Date.parse("2026-12-01T03:00:00Z");

const done = (overrides: Partial<TossPayment> = {}): TossPayment => ({
  paymentKey: "pk_1", orderId: "o_1", status: "DONE", totalAmount: 18900, balanceAmount: 18900, method: "카드",
  approvedAt: "2026-12-01T12:00:00+09:00", receiptUrl: "https://receipt.example/1", ...overrides,
});

async function paidSet(): Promise<{ db: D1Binding; order: OrderRow }> {
  const db = migratedTestD1();
  await db.prepare("INSERT INTO users (id, kakao_key, nickname, customer_key, created_at, last_login_at) VALUES ('u_1', 'k_1', '별', 'c_1', 0, 0)").run();
  await db
    .prepare(
      `INSERT INTO orders (id, user_id, product_id, amount_krw, order_name, status, return_to, withdrawal_ack_at, created_at, updated_at)
       VALUES ('o_1', 'u_1', 'set-2027', 18900, '스타로그', 'confirming', '/', 0, 0, 0)`,
    )
    .run();
  expect(await markPaid(db, (await orderById(db, "o_1"))!, tossPaidRecord(done(), "live"), NOW)).toBe("paid");
  return { db, order: (await orderById(db, "o_1"))! };
}

const paymentRow = (db: D1Binding) =>
  db.prepare("SELECT payment_key, method, total_amount, status, approved_at, receipt_url, canceled_amount, mode, currency_code FROM payments WHERE order_id = 'o_1'").first();

describe("tossPaidRecord", () => {
  it("carries Toss's amount in KRW, this deploy's mode and the approval time as Toss wrote it", () => {
    expect(tossPaidRecord(done(), "live")).toEqual({
      provider: "toss", paymentRef: "pk_1", amount: 18900, currencyCode: "KRW", mode: "live",
      approvedAt: "2026-12-01T12:00:00+09:00", status: "DONE", method: "카드", receiptUrl: "https://receipt.example/1",
    });
    expect(tossPaidRecord(done({ approvedAt: null, method: null, receiptUrl: null }), "mock")).toMatchObject({ mode: "mock", approvedAt: null, method: null, receiptUrl: null });
  });

  it("is written by markPaid as the Toss payment always was, in KRW", async () => {
    const { db } = await paidSet();
    expect(await paymentRow(db)).toEqual({
      payment_key: "pk_1", method: "카드", total_amount: 18900, status: "DONE", approved_at: "2026-12-01T12:00:00+09:00",
      receipt_url: "https://receipt.example/1", canceled_amount: 0, mode: "live", currency_code: "KRW",
    });
  });
});

describe("tossCancelRecord", () => {
  it("a whole cancel: everything cancelled, whole", () => {
    expect(tossCancelRecord(done({ status: "CANCELED", balanceAmount: 0 }))).toEqual({ paymentRef: "pk_1", canceledTotal: 18900, whole: true });
  });

  it("a partial cancel at the target (the set's 궁합 part, 4,000원) and one short of it: what Toss holds cancelled, not whole", () => {
    expect(tossCancelRecord(done({ status: "PARTIAL_CANCELED", balanceAmount: 14900 }))).toEqual({ paymentRef: "pk_1", canceledTotal: 4000, whole: false });
    expect(tossCancelRecord(done({ status: "PARTIAL_CANCELED", balanceAmount: 16000 }))).toEqual({ paymentRef: "pk_1", canceledTotal: 2900, whole: false });
  });

  it("a part whose balance Toss left out: nothing can be told (canceledOf is null)", () => {
    const unknown = done({ status: "PARTIAL_CANCELED", balanceAmount: null });
    expect(canceledOf(unknown)).toBeNull();
    expect(tossCancelRecord(unknown)).toEqual({ paymentRef: "pk_1", canceledTotal: null, whole: false });
  });

  it("applyCancel writes a whole cancel's rows as before: order refunded, payment CANCELED in full, both lots refunded", async () => {
    const { db, order } = await paidSet();
    expect(await lockPaidLotForRefund(db, "o_1", NOW + 1)).toMatchObject({ amount: 18900 });
    await applyCancel(db, (await orderById(db, "o_1"))!, tossCancelRecord(done({ status: "CANCELED", balanceAmount: 0 })), NOW + 2);
    expect(await db.prepare("SELECT status, cancel_attempt FROM orders WHERE id = 'o_1'").first()).toEqual({ status: "refunded", cancel_attempt: order.cancel_attempt });
    expect(await db.prepare("SELECT status, canceled_amount FROM payments WHERE order_id = 'o_1'").first()).toEqual({ status: "CANCELED", canceled_amount: 18900 });
    expect((await db.prepare("SELECT status FROM credit_lots WHERE order_id = 'o_1' ORDER BY product_id").all()).results).toEqual([{ status: "refunded" }, { status: "refunded" }]);
  });

  it("applyCancel writes a partial cancel at the target as before: order paid again under its next attempt, PARTIAL_CANCELED 4,000원", async () => {
    const { db, order } = await paidSet();
    // The 신년운세 opened (its lot used): the 궁합's part is locked for the refund.
    await db.prepare("UPDATE credit_lots SET units_left = 0 WHERE order_id = 'o_1' AND product_id = 'newyear-2027'").run();
    expect(await lockPaidLotForRefund(db, "o_1", NOW + 1)).toMatchObject({ amount: 4000 });
    await applyCancel(db, (await orderById(db, "o_1"))!, tossCancelRecord(done({ status: "PARTIAL_CANCELED", balanceAmount: 14900 })), NOW + 2);
    expect(await db.prepare("SELECT status, cancel_attempt FROM orders WHERE id = 'o_1'").first()).toEqual({ status: "paid", cancel_attempt: order.cancel_attempt + 1 });
    expect(await db.prepare("SELECT status, canceled_amount FROM payments WHERE order_id = 'o_1'").first()).toEqual({ status: "PARTIAL_CANCELED", canceled_amount: 4000 });
    expect((await db.prepare("SELECT product_id, status FROM credit_lots WHERE order_id = 'o_1' ORDER BY product_id").all()).results).toEqual([
      { product_id: "match", status: "refunded" },
      { product_id: "newyear-2027", status: "active" },
    ]);
  });
});
