import "server-only";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { DodoError, type DodoClient, type DodoDispute, type DodoPayment, type DodoRefund } from "./dodoClient";

/** `refundAnswer`: the next refund is made, then its answer is lost (`error` thrown after it). */
type Op = "checkout" | "getCheckout" | "getPayment" | "refund" | "refundAnswer" | "getDispute";

export interface MockDodo extends DodoClient {
  reset(): void;
  /** The next `op` call fails with `error` (nothing happens, except for `refundAnswer`). */
  failNext(op: Op, error: DodoError): void;
  /** Refunds made from now on start in `status` (succeeded by default), as Dodo's asynchronous refunds do (plan task 4.2). */
  refundsStartAs(status: "succeeded" | "pending"): void;
  /** A refund's later status (its webhook comes separately). */
  setRefundStatus(refundId: string, status: "succeeded" | "failed" | "pending" | "review"): void;
  /** A refund made in Dodo's dashboard, not through the API: whole, or `amount` of it. Returns its id. */
  dashboardRefund(paymentId: string, amount?: number, status?: "succeeded" | "pending"): string;
  /** A dispute on a payment in `status` (opened, won, …; Dodo's `dispute_` prefix is added). Returns its id. */
  dispute(paymentId: string, status: string, disputeId?: string): string;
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
 * STARLOG_PAY=mock (tests, e2e, local dev; production refuses it): an in-memory Dodo, counted ids, nothing sent
 * anywhere. Sessions point at /en/pay/mock (plan task 7.3) on the return URL's own origin; a payment carries the session id
 * and the order id as Dodo's do; a refund succeeds at once and replays its Idempotency-Key's first answer.
 */
export function createMockDodo(): MockDodo {
  let seq = 0;
  // Each mock (a server start) tags its ids: the local D1 outlives the process, and a restarted count once met the
  // pay_mock_2 a run two days earlier left there (UNIQUE payment_key, 2026-12-17 gate: 6 English checkouts never confirmed).
  const run = crypto.randomUUID().slice(0, 8);
  const sessions = new Map<string, { productId: string; orderId: string; paymentId: string | null }>();
  const payments = new Map<string, DodoPayment>();
  const refundsByKey = new Map<string, DodoRefund>();
  const disputes = new Map<string, DodoDispute>();
  const planned = new Map<Op, DodoError>();
  let refundStart: "succeeded" | "pending" = "succeeded";
  const findRefund = (refundId: string) => {
    for (const payment of payments.values()) {
      const refund = payment.refunds.find((item) => item.refund_id === refundId);
      if (refund) return refund;
    }
    throw new DodoError(404, "NOT_FOUND", "not found");
  };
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
      disputes.clear();
      planned.clear();
      refundStart = "succeeded";
    },
    failNext(op, error) {
      planned.set(op, error);
    },
    refundsStartAs(status) {
      refundStart = status;
    },
    setRefundStatus(refundId, status) {
      findRefund(refundId).status = status;
    },
    dashboardRefund(paymentId, amount, status = "succeeded") {
      const payment = findPayment(paymentId);
      const refunded = payment.refunds.filter((item) => item.status !== "failed").reduce((sum, item) => sum + (item.amount ?? 0), 0);
      const value = amount ?? payment.total_amount - refunded;
      const refund: DodoRefund = {
        refund_id: `ref_mock_${run}_${++seq}`, payment_id: paymentId, status, amount: value, currency: payment.currency,
        is_partial: refunded + value < payment.total_amount, created_at: new Date().toISOString(),
      };
      payment.refunds.push(refund);
      return refund.refund_id;
    },
    dispute(paymentId, status, disputeId = `dsp_mock_${run}_${++seq}`) {
      const payment = findPayment(paymentId);
      disputes.set(disputeId, {
        dispute_id: disputeId, payment_id: paymentId, amount: String(payment.total_amount), currency: payment.currency,
        dispute_status: `dispute_${status}`, respond_by: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      });
      return disputeId;
    },
    pay(sessionId, options = {}) {
      const session = sessions.get(sessionId);
      if (!session) throw notFound();
      const ourId = session.productId.replace(/^mock_/, "") as keyof typeof INTL_USD_CENTS;
      const paymentId = `pay_mock_${run}_${++seq}`;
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
      if (payment.refunds.some((refund) => refund.status === "pending" || refund.status === "review")) {
        throw new DodoError(422, "EXISTING_REFUND_REQUEST_PROCESSING", "a refund is still being processed");
      }
      const refunded = payment.refunds.filter((refund) => refund.status !== "failed").reduce((sum, refund) => sum + (refund.amount ?? 0), 0);
      const amount = part ? part.amount : payment.total_amount - refunded;
      if (amount <= 0 || refunded + amount > payment.total_amount) throw new DodoError(422, "PAYMENT_ALREADY_REFUNDED", "nothing left to refund");
      const refund: DodoRefund = {
        refund_id: `ref_mock_${run}_${++seq}`, payment_id: paymentId, status: refundStart, amount, currency: payment.currency,
        is_partial: refunded + amount < payment.total_amount, created_at: new Date().toISOString(),
      };
      payment.refunds.push(refund);
      refundsByKey.set(idempotencyKey, refund);
      take("refundAnswer");
      return structuredClone(refund);
    },
    async getDispute(disputeId) {
      take("getDispute");
      const found = disputes.get(disputeId);
      if (!found) throw notFound();
      return structuredClone(found);
    },
  };
}

/** The one mock instance (kept on globalThis so every route bundle in `next dev` shares it, as lib/pay/tossMock.ts does). */
export const mockDodo: MockDodo = ((globalThis as unknown as { __starlogMockDodo?: MockDodo }).__starlogMockDodo ??= createMockDodo());
