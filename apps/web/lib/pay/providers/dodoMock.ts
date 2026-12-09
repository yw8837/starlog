import "server-only";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { DodoError, type DodoClient, type DodoPayment, type DodoRefund } from "./dodoClient";

type Op = "checkout" | "getCheckout" | "getPayment" | "refund";

export interface MockDodo extends DodoClient {
  reset(): void;
  /** The next `op` call fails with `error` (nothing happens). */
  failNext(op: Op, error: DodoError): void;
  /**
   * The buyer finishes the session's checkout: a payment in `status` (succeeded by default) of the product's dollar price,
   * or of `amount` / `currency` when given (a mismatch). Returns the payment id.
   */
  pay(sessionId: string, options?: { status?: "succeeded" | "failed" | "processing"; amount?: number; currency?: string }): string;
  /** A payment's later status (a processing payment that succeeds or fails). */
  setStatus(paymentId: string, status: "succeeded" | "failed" | "processing"): void;
}

/** The mock's product ids: `mock_<our product id>`. */
export const MOCK_DODO_PRODUCT_IDS: Record<string, string> = Object.fromEntries(Object.keys(INTL_USD_CENTS).map((id) => [id, `mock_${id}`]));

/**
 * STARLOG_PAY=mock (tests, e2e, local dev; production refuses it): an in-memory Dodo, deterministic ids, nothing sent
 * anywhere. Sessions point at /en/pay/mock (plan task 7.3) on the return URL's own origin; a payment carries the session id
 * and the order id as Dodo's do; a refund succeeds at once and replays its Idempotency-Key's first answer.
 */
export function createMockDodo(): MockDodo {
  let seq = 0;
  const sessions = new Map<string, { productId: string; orderId: string; paymentId: string | null }>();
  const payments = new Map<string, DodoPayment>();
  const refundsByKey = new Map<string, DodoRefund>();
  const planned = new Map<Op, DodoError>();
  const take = (op: Op) => {
    const error = planned.get(op);
    planned.delete(op);
    if (error) throw error;
  };
  const notFound = () => new DodoError(404, "NOT_FOUND", "not found");
  const findPayment = (paymentId: string) => {
    const payment = payments.get(paymentId);
    if (!payment) throw notFound();
    return payment;
  };

  return {
    env: "test_mode",
    reset() {
      seq = 0;
      sessions.clear();
      payments.clear();
      refundsByKey.clear();
      planned.clear();
    },
    failNext(op, error) {
      planned.set(op, error);
    },
    pay(sessionId, options = {}) {
      const session = sessions.get(sessionId);
      if (!session) throw notFound();
      const ourId = session.productId.replace(/^mock_/, "") as keyof typeof INTL_USD_CENTS;
      const paymentId = `pay_mock_${++seq}`;
      payments.set(paymentId, {
        payment_id: paymentId,
        status: options.status ?? "succeeded",
        total_amount: options.amount ?? INTL_USD_CENTS[ourId],
        currency: options.currency ?? "USD",
        checkout_session_id: sessionId,
        metadata: { order_id: session.orderId },
        refunds: [],
        created_at: new Date().toISOString(),
        payment_method: "card",
      });
      session.paymentId = paymentId;
      return paymentId;
    },
    setStatus(paymentId, status) {
      findPayment(paymentId).status = status;
    },
    async createCheckout({ productId, orderId, returnUrl }) {
      take("checkout");
      const sessionId = `cks_mock_${++seq}`;
      sessions.set(sessionId, { productId, orderId, paymentId: null });
      return { session_id: sessionId, checkout_url: `${new URL(returnUrl).origin}/en/pay/mock?session=${sessionId}` };
    },
    async getCheckout(sessionId) {
      take("getCheckout");
      const session = sessions.get(sessionId);
      if (!session) throw notFound();
      return { id: sessionId, payment_id: session.paymentId, payment_status: session.paymentId ? payments.get(session.paymentId)!.status : null };
    },
    async getPayment(paymentId) {
      take("getPayment");
      return structuredClone(findPayment(paymentId));
    },
    async listRefunds(paymentId) {
      take("getPayment");
      return structuredClone(findPayment(paymentId).refunds);
    },
    async createRefund({ paymentId, idempotencyKey, part }) {
      const seen = refundsByKey.get(idempotencyKey);
      if (seen) return structuredClone(seen);
      take("refund");
      const payment = findPayment(paymentId);
      const refunded = payment.refunds.reduce((sum, refund) => sum + (refund.amount ?? 0), 0);
      const amount = part ? part.amount : payment.total_amount - refunded;
      if (amount <= 0 || refunded + amount > payment.total_amount) throw new DodoError(422, "PAYMENT_ALREADY_REFUNDED", "nothing left to refund");
      const refund: DodoRefund = {
        refund_id: `ref_mock_${++seq}`, payment_id: paymentId, status: "succeeded", amount, currency: payment.currency,
        is_partial: refunded + amount < payment.total_amount, created_at: new Date().toISOString(),
      };
      payment.refunds.push(refund);
      refundsByKey.set(idempotencyKey, refund);
      return structuredClone(refund);
    },
    async getDispute() {
      throw notFound();
    },
  };
}

export const mockDodo = createMockDodo();
