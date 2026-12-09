import { afterEach, describe, expect, it, vi } from "vitest";
import { DodoConfigError, createDodoProvider, isDodoCheckoutUrl } from "./dodo";
import { DodoError, type DodoClient, type DodoPayment, type DodoRefund } from "./dodoClient";
import { dodoProvider } from "./index";
import type { ProviderOrder } from "./types";

/**
 * The Dodo adapter (plan 2026-12-07 task 3.4) over a fake DodoClient: the product id mapping, what a payment becomes
 * (paid, pending, failed), the refunds summed, and a refund's answer. No request leaves the test.
 */

const ORDER: ProviderOrder = { id: "ord_fake_1", product_id: "tarot", currency_code: "USD", locale: "en", provider_ref: "cks_fake_1", payment_key: "pay_fake_1" };
const PRODUCT_IDS = { tarot: "pdt_fake_tarot", "set-2027": "pdt_fake_set" };

const payment = (over: Partial<DodoPayment> = {}): DodoPayment => ({
  payment_id: "pay_fake_1", status: "succeeded", total_amount: 399, currency: "USD", checkout_session_id: "cks_fake_1",
  metadata: { order_id: "ord_fake_1" }, refunds: [], created_at: "2026-12-09T03:00:00Z", payment_method: "card", ...over,
});
const refund = (status: DodoRefund["status"], amount: number | null, currency: string | null = "USD"): DodoRefund => ({
  refund_id: `ref_${status}_${amount}`, payment_id: "pay_fake_1", status, amount, currency, is_partial: true, created_at: "2026-12-09T04:00:00Z",
});

function fakeClient(over: Partial<DodoClient> = {}): DodoClient & { sent: unknown[] } {
  const sent: unknown[] = [];
  return {
    env: "test_mode",
    sent,
    createCheckout: async (input) => {
      sent.push(input);
      return { session_id: "cks_fake_1", checkout_url: "https://test.checkout.dodopayments.com/fake" };
    },
    getCheckout: async () => ({ id: "cks_fake_1", payment_id: "pay_fake_1", payment_status: "succeeded" }),
    getPayment: async () => payment(),
    listRefunds: async () => [],
    createRefund: async (input) => {
      sent.push(input);
      return refund("pending", 399);
    },
    getDispute: async () => {
      throw new DodoError(404, "NOT_FOUND", "");
    },
    ...over,
  };
}

const provider = (client: DodoClient, productIds: Record<string, string> = PRODUCT_IDS) => createDodoProvider(client, { mode: "dodo_test", productIds });

