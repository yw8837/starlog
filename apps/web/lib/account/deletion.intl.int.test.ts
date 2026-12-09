import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { productById } from "@/lib/pay/catalog";
import { lockPaidLotForRefund } from "@/lib/pay/ledger";
import { createOrder, markPaid, type OrderRow } from "@/lib/pay/orders";
import { DodoError } from "@/lib/pay/providers/dodoClient";
import { MOCK_DODO_PRODUCT_IDS, mockDodo } from "@/lib/pay/providers/dodoMock";
import { tossPaidRecord } from "@/lib/pay/providers/toss";
import { mockToss } from "@/lib/pay/tossMock";
import { dodoSale, testDodo } from "@/lib/testing/dodoSales";
import { seedUser } from "@/lib/testing/sales";
import { deleteAccount } from "./deletion";

/**
 * Account deletion with English purchases paid through Dodo (plan 2026-12-07 task 4.5): refunded through Dodo under the
 * Korean rules; in flight → PENDING; Dodo's balance short → set aside and the deletion completes; any other refusal →
 * REFUND_FAILED; a Dodo order left `confirming` is settled first (Stage 2 review S4); without this deploy's Dodo it is set
 * aside (never sent to Toss). Over the in-memory Toss and Dodo: nothing sent anywhere.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");
const HOUR = 60 * 60_000;
let db: D1Binding;
const dodo = testDodo("mock");

beforeEach(async () => {
  mockToss.reset();
  mockDodo.reset();
  db = migratedTestD1();
  await seedUser(db);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** A Korean tarot paid through the mock Toss, recorded as the confirm records it. */
async function koreanSale(now: number): Promise<OrderRow> {
  const product = productById("tarot")!;
  const order = await createOrder(db, { userId: "u_1", product, returnTo: "/", now });
  const payment = await mockToss.confirm({ paymentKey: `pk_${order.id}`, orderId: order.id, amount: product.krw });
  expect(await markPaid(db, order, tossPaidRecord(payment, "mock"), now)).toBe("paid");
  return order;
}

const statusOf = async (id: string) => (await db.prepare("SELECT status FROM orders WHERE id = ?").bind(id).first<{ status: string }>())!.status;
const deletedAt = async () => (await db.prepare("SELECT deleted_at FROM users WHERE id = 'u_1'").first<{ deleted_at: number | null }>())!.deleted_at;
const remove = (now: number, provider = dodo as typeof dodo | null) => deleteAccount(db, mockToss, { userId: "u_1", now }, null, provider);

