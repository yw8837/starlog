import "server-only";
import type { TossClient, TossPayment } from "../tossTypes";
import type { CancelRecord, PaidRecord } from "./types";

/**
 * Toss behind the provider seam (design 5.1, plan ruling R3): converters from Toss's Payment object to the provider-neutral
 * records. The Toss calls themselves stay in lib/pay/toss.ts, orders.ts and refunds.ts.
 */

/** What Toss has cancelled of a payment, in 원; null when its answer left the balance out (cannot be told). */
export const canceledOf = (payment: TossPayment): number | null =>
  payment.status === "CANCELED" ? payment.totalAmount : payment.balanceAmount === null ? null : payment.totalAmount - payment.balanceAmount;

/** A Toss payment (DONE) under this deploy's keys `mode`, as markPaid records it: always KRW. */
export function tossPaidRecord(payment: TossPayment, mode: TossClient["mode"]): PaidRecord {
  return {
    provider: "toss",
    paymentRef: payment.paymentKey,
    amount: payment.totalAmount,
    currencyCode: "KRW",
    mode,
    approvedAt: payment.approvedAt,
    status: payment.status,
    method: payment.method,
    receiptUrl: payment.receiptUrl,
  };
}

/** A Toss payment cancelled whole (CANCELED) or in part (PARTIAL_CANCELED), as applyCancel records it. */
export function tossCancelRecord(payment: TossPayment): CancelRecord {
  return { paymentRef: payment.paymentKey, canceledTotal: canceledOf(payment), whole: payment.status === "CANCELED" };
}
