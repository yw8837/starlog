import { expect } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { productById, type ProductId } from "@/lib/pay/catalog";
import { createOrder, markPaid, type OrderRow } from "@/lib/pay/orders";
import type { PayMode } from "@/lib/pay/providers/types";

/**
 * Tests only (plan 2026-12-07 Stage 2): a paid order in either language, recorded as the confirm (or a webhook) records
 * it. `ko`: won through Toss (Google Play with mode `play`). `en`: dollars through Dodo with a Dodo mode, won through Toss
 * (the alternate, STARLOG_INTL_PROVIDER=toss) with a Toss mode.
 */
export async function seedUser(db: D1Binding, id = "u_1"): Promise<void> {
  await db
    .prepare("INSERT INTO users (id, kakao_key, nickname, customer_key, created_at, last_login_at) VALUES (?, ?, '별', ?, 0, 0)")
    .bind(id, `k_${id}`, `c_${id}`)
    .run();
}

export async function paidSale(
  db: D1Binding,
  input: { productId: ProductId; locale: "ko" | "en"; mode: PayMode; now: number; userId?: string },
): Promise<OrderRow> {
  const product = productById(input.productId)!;
  const dodo = input.mode === "dodo_test" || input.mode === "dodo_live";
  const sale = dodo
    ? { amount: INTL_USD_CENTS[input.productId], currencyCode: "USD" as const, provider: "dodo" as const }
    : { amount: product.krw, currencyCode: "KRW" as const, provider: input.mode === "play" ? ("play" as const) : ("toss" as const) };
  const order = await createOrder(db, {
    userId: input.userId ?? "u_1", product, returnTo: input.locale === "ko" ? "/" : "/en", now: input.now,
    sale: { ...sale, market: input.locale === "ko" ? "kr" : "intl", locale: input.locale },
  });
  const paid = await markPaid(
    db,
    order,
    { provider: sale.provider, paymentRef: `pay_${order.id}`, amount: sale.amount, currencyCode: sale.currencyCode, mode: input.mode, approvedAt: null, status: "DONE", method: null, receiptUrl: null },
    input.now,
  );
  expect(paid).toBe("paid");
  return (await db.prepare("SELECT * FROM orders WHERE id = ?").bind(order.id).first<OrderRow>())!;
}
