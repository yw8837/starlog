import "server-only";
import { DodoError, isUnknownDodoError, type DodoClient, type DodoDispute, type DodoPayment } from "./dodoClient";
import type { PayMode, PaymentProvider, ProviderOrder } from "./types";

/**
 * Dodo behind the provider seam (plan 2026-12-07 task 3.4, design 5.1, 5.4). Facts: docs/ops/dodo-api-notes.md.
 * - checkout: a session for the order's product at Dodo (DODO_PRODUCT_IDS), back to /<locale>/pay/success?order=<id>.
 * - fetchPaid: the payment by its id, or by the order's checkout session when the caller has none (the buyer's return);
 *   a payment that is not this order's (its metadata order id and its session both differ) is refused, never recorded.
 *   `succeeded` → a PaidRecord of what was actually charged (total_amount, tax included, in its currency); `failed` and
 *   `cancelled` → failed; anything else → pending.
 * - refunded: the payment's refunds (GET /payments/{id}), succeeded and in flight (pending, review) summed.
 * - refund: whole (`amount` null) or part of the order's product, in the order's currency, under the caller's key.
 */

export class DodoConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DodoConfigError";
  }
}

/** One refund of a payment as Dodo holds it (GET /payments/{id} `refunds`, docs/ops/dodo-api-notes.md F7). */
export interface DodoRefundSeen {
  ref: string;
  status: string;
  amount: number | null;
  currency: string | null;
  partial: boolean;
}

/** A dispute as Dodo holds it (GET /disputes/{id}, F21); `status` without Dodo's `dispute_` prefix (opened, won, …). */
export interface DodoDisputeSeen {
  id: string;
  paymentRef: string;
  status: string;
  /** Dodo's decimal string; kept only when it is a whole number of the smallest unit, else null */
  amount: number | null;
  currency: string | null;
  respondBy: string | null;
}

export interface DodoProvider extends PaymentProvider {
  id: "dodo";
  checkout(order: ProviderOrder, origin: string): Promise<{ sessionId: string; url: string }>;
  /** The order clues on Dodo's own payment object (R4), null when Dodo has no such payment; no answer throws. */
  paymentOrderRef(paymentId: string): Promise<{ orderId: string | null; sessionId: string | null } | null>;
  /** The order's payment (what was charged) and each of its refunds, every status (plan task 4.2); null without a payment or an answer. */
  refundsOf(order: ProviderOrder): Promise<{ total: number; currency: string; refunds: DodoRefundSeen[] } | null>;
  /** A dispute by its id (R4: the webhook's word is not taken), null when Dodo has none; no answer throws. */
  dispute(disputeId: string): Promise<DodoDisputeSeen | null>;
}

const IN_FLIGHT = new Set(["pending", "review"]);

/** A checkout URL we may send the buyer to: https on dodopayments.com or a subdomain (the docs' test.checkout.dodopayments.com). */
export function isDodoCheckoutUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === "https:" && (url.hostname === "dodopayments.com" || url.hostname.endsWith(".dodopayments.com"));
}