describe("the Dodo adapter", () => {
  it("checkout: the order's Dodo product, back to /en/pay/success and /en/pay/fail with the order id", async () => {
    const client = fakeClient();
    expect(await provider(client).checkout(ORDER, "https://example.test")).toEqual({ sessionId: "cks_fake_1", url: "https://test.checkout.dodopayments.com/fake" });
    expect(client.sent).toEqual([
      { productId: "pdt_fake_tarot", orderId: "ord_fake_1", returnUrl: "https://example.test/en/pay/success?order=ord_fake_1", cancelUrl: "https://example.test/en/pay/fail?order=ord_fake_1" },
    ]);
  });

  it("a product without a Dodo product id is a config error, and nothing is sent", async () => {
    const client = fakeClient();
    await expect(provider(client, {}).checkout(ORDER, "https://example.test")).rejects.toBeInstanceOf(DodoConfigError);
    await expect(provider(client, { saju: "pdt_fake_saju" }).refund(ORDER, 100, "unused", "pr_1")).rejects.toBeInstanceOf(DodoConfigError);
    expect(client.sent).toEqual([]);
  });

  it("a succeeded 399 USD payment under test_mode → a PaidRecord with mode dodo_test, by id or found through the session", async () => {
    const record = {
      provider: "dodo", paymentRef: "pay_fake_1", amount: 399, currencyCode: "USD", mode: "dodo_test",
      approvedAt: "2026-12-09T03:00:00Z", status: "succeeded", method: "card", receiptUrl: null,
    };
    expect(await provider(fakeClient()).fetchPaid(ORDER, "pay_fake_1")).toEqual(record);
    expect(await provider(fakeClient()).fetchPaid(ORDER, null)).toEqual(record);
  });

  it("reports what was charged, not the order's figures (a mismatch is the caller's to judge)", async () => {
    const client = fakeClient({ getPayment: async () => payment({ total_amount: 450, currency: "EUR" }) });
    expect(await provider(client).fetchPaid(ORDER, "pay_fake_1")).toMatchObject({ amount: 450, currencyCode: "EUR" });
  });

  it("pending: still processing, waiting for the buyer, or no payment on the session yet", async () => {
    for (const status of ["processing", "requires_customer_action", null]) {
      expect(await provider(fakeClient({ getPayment: async () => payment({ status }) })).fetchPaid(ORDER, "pay_fake_1"), String(status)).toBe("pending");
    }
    const noPaymentYet = fakeClient({ getCheckout: async () => ({ id: "cks_fake_1", payment_id: null, payment_status: null }) });
    expect(await provider(noPaymentYet).fetchPaid(ORDER, null)).toBe("pending");
    expect(await provider(fakeClient()).fetchPaid({ ...ORDER, provider_ref: null }, null)).toBe("pending");
  });

  it("failed: failed or cancelled", async () => {
    for (const status of ["failed", "cancelled"]) {
      expect(await provider(fakeClient({ getPayment: async () => payment({ status }) })).fetchPaid(ORDER, "pay_fake_1"), status).toBe("failed");
    }
  });

  it("refuses a payment that is not this order's (other metadata, other session)", async () => {
    const stranger = fakeClient({ getPayment: async () => payment({ metadata: { order_id: "ord_other" }, checkout_session_id: "cks_other" }) });
    await expect(provider(stranger).fetchPaid(ORDER, "pay_fake_1")).rejects.toThrow(/not order/);
    const bySession = fakeClient({ getPayment: async () => payment({ metadata: null }) });
    expect(await provider(bySession).fetchPaid(ORDER, "pay_fake_1")).toMatchObject({ amount: 399 });
  });

  it("refunded: succeeded and in-flight refunds summed, in-flight flagged; failed ones ignored", async () => {
    const client = fakeClient({ getPayment: async () => payment({ refunds: [refund("succeeded", 100), refund("pending", 200), refund("review", 50), refund("failed", 399)] }) });
    expect(await provider(client).refunded(ORDER)).toEqual({ total: 350, pending: true });
    const done = fakeClient({ getPayment: async () => payment({ refunds: [refund("succeeded", 399)] }) });
    expect(await provider(done).refunded(ORDER)).toEqual({ total: 399, pending: false });
    expect(await provider(fakeClient()).refunded(ORDER)).toEqual({ total: 0, pending: false });
  });

  it("refunded cannot be told: no payment, a failed look-up, an amount missing, a refund in another currency", async () => {
    expect(await provider(fakeClient()).refunded({ ...ORDER, payment_key: null })).toBeNull();
    expect(await provider(fakeClient({ getPayment: async () => Promise.reject(new DodoError(0, "NETWORK", "")) })).refunded(ORDER)).toBeNull();
    expect(await provider(fakeClient({ getPayment: async () => payment({ refunds: [refund("pending", null)] }) })).refunded(ORDER)).toBeNull();
    expect(await provider(fakeClient({ getPayment: async () => payment({ refunds: [refund("succeeded", 100, "EUR")] }) })).refunded(ORDER)).toBeNull();
  });

  it("refund: whole without a part, a part of the order's product in its currency, under the caller's key", async () => {
    const client = fakeClient();
    expect(await provider(client).refund(ORDER, null, "unused", "pr_1")).toEqual({ ref: "ref_pending_399", state: "pending" });
    await provider(client).refund({ ...ORDER, product_id: "set-2027" }, 700, "unused", "pr_2");
    expect(client.sent).toEqual([
      { paymentId: "pay_fake_1", reason: "unused", idempotencyKey: "pr_1", part: undefined },
      { paymentId: "pay_fake_1", reason: "unused", idempotencyKey: "pr_2", part: { itemId: "pdt_fake_set", amount: 700, currency: "USD" } },
    ]);
  });

  it("refund: Dodo's refusal is `failed` with its code; no answer throws (the outcome is unknown)", async () => {
    const refused = fakeClient({ createRefund: async () => Promise.reject(new DodoError(422, "PARTIAL_REFUND_NOT_ALLOWED", "")) });
    expect(await provider(refused).refund(ORDER, 100, "unused", "pr_1")).toEqual({ failed: "PARTIAL_REFUND_NOT_ALLOWED" });
    const lost = fakeClient({ createRefund: async () => Promise.reject(new DodoError(0, "NETWORK", "")) });
    await expect(provider(lost).refund(ORDER, 100, "unused", "pr_1")).rejects.toMatchObject({ code: "NETWORK" });
    const done = fakeClient({ createRefund: async () => refund("succeeded", 399) });
    expect(await provider(done).refund(ORDER, null, "unused", "pr_1")).toEqual({ ref: "ref_succeeded_399", state: "done" });
  });
});