describe("account deletion with Dodo purchases", () => {
  it("an unused USD order is refunded through Dodo; the account is deleted", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW });
    const send = vi.spyOn(mockDodo, "createRefund");
    const cancel = vi.spyOn(mockToss, "cancel");
    expect(await remove(NOW + 10)).toEqual({ ok: true, refunded: 1 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({ reason: "Account deleted: reading not opened" });
    expect(cancel).not.toHaveBeenCalled();
    expect(await statusOf(order.id)).toBe("refunded");
    expect(await deletedAt()).toBe(NOW + 10);
  });

  it("a refund still in flight at Dodo → PENDING, nothing erased; once Dodo finishes, the next try deletes", async () => {
    const { order, paymentId } = await dodoSale(db, dodo, { productId: "tarot", now: NOW });
    mockDodo.refundsStartAs("pending");
    expect(await remove(NOW + 10)).toEqual({ ok: false, code: "PENDING" });
    expect(await statusOf(order.id)).toBe("refunding");
    expect(await deletedAt()).toBeNull();
    const { refunds } = await mockDodo.getPayment(paymentId);
    mockDodo.setRefundStatus(refunds[0]!.refund_id, "succeeded");
    expect(await remove(NOW + 20)).toEqual({ ok: true, refunded: 0 });
    expect(await statusOf(order.id)).toBe("refunded");
  });

  it("Dodo's balance short → set aside for the operator (the reading leaves use, the order stays paid), the deletion completes", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW });
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(422, "INSUFFICIENT_WALLET_FUNDS", "Insufficient funds in wallet"));
    expect(await remove(NOW + 10)).toEqual({ ok: true, refunded: 0 });
    expect(await statusOf(order.id)).toBe("paid");
    expect(await db.prepare("SELECT status FROM credit_lots WHERE order_id = ?").bind(order.id).first()).toEqual({ status: "revoked" });
    expect(await deletedAt()).toBe(NOW + 10);
  });

  it("any other refusal → REFUND_FAILED, the reading back in use, nothing erased", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW });
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockDodo.failNext("refund", new DodoError(422, "PAYMENT_NOT_SUCCEEDED", "refused"));
    expect(await remove(NOW + 10)).toEqual({ ok: false, code: "REFUND_FAILED" });
    expect(await statusOf(order.id)).toBe("paid");
    expect(await db.prepare("SELECT status FROM credit_lots WHERE order_id = ?").bind(order.id).first()).toEqual({ status: "active" });
    expect(await deletedAt()).toBeNull();
  });

  it("an account with a Korean and an English unused order → both refunded, each through its own provider", async () => {
    const ko = await koreanSale(NOW);
    const { order: en } = await dodoSale(db, dodo, { productId: "tarot", now: NOW + 1 });
    const cancel = vi.spyOn(mockToss, "cancel");
    const send = vi.spyOn(mockDodo, "createRefund");
    expect(await remove(NOW + 10)).toEqual({ ok: true, refunded: 2 });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect([await statusOf(ko.id), await statusOf(en.id)]).toEqual(["refunded", "refunded"]);
  });

  it("an English-only account → refunded and deleted", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "set-2027", now: NOW });
    expect(await remove(NOW + 10)).toEqual({ ok: true, refunded: 1 });
    expect(await statusOf(order.id)).toBe("refunded");
    expect(await db.prepare("SELECT canceled_amount FROM payments WHERE order_id = ?").bind(order.id).first()).toEqual({ canceled_amount: INTL_USD_CENTS["set-2027"] });
  });

  it("a Dodo order left `confirming` (paid at Dodo) is settled first, then refunded: it no longer holds the deletion up (S4)", async () => {
    const product = productById("tarot")!;
    const order = await createOrder(db, {
      userId: "u_1", product, returnTo: "/en", now: NOW - HOUR,
      sale: { amount: INTL_USD_CENTS.tarot, currencyCode: "USD", provider: "dodo", market: "intl", locale: "en" },
    });
    const { session_id } = await mockDodo.createCheckout({ productId: MOCK_DODO_PRODUCT_IDS.tarot!, orderId: order.id, returnUrl: "http://localhost/en/pay/success", cancelUrl: "http://localhost/en/pay/fail" });
    mockDodo.pay(session_id);
    await db.prepare("UPDATE orders SET status = 'confirming', provider_ref = ?, updated_at = ? WHERE id = ?").bind(session_id, NOW - HOUR, order.id).run();
    expect(await remove(NOW)).toEqual({ ok: true, refunded: 1 });
    expect(await statusOf(order.id)).toBe("refunded");
  });

  it("without this deploy's Dodo (a preview without its keys) → set aside, never sent to Toss, the deletion completes", async () => {
    const { order } = await dodoSale(db, dodo, { productId: "tarot", now: NOW });
    const cancel = vi.spyOn(mockToss, "cancel");
    expect(await deleteAccount(db, null, { userId: "u_1", now: NOW + 10 }, null, null)).toEqual({ ok: true, refunded: 0 });
    expect(cancel).not.toHaveBeenCalled();
    expect(await statusOf(order.id)).toBe("paid");
    expect(await db.prepare("SELECT status FROM credit_lots WHERE order_id = ?").bind(order.id).first()).toEqual({ status: "revoked" });
  });

  it("a payment under other Dodo keys (a test payment once the live keys are in) → set aside, Dodo not asked", async () => {
    await dodoSale(db, testDodo("dodo_test"), { productId: "tarot", now: NOW });
    const send = vi.spyOn(mockDodo, "createRefund");
    expect(await deleteAccount(db, mockToss, { userId: "u_1", now: NOW + 10 }, null, testDodo("dodo_live"))).toEqual({ ok: true, refunded: 0 });
    expect(send).not.toHaveBeenCalled();
  });

  it("without Toss keys, a Dodo refund left `refunding` under other Dodo keys does not hold the deletion up (review N4)", async () => {
    const { order } = await dodoSale(db, testDodo("dodo_test"), { productId: "tarot", now: NOW });
    expect(await lockPaidLotForRefund(db, order.id, NOW + 1)).not.toBeNull();
    const send = vi.spyOn(mockDodo, "createRefund");
    expect(await deleteAccount(db, null, { userId: "u_1", now: NOW + 10 }, null, testDodo("dodo_live"))).toEqual({ ok: true, refunded: 0 });
    expect(send).not.toHaveBeenCalled();
    expect(await deletedAt()).toBe(NOW + 10);
  });

  it("without this deploy's Dodo, a Dodo order left `confirming` does not hold the deletion up (review N4)", async () => {
    const order = await createOrder(db, {
      userId: "u_1", product: productById("tarot")!, returnTo: "/en", now: NOW - HOUR,
      sale: { amount: INTL_USD_CENTS.tarot, currencyCode: "USD", provider: "dodo", market: "intl", locale: "en" },
    });
    await db.prepare("UPDATE orders SET status = 'confirming', updated_at = ? WHERE id = ?").bind(NOW - HOUR, order.id).run();
    expect(await deleteAccount(db, mockToss, { userId: "u_1", now: NOW }, null, null)).toEqual({ ok: true, refunded: 0 });
    expect(await deletedAt()).toBe(NOW);
  });
});
