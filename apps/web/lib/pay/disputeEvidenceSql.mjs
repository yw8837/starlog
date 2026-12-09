// The SQL of a dispute's evidence (plan 2026-12-07 task 4.7; Stage 4 review N2, N8), one statement per part, shared by
// lib/pay/disputeEvidence.ts (evidenceFor, the order id bound as ?1) and scripts/ops/dispute-evidence.mjs (wrangler
// `--command`, which binds nothing: the order id written in as a checked, quoted literal). Read only; never a reading's
// text, the buyer's name or login. Plain JavaScript so the Node script can import it as it is.

/**
 * @param {string} id the order id as SQL: "?1", or a quoted literal checked by the caller
 * @returns {{ order: string; payment: string; lots: string; openings: string; readings: string; disputes: string }}
 */
export function disputeEvidenceSql(id) {
  const lotsOf = `SELECT id FROM credit_lots WHERE order_id = ${id}`;
  // An opening names the lots it spent in allocations ([[lotId, units], …]); the order's own user's openings only.
  const openingsOf = `FROM unlocks u, json_each(u.allocations) a
    WHERE u.user_id = (SELECT user_id FROM orders WHERE id = ${id}) AND json_extract(a.value, '$[0]') IN (${lotsOf})`;
  return {
    order: `SELECT 'order' AS part, id, product_id, amount_krw AS amount, currency_code, locale, status, created_at, withdrawal_ack_at AS consent_at FROM orders WHERE id = ${id}`,
    payment: `SELECT 'payment' AS part, payment_key, approved_at, total_amount, currency_code, mode, status, canceled_amount FROM payments WHERE order_id = ${id}`,
    lots: `SELECT 'lot' AS part, id, product_id, status, created_at FROM credit_lots WHERE order_id = ${id} ORDER BY created_at, id`,
    openings: `SELECT DISTINCT 'opening' AS part, u.id, u.product_id, u.status, u.created_at AS opened_at, u.settled_at, u.reading_id ${openingsOf} ORDER BY u.created_at, u.id`,
    readings: `SELECT 'reading' AS part, r.id, r.product_id, r.created_at AS generated_at FROM readings r WHERE r.unlock_id IN (SELECT u.id ${openingsOf}) ORDER BY r.created_at, r.id`,
    disputes: `SELECT 'dispute' AS part, id, status, amount, currency_code, opened_at, closed_at FROM disputes WHERE order_id = ${id} ORDER BY opened_at, id`,
  };
}