export function createDodoProvider(client: DodoClient, config: { mode: PayMode; productIds: Record<string, string> }): DodoProvider {
  const productRef = (productId: string): string => {
    const ref = config.productIds[productId];
    if (!ref) throw new DodoConfigError(`DODO_PRODUCT_IDS has no ${productId}`);
    return ref;
  };
  const belongs = (payment: DodoPayment, order: ProviderOrder) =>
    payment.metadata?.order_id === order.id || (order.provider_ref !== null && payment.checkout_session_id === order.provider_ref);

  return {
    id: "dodo",
    mode: config.mode,

    async checkout(order, origin) {
      const productId = productRef(order.product_id);
      const back = (page: "success" | "fail") => `${origin}/${order.locale}/pay/${page}?order=${encodeURIComponent(order.id)}`;
      const session = await client.createCheckout({ productId, orderId: order.id, returnUrl: back("success"), cancelUrl: back("fail") });
      if (!session.session_id || !session.checkout_url) throw new DodoError(200, "NO_CHECKOUT_URL", "the session came back without a checkout URL");
      // The mock's page is on our own origin (STARLOG_PAY=mock, never in production).
      if (config.mode !== "mock" && !isDodoCheckoutUrl(session.checkout_url)) throw new DodoError(200, "BAD_CHECKOUT_URL", "the checkout URL is not on a Dodo host");
      return { sessionId: session.session_id, url: session.checkout_url };
    },

    async paymentOrderRef(paymentId) {
      let payment: DodoPayment;
      try {
        payment = await client.getPayment(paymentId);
      } catch (error) {
        if (error instanceof DodoError && error.status === 404) return null;
        throw error;
      }
      const orderId = payment.metadata?.order_id;
      return { orderId: typeof orderId === "string" ? orderId : null, sessionId: payment.checkout_session_id ?? null };
    },

    async fetchPaid(order, ref) {
      let paymentId = ref;
      if (!paymentId) {
        if (!order.provider_ref) return "pending";
        paymentId = (await client.getCheckout(order.provider_ref)).payment_id;
        if (!paymentId) return "pending";
      }
      const payment = await client.getPayment(paymentId);
      if (!belongs(payment, order)) throw new Error(`Dodo payment ${payment.payment_id} is not order ${order.id}'s`);
      if (payment.status === "succeeded") {
        return {
          provider: "dodo",
          paymentRef: payment.payment_id,
          amount: payment.total_amount,
          currencyCode: payment.currency,
          mode: config.mode,
          approvedAt: payment.created_at ?? null,
          status: payment.status,
          method: payment.payment_method ?? null,
          receiptUrl: null,
        };
      }
      return payment.status === "failed" || payment.status === "cancelled" ? "failed" : "pending";
    },

    async refunded(order) {
      if (!order.payment_key) return null;
      let payment: DodoPayment;
      try {
        payment = await client.getPayment(order.payment_key);
      } catch {
        return null;
      }
      const live = (payment.refunds ?? []).filter((refund) => refund.status === "succeeded" || IN_FLIGHT.has(refund.status));
      if (live.some((refund) => refund.amount === null || (refund.currency !== null && refund.currency !== payment.currency))) return null;
      return { total: live.reduce((sum, refund) => sum + (refund.amount ?? 0), 0), pending: live.some((refund) => IN_FLIGHT.has(refund.status)) };
    },

    async refundsOf(order) {
      if (!order.payment_key) return null;
      let payment: DodoPayment;
      try {
        payment = await client.getPayment(order.payment_key);
      } catch {
        return null;
      }
      return {
        total: payment.total_amount,
        currency: payment.currency,
        refunds: (payment.refunds ?? []).map((refund) => ({
          ref: refund.refund_id, status: refund.status, amount: refund.amount ?? null, currency: refund.currency ?? null, partial: refund.is_partial === true,
        })),
      };
    },

    async dispute(disputeId) {
      let found: DodoDispute;
      try {
        found = await client.getDispute(disputeId);
      } catch (error) {
        if (error instanceof DodoError && error.status === 404) return null;
        throw error;
      }
      return {
        id: found.dispute_id,
        paymentRef: found.payment_id,
        status: String(found.dispute_status ?? "").replace(/^dispute_/, ""),
        amount: /^\d+$/.test(found.amount ?? "") ? Number(found.amount) : null,
        currency: found.currency ?? null,
        respondBy: found.respond_by ?? null,
      };
    },

    async refund(order, amount, reason, key) {
      if (!order.payment_key) return { failed: "NO_PAYMENT" };
      const part = amount === null ? undefined : { itemId: productRef(order.product_id), amount, currency: order.currency_code };
      try {
        const sent = await client.createRefund({ paymentId: order.payment_key, reason, idempotencyKey: key, part });
        if (sent.status === "failed") return { failed: "REFUND_FAILED" };
        return { ref: sent.refund_id, state: sent.status === "succeeded" ? "done" : "pending" };
      } catch (error) {
        if (error instanceof DodoError && !isUnknownDodoError(error)) return { failed: error.code };
        throw error;
      }
    },
  };
}
