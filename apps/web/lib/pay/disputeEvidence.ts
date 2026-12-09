import type { D1Binding } from "@/lib/db/d1";
import { disputeEvidenceSql } from "./disputeEvidenceSql.mjs";

/**
 * What the operator answers a dispute with (plan 2026-12-07 task 4.7, design 5.7): when the order was placed and the
 * withdrawal notice ticked (consent), when it was paid, when each of its readings was opened and delivered (generated), and
 * the dispute rows. Read only; times in ms since the epoch (Dodo's payment time as Dodo wrote it). Never a reading's text
 * (sealed payload), the buyer's name or login: only ids, product ids, statuses and times. Null when there is no such order.
 */
export interface DisputeEvidence {
  order: { id: string; productId: string; amount: number; currencyCode: string; locale: string; status: string; createdAt: number; consentAt: number | null };
  payment: { paymentRef: string; approvedAt: string | null; amount: number; currencyCode: string; mode: string; status: string; canceledAmount: number } | null;
  lots: { id: string; productId: string | null; status: string; createdAt: number }[];
  openings: { unlockId: string; productId: string; status: string; openedAt: number; settledAt: number | null; readingId: string | null }[];
  readings: { id: string; productId: string; generatedAt: number }[];
  disputes: { id: string; status: string; amount: number | null; currencyCode: string | null; openedAt: number; closedAt: number | null }[];
}

export async function evidenceFor(db: D1Binding, orderId: string): Promise<DisputeEvidence | null> {
  // The same statements as scripts/ops/dispute-evidence.mjs (disputeEvidenceSql.mjs), the order id bound once as ?1.
  const sql = disputeEvidenceSql("?1");
  const order = await db
    .prepare(sql.order)
    .bind(orderId)
    .first<{ id: string; product_id: string; amount: number; currency_code: string; locale: string; status: string; created_at: number; consent_at: number | null }>();
  if (!order) return null;
  const payment = await db
    .prepare(sql.payment)
    .bind(orderId)
    .first<{ payment_key: string; approved_at: string | null; total_amount: number; currency_code: string; mode: string; status: string; canceled_amount: number }>();
  const lots = await db.prepare(sql.lots).bind(orderId).all<{ id: string; product_id: string | null; status: string; created_at: number }>();
  const openings = await db
    .prepare(sql.openings)
    .bind(orderId)
    .all<{ id: string; product_id: string; status: string; opened_at: number; settled_at: number | null; reading_id: string | null }>();
  const readings = await db.prepare(sql.readings).bind(orderId).all<{ id: string; product_id: string; generated_at: number }>();
  const disputes = await db
    .prepare(sql.disputes)
    .bind(orderId)
    .all<{ id: string; status: string; amount: number | null; currency_code: string | null; opened_at: number; closed_at: number | null }>();
  return {
    order: {
      id: order.id, productId: order.product_id, amount: order.amount, currencyCode: order.currency_code, locale: order.locale,
      status: order.status, createdAt: order.created_at, consentAt: order.consent_at,
    },
    payment: payment
      ? {
          paymentRef: payment.payment_key, approvedAt: payment.approved_at, amount: payment.total_amount, currencyCode: payment.currency_code,
          mode: payment.mode, status: payment.status, canceledAmount: payment.canceled_amount,
        }
      : null,
    lots: lots.results.map((lot) => ({ id: lot.id, productId: lot.product_id, status: lot.status, createdAt: lot.created_at })),
    openings: openings.results.map((row) => ({
      unlockId: row.id, productId: row.product_id, status: row.status, openedAt: row.opened_at, settledAt: row.settled_at, readingId: row.reading_id,
    })),
    readings: readings.results.map((row) => ({ id: row.id, productId: row.product_id, generatedAt: row.generated_at })),
    disputes: disputes.results.map((row) => ({
      id: row.id, status: row.status, amount: row.amount, currencyCode: row.currency_code, openedAt: row.opened_at, closedAt: row.closed_at,
    })),
  };
}
