import type { CurrencyCode } from "@/lib/intlPrice";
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
  currencyCode: CurrencyCode;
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
