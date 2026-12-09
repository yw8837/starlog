import { describe, expect, it } from "vitest";
import { DODO_HOSTS, DodoError, createDodoClient } from "./dodoClient";

/**
 * The Dodo REST client (plan 2026-12-07 task 3.3; facts in docs/ops/dodo-api-notes.md) against a fake fetch: no request
 * ever leaves the test. The key is made up.
 */

const KEY = "made-up-dodo-key-for-client-tests";

interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function fakeFetch(reply: (seen: Seen) => Response | Promise<Response>): { fetch: typeof fetch; calls: Seen[] } {
  const calls: Seen[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const seen: Seen = {
      url: String(input),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    };
    calls.push(seen);
    return reply(seen);
  }) as typeof fetch;
  return { fetch: impl, calls };
}

/** The one request a call made. */
function onlyCall(calls: Seen[]): Seen {
  expect(calls).toHaveLength(1);
  const [call] = calls;
  if (!call) throw new Error("no request was made");
  return call;
}

const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });

const PAYMENT = {
  payment_id: "pay_fake_1", status: "succeeded", total_amount: 399, currency: "USD", checkout_session_id: "cks_fake_1",
  metadata: { order_id: "ord_fake_1" }, created_at: "2026-12-09T03:00:00Z", payment_method: "card",
  refunds: [{ refund_id: "ref_fake_1", payment_id: "pay_fake_1", status: "succeeded", amount: 100, currency: "USD", is_partial: true, created_at: "2026-12-09T04:00:00Z" }],
};

