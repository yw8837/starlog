import type { CurrencyCode } from "@/lib/intlPrice";
import type { OrderRow } from "../orders";
import type { ProviderId } from "../price";

/**
 * Provider-neutral records (design 5.1; plan ruling R3: the provider seam wraps today's Toss code, it does not rewrite it).
 * Each provider converts its own answer into these (providers/toss.ts for Toss, playOrders.ts for a voided Play purchase);
 * orders.ts markPaid and refunds.ts applyCancel read only these.
 */

/** payments.mode: Toss's test or live keys, the mock, Google Play, or Dodo's test or live mode (migration 0028). */
export type PayMode = "test" | "live" | "mock" | "play" | "dodo_test" | "dodo_live";

/**
 * A payment the provider approved, as markPaid records it in `payments`. `amount` is in the smallest unit of `currencyCode`.
 * `status`, `approvedAt`, `method` and `receiptUrl` are kept as the provider reported them (payments.status, approved_at,
 * method, receipt_url), so a Toss payment's row is written exactly as before the seam.
 */
export interface PaidRecord {
  provider: ProviderId;
  /** Toss paymentKey, Dodo payment_id */
  paymentRef: string;
  amount: number;
  /**
   * What the provider says was charged (ISO 4217). Our orders are KRW or USD (CurrencyCode); a Dodo payment may report
   * another currency, which never matches its order: settled as a mismatch (design B13, lib/pay/dodoOrders.ts), and
   * markPaid refuses it.
   */
  currencyCode: CurrencyCode | (string & {});
  mode: PayMode;
  /** the approval time as the provider wrote it (ISO 8601), or null when it left it out */
  approvedAt: string | null;
  /** the provider's word for an approved payment (Toss: DONE) */
  status: string;
  method: string | null;
  receiptUrl: string | null;
}

/**
 * A cancellation the provider confirmed, as applyCancel records it: `canceledTotal` is what the provider holds cancelled of
 * the payment in all (null when its answer left that out: nothing is recorded then), `whole` when nothing is left of it.
 */
export interface CancelRecord {
  paymentRef: string;
  canceledTotal: number | null;
  whole: boolean;
}

/** The order fields a provider reads (lib/pay/orders.ts OrderRow). */
export type ProviderOrder = Pick<OrderRow, "id" | "product_id" | "currency_code" | "locale" | "provider_ref" | "payment_key">;

/**
 * A payment provider behind the seam (design 5.1; Dodo in Stage 3, Toss in 4.1). Starting a payment is not part of it
 * (Toss: the page's widget; Dodo: the order route's checkout session).
 * - fetchPaid: asks the provider what became of the order's payment (`ref` its payment id, or null to find it from the order).
 * - refunded: what the provider holds refunded of the order's payment, in flight included (`pending`); null when it cannot
 *   be told (no payment, the look-up failed, a refund in another currency).
 * - refund: sends a refund of `amount` (null: the whole payment) under the idempotency key `key`; a definite refusal is
 *   `{ failed: code }`, an unknown outcome (no answer) throws.
 */
export interface PaymentProvider {
  id: ProviderId;
  mode: PayMode;
  fetchPaid(order: ProviderOrder, ref: string | null): Promise<PaidRecord | "pending" | "failed">;
  refunded(order: ProviderOrder): Promise<{ total: number; pending: boolean } | null>;
  refund(order: ProviderOrder, amount: number | null, reason: string, key: string): Promise<{ ref: string; state: "done" | "pending" } | { failed: string }>;
}
