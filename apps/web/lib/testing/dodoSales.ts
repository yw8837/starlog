import { expect } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { productById, type ProductId } from "@/lib/pay/catalog";
import { settleDodoOrder } from "@/lib/pay/dodoOrders";
import { deliverUnlock, reserveUnlock } from "@/lib/pay/ledger";
import { createOrder, orderById, type OrderRow } from "@/lib/pay/orders";
import { createDodoProvider, type DodoProvider } from "@/lib/pay/providers/dodo";
import { MOCK_DODO_PRODUCT_IDS, mockDodo } from "@/lib/pay/providers/dodoMock";

/**
 * Tests only (plan 2026-12-07 Stage 4): this deploy's Dodo over the in-memory mock (nothing sent anywhere), under the mode
 * a test needs, and an English purchase paid through it as the webhook or the buyer's return records it.
 */
export function testDodo(mode: "dodo_test" | "dodo_live" | "mock" = "dodo_test"): DodoProvider {
  return createDodoProvider(mockDodo, { mode, productIds: MOCK_DODO_PRODUCT_IDS });
}

/**
 * A paid English order of `productId` (dollars through `dodo`), with `opened` of its readings opened and delivered (a set's
 * part). Returns the order as D1 holds it and Dodo's payment id.
 */
export async function dodoSale(
  db: D1Binding,
  dodo: DodoProvider,
  input: { productId: ProductId; now: number; userId?: string; opened?: string[]; amount?: number },
): Promise<{ order: OrderRow; paymentId: string }> {
  const product = productById(input.productId)!;
  const created = await createOrder(db, {
    userId: input.userId ?? "u_1", product, returnTo: "/en", now: input.now,
    sale: { amount: INTL_USD_CENTS[input.productId], currencyCode: "USD", provider: "dodo", market: "intl", locale: "en" },
  });
  // The mock's own session (its page is on our origin, which a provider in a Dodo mode would refuse as a checkout URL).
  const { session_id: sessionId } = await mockDodo.createCheckout({
    productId: MOCK_DODO_PRODUCT_IDS[input.productId]!, orderId: created.id, returnUrl: "http://localhost/en/pay/success", cancelUrl: "http://localhost/en/pay/fail",
  });
  await db.prepare("UPDATE orders SET provider_ref = ? WHERE id = ?").bind(sessionId, created.id).run();
  const paymentId = mockDodo.pay(sessionId, input.amount === undefined ? {} : { amount: input.amount });
  const settled = await settleDodoOrder(db, dodo, (await orderById(db, created.id))!, paymentId, input.now);
  expect(settled.outcome).toBe(input.amount === undefined ? "paid" : "mismatch");
  let at = input.now;
  for (const productId of input.opened ?? []) {
    const reserved = await reserveUnlock(db, {
      userId: input.userId ?? "u_1", productId, currency: "paid", now: ++at, payMode: null, modes: [dodo.mode], locale: "en", earmarked: true,
    });
    if (!reserved.ok) throw new Error(`${productId} not reserved`);
    expect(await deliverUnlock(db, { unlockId: reserved.unlockId, readingId: `r_${productId}_${created.id}`, now: ++at })).toBe("delivered");
  }
  return { order: (await orderById(db, created.id))!, paymentId };
}