describe("createDodoClient", () => {
  it("POST /checkouts: the product, return and cancel URLs, the order id in metadata, USD, no discount or currency choice, no name or email", async () => {
    const { fetch, calls } = fakeFetch(() => ok({ session_id: "cks_fake_1", checkout_url: "https://test.checkout.dodopayments.com/fake" }));
    const client = createDodoClient(KEY, "test_mode", fetch);
    const session = await client.createCheckout({
      productId: "pdt_fake_tarot", orderId: "ord_fake_1",
      returnUrl: "https://example.test/en/pay/success?order=ord_fake_1", cancelUrl: "https://example.test/en/pay/fail?order=ord_fake_1",
    });
    expect(session).toEqual({ session_id: "cks_fake_1", checkout_url: "https://test.checkout.dodopayments.com/fake" });
    expect(calls).toHaveLength(1);
    expect(onlyCall(calls)).toMatchObject({ url: "https://test.dodopayments.com/checkouts", method: "POST" });
    expect(onlyCall(calls).headers).toMatchObject({ authorization: `Bearer ${KEY}`, "content-type": "application/json" });
    expect(onlyCall(calls).body).toEqual({
      product_cart: [{ product_id: "pdt_fake_tarot", quantity: 1 }],
      return_url: "https://example.test/en/pay/success?order=ord_fake_1",
      cancel_url: "https://example.test/en/pay/fail?order=ord_fake_1",
      billing_currency: "USD",
      metadata: { order_id: "ord_fake_1" },
      feature_flags: { allow_discount_code: false, allow_currency_selection: false },
    });
    const body = JSON.stringify(onlyCall(calls).body);
    expect(body).not.toMatch(/customer|email|name"/);
  });

  it("switches host with DODO_ENV: test_mode → test, live_mode → live", async () => {
    for (const env of ["test_mode", "live_mode"] as const) {
      const { fetch, calls } = fakeFetch(() => ok(PAYMENT));
      await createDodoClient(KEY, env, fetch).getPayment("pay_fake_1");
      expect(onlyCall(calls).url).toBe(`${DODO_HOSTS[env]}/payments/pay_fake_1`);
    }
    expect(DODO_HOSTS).toEqual({ test_mode: "https://test.dodopayments.com", live_mode: "https://live.dodopayments.com" });
  });

  it("reads a session's payment, a payment, and a payment's refunds (GET /payments/{id}: the refund list has no payment filter)", async () => {
    const { fetch, calls } = fakeFetch((seen) =>
      seen.url.includes("/checkouts/") ? ok({ id: "cks_fake_1", created_at: "2026-12-09T03:00:00Z", payment_id: "pay_fake_1", payment_status: "succeeded" }) : ok(PAYMENT),
    );
    const client = createDodoClient(KEY, "test_mode", fetch);
    expect(await client.getCheckout("cks_fake_1")).toMatchObject({ payment_id: "pay_fake_1", payment_status: "succeeded" });
    expect(await client.getPayment("pay_fake_1")).toMatchObject({ payment_id: "pay_fake_1", total_amount: 399, currency: "USD" });
    expect(await client.listRefunds("pay_fake_1")).toEqual(PAYMENT.refunds);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET https://test.dodopayments.com/checkouts/cks_fake_1",
      "GET https://test.dodopayments.com/payments/pay_fake_1",
      "GET https://test.dodopayments.com/payments/pay_fake_1",
    ]);
  });

  it("POST /refunds: whole without items; part with the item, the amount and the paid currency; the idempotency key always", async () => {
    const { fetch, calls } = fakeFetch(() => ok({ refund_id: "ref_fake_2", payment_id: "pay_fake_1", status: "pending", amount: 700, currency: "USD", is_partial: true, created_at: "2026-12-09T05:00:00Z" }));
    const client = createDodoClient(KEY, "test_mode", fetch);
    await client.createRefund({ paymentId: "pay_fake_1", reason: "unused", idempotencyKey: "pr_fake_1" });
    const refund = await client.createRefund({ paymentId: "pay_fake_1", reason: "unused", idempotencyKey: "pr_fake_2", part: { itemId: "pdt_fake_set", amount: 700, currency: "USD" } });
    expect(refund).toMatchObject({ refund_id: "ref_fake_2", status: "pending" });
    expect(calls.map((c) => [c.url, c.headers["idempotency-key"], c.body])).toEqual([
      ["https://test.dodopayments.com/refunds", "pr_fake_1", { payment_id: "pay_fake_1", reason: "unused" }],
      ["https://test.dodopayments.com/refunds", "pr_fake_2", { payment_id: "pay_fake_1", reason: "unused", currency: "USD", items: [{ item_id: "pdt_fake_set", amount: 700 }] }],
    ]);
  });

  it("GET /disputes/{id}", async () => {
    const { fetch, calls } = fakeFetch(() => ok({ dispute_id: "dsp_fake_1", payment_id: "pay_fake_1", amount: "399", currency: "USD", dispute_status: "dispute_opened", dispute_stage: "dispute", created_at: "2026-12-09T03:00:00Z" }));
    expect(await createDodoClient(KEY, "test_mode", fetch).getDispute("dsp_fake_1")).toMatchObject({ dispute_status: "dispute_opened" });
    expect(onlyCall(calls).url).toBe("https://test.dodopayments.com/disputes/dsp_fake_1");
  });

  it("maps an error answer to DodoError with Dodo's code, and a body without one to UNKNOWN", async () => {
    const refused = createDodoClient(KEY, "test_mode", fakeFetch(() => new Response(JSON.stringify({ code: "PARTIAL_REFUND_NOT_ALLOWED", message: "not yet" }), { status: 422 })).fetch);
    await expect(refused.createRefund({ paymentId: "pay_fake_1", reason: "x", idempotencyKey: "k" })).rejects.toMatchObject({ status: 422, code: "PARTIAL_REFUND_NOT_ALLOWED" });
    const broken = createDodoClient(KEY, "test_mode", fakeFetch(() => new Response("<html>", { status: 502 })).fetch);
    const error = await broken.getPayment("pay_fake_1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DodoError);
    expect(error).toMatchObject({ status: 502, code: "UNKNOWN" });
  });

  it("gives up after the timeout and on a network failure: status 0, NETWORK", async () => {
    const hanging = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))) as typeof fetch;
    await expect(createDodoClient(KEY, "test_mode", hanging, 20).getPayment("pay_fake_1")).rejects.toMatchObject({ status: 0, code: "NETWORK" });
    const down = (() => Promise.reject(new TypeError("fetch failed"))) as typeof fetch;
    await expect(createDodoClient(KEY, "test_mode", down).getPayment("pay_fake_1")).rejects.toMatchObject({ status: 0, code: "NETWORK" });
  });

  it("escapes ids in paths", async () => {
    const { fetch, calls } = fakeFetch(() => ok(PAYMENT));
    await createDodoClient(KEY, "test_mode", fetch).getPayment("pay/../x");
    expect(onlyCall(calls).url).toBe("https://test.dodopayments.com/payments/pay%2F..%2Fx");
  });
});
