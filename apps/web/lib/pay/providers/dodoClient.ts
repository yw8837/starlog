import "server-only";

/**
 * Dodo Payments REST API with plain fetch (plan 2026-12-07 task 3.3; design B5: no SDK). Every fact is in
 * docs/ops/dodo-api-notes.md with its page. Server only: the API key never leaves the Worker.
 * - Host by DODO_ENV (F1); `Authorization: Bearer <key>`.
 * - A checkout session gets the product, the return and cancel URLs, the order id in metadata, USD, and no discount code or
 *   currency choice for the buyer (F2, F3): never a name or email.
 * - A payment's refunds are read from GET /payments/{id} (F7): GET /refunds cannot filter by payment (F8).
 * - A refund is whole without `part`; a part names the Dodo product, the amount and the currency paid (F9). It always
 *   carries an Idempotency-Key (F10).
 * - Errors: DodoError with Dodo's `code` (F11); no answer or a timeout is status 0, NETWORK. Each call waits at most
 *   `timeoutMs` (30 s, as Toss).
 */

export const DODO_HOSTS = { test_mode: "https://test.dodopayments.com", live_mode: "https://live.dodopayments.com" } as const;
export type DodoEnv = keyof typeof DODO_HOSTS;

export class DodoError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = "DodoError";
  }
}

/** No answer, a server error or a request still running under its key: the call may have gone through (look before deciding). */
export const isUnknownDodoError = (error: unknown): boolean =>
  !(error instanceof DodoError) || error.status === 0 || error.status >= 500 || error.code === "IDEMPOTENCY_KEY_IN_PROGRESS" || error.code === "IDEMPOTENCY_OUTCOME_UNKNOWN";

export type DodoRefundStatus = "succeeded" | "failed" | "pending" | "review";

export interface DodoRefund {
  refund_id: string;
  payment_id: string;
  status: DodoRefundStatus;
  amount: number | null;
  currency: string | null;
  is_partial: boolean;
  created_at: string;
}

export interface DodoPayment {
  payment_id: string;
  /** succeeded, failed, cancelled, processing, requires_… (F7); null when Dodo has none yet */
  status: string | null;
  /** what the buyer was charged, tax included, in the smallest unit of `currency` */
  total_amount: number;
  currency: string;
  checkout_session_id?: string | null;
  metadata?: Record<string, unknown> | null;
  refunds: DodoRefund[];
  created_at: string;
  payment_method?: string | null;
}

export interface DodoCheckoutSession {
  session_id: string;
  checkout_url: string | null;
}

export interface DodoSessionStatus {
  id: string;
  /** null while the buyer is still on the details step */
  payment_id: string | null;
  payment_status: string | null;
}

export interface DodoDispute {
  dispute_id: string;
  payment_id: string;
  /** a decimal string (Dodo's type) */
  amount: string;
  currency: string;
  /** dispute_opened, dispute_challenged, dispute_won, dispute_lost, dispute_accepted, dispute_cancelled, dispute_expired (F20, F21) */
  dispute_status: string;
  /** the evidence deadline (F21) */
  respond_by?: string | null;
}

export interface DodoClient {
  env: DodoEnv;
  createCheckout(input: { productId: string; orderId: string; returnUrl: string; cancelUrl: string }): Promise<DodoCheckoutSession>;
  getCheckout(sessionId: string): Promise<DodoSessionStatus>;
  getPayment(paymentId: string): Promise<DodoPayment>;
  listRefunds(paymentId: string): Promise<DodoRefund[]>;
  createRefund(input: { paymentId: string; reason: string; idempotencyKey: string; part?: { itemId: string; amount: number; currency: string } }): Promise<DodoRefund>;
  getDispute(disputeId: string): Promise<DodoDispute>;
}

export function createDodoClient(apiKey: string, env: DodoEnv, fetchImpl: typeof fetch = fetch, timeoutMs = 30_000): DodoClient {
  const call = async <T>(path: string, init: { method: "GET" | "POST"; body?: unknown; idempotencyKey?: string } = { method: "GET" }): Promise<T> => {
    const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
    let response: Response;
    try {
      response = await fetchImpl(`${DODO_HOSTS[env]}${path}`, {
        method: init.method,
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new DodoError(0, "NETWORK", "no response from Dodo");
    }
    const data = (await response.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
    if (!response.ok) {
      throw new DodoError(response.status, typeof data?.code === "string" ? data.code : "UNKNOWN", typeof data?.message === "string" ? data.message : "");
    }
    return data as T;
  };
  const id = encodeURIComponent;
  return {
    env,
    createCheckout: ({ productId, orderId, returnUrl, cancelUrl }) =>
      call<DodoCheckoutSession>("/checkouts", {
        method: "POST",
        body: {
          product_cart: [{ product_id: productId, quantity: 1 }],
          return_url: returnUrl,
          cancel_url: cancelUrl,
          billing_currency: "USD",
          metadata: { order_id: orderId },
          feature_flags: { allow_discount_code: false, allow_currency_selection: false },
        },
      }),
    getCheckout: (sessionId) => call<DodoSessionStatus>(`/checkouts/${id(sessionId)}`),
    getPayment: (paymentId) => call<DodoPayment>(`/payments/${id(paymentId)}`),
    listRefunds: async (paymentId) => (await call<DodoPayment>(`/payments/${id(paymentId)}`)).refunds ?? [],
    createRefund: ({ paymentId, reason, idempotencyKey, part }) =>
      call<DodoRefund>("/refunds", {
        method: "POST",
        body: { payment_id: paymentId, reason, ...(part ? { currency: part.currency, items: [{ item_id: part.itemId, amount: part.amount }] } : {}) },
        idempotencyKey,
      }),
    getDispute: (disputeId) => call<DodoDispute>(`/disputes/${id(disputeId)}`),
  };
}