afterEach(() => vi.restoreAllMocks());

describe("finding a payment's order from Dodo's own object (a webhook without our clues)", () => {
  it("reads the order id we put in metadata and the checkout session", async () => {
    expect(await provider(fakeClient()).paymentOrderRef("pay_fake_1")).toEqual({ orderId: "ord_fake_1", sessionId: "cks_fake_1" });
    const bare = fakeClient({ getPayment: async () => payment({ metadata: { order_id: 42 }, checkout_session_id: null }) });
    expect(await provider(bare).paymentOrderRef("pay_fake_1")).toEqual({ orderId: null, sessionId: null });
  });

  it("a payment Dodo does not know is null; no answer throws (try again later)", async () => {
    const missing = fakeClient({ getPayment: async () => Promise.reject(new DodoError(404, "NOT_FOUND", "")) });
    expect(await provider(missing).paymentOrderRef("pay_fake_1")).toBeNull();
    const down = fakeClient({ getPayment: async () => Promise.reject(new DodoError(0, "NETWORK", "")) });
    await expect(provider(down).paymentOrderRef("pay_fake_1")).rejects.toMatchObject({ code: "NETWORK" });
  });
});

describe("the checkout URL handed to the buyer", () => {
  it("must be https on a Dodo host", () => {
    expect(isDodoCheckoutUrl("https://test.checkout.dodopayments.com/session/cks_fake_1")).toBe(true);
    expect(isDodoCheckoutUrl("https://checkout.dodopayments.com/session/cks_fake_1")).toBe(true);
    for (const url of ["http://test.checkout.dodopayments.com/x", "https://evil.example/x", "https://dodopayments.com.evil.example/x", "https://evildodopayments.com/x", "javascript:alert(1)", "not a url"]) {
      expect(isDodoCheckoutUrl(url), url).toBe(false);
    }
  });

  it("checkout refuses a session whose URL is not on a Dodo host", async () => {
    const client = fakeClient({ createCheckout: async () => ({ session_id: "cks_fake_1", checkout_url: "https://evil.example/pay" }) });
    await expect(provider(client).checkout(ORDER, "https://example.test")).rejects.toMatchObject({ code: "BAD_CHECKOUT_URL" });
  });
});

describe("dodoProvider (the registry)", () => {
  it("logs the English config problems once by name, never a value", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const env = {
      NODE_ENV: "production", STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo",
      DODO_PAYMENTS_API_KEY: "dodo_test_made_up.secretvalue", DODO_ENV: "live_mode",
    } as unknown as NodeJS.ProcessEnv;
    dodoProvider(env);
    dodoProvider(env);
    expect(error).toHaveBeenCalledTimes(1);
    const line = String(error.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toEqual({
      evt: "config.intl_pay_invalid",
      problems: ["DODO_PAYMENTS_API_KEY does not match DODO_ENV", "DODO_PAYMENTS_WEBHOOK_KEY", "DODO_PRODUCT_IDS (tarot, saju, tarot-deep, match, newyear-2027, set-2027)"],
    });
    expect(line).not.toContain("secretvalue");
  });
});
