import { describe, expect, it } from "vitest";
import { fakeWebhookSecret, signedWebhookHeaders, webhookSignature } from "@/lib/testing/dodoWebhook";
import { verifyDodoWebhook } from "./dodoSignature";

/**
 * Dodo webhook signatures (plan 2026-12-07 task 3.2; docs.dodopayments.com/developer-resources/webhooks): Standard Webhooks,
 * HMAC-SHA256 over `{id}.{timestamp}.{body}`, any `v1,` signature of the space-separated list may match, 5 minutes' tolerance.
 * The secret is made up here.
 */

const NOW = Date.parse("2026-12-09T03:00:00Z");
const BODY = JSON.stringify({ business_id: "bus_fake", type: "payment.succeeded", timestamp: "2026-12-09T03:00:00Z", data: { payment_id: "pay_fake_1" } });

describe("verifyDodoWebhook", () => {
  it("accepts a delivery signed with the secret", async () => {
    const secret = fakeWebhookSecret();
    const headers = new Headers(await signedWebhookHeaders(secret, "msg_1", NOW, BODY));
    expect(await verifyDodoWebhook(BODY, headers, secret, NOW)).toBe(true);
  });

  it("refuses one signed with another secret", async () => {
    const headers = new Headers(await signedWebhookHeaders(fakeWebhookSecret(), "msg_1", NOW, BODY));
    expect(await verifyDodoWebhook(BODY, headers, fakeWebhookSecret(), NOW)).toBe(false);
  });

  it("refuses a body with one byte changed", async () => {
    const secret = fakeWebhookSecret();
    const headers = new Headers(await signedWebhookHeaders(secret, "msg_1", NOW, BODY));
    expect(await verifyDodoWebhook(BODY.replace("pay_fake_1", "pay_fake_2"), headers, secret, NOW)).toBe(false);
  });

  it("accepts when the second of two signatures matches (a rotated secret)", async () => {
    const secret = fakeWebhookSecret();
    const signed = await signedWebhookHeaders(secret, "msg_1", NOW, BODY);
    const other = await webhookSignature(fakeWebhookSecret(), "msg_1", Math.floor(NOW / 1000), BODY);
    const headers = new Headers({ ...signed, "webhook-signature": `v1,${other} ${signed["webhook-signature"]}` });
    expect(await verifyDodoWebhook(BODY, headers, secret, NOW)).toBe(true);
  });

  it("refuses a timestamp 6 minutes old (and 6 minutes ahead)", async () => {
    const secret = fakeWebhookSecret();
    const old = new Headers(await signedWebhookHeaders(secret, "msg_1", NOW - 6 * 60_000, BODY));
    const ahead = new Headers(await signedWebhookHeaders(secret, "msg_1", NOW + 6 * 60_000, BODY));
    expect(await verifyDodoWebhook(BODY, old, secret, NOW)).toBe(false);
    expect(await verifyDodoWebhook(BODY, ahead, secret, NOW)).toBe(false);
  });

  it("refuses a delivery missing any of the three headers", async () => {
    const secret = fakeWebhookSecret();
    const signed = await signedWebhookHeaders(secret, "msg_1", NOW, BODY);
    for (const name of ["webhook-id", "webhook-timestamp", "webhook-signature"]) {
      const headers = new Headers(signed);
      headers.delete(name);
      expect(await verifyDodoWebhook(BODY, headers, secret, NOW), name).toBe(false);
    }
  });

  it("matches the public Standard Webhooks test vector (independent of the test helper)", async () => {
    const headers = new Headers({
      "webhook-id": "msg_p5jXN8AQM9LWM0D4loKWxJek",
      "webhook-timestamp": "1614265330",
      "webhook-signature": "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
    });
    const secret = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
    expect(await verifyDodoWebhook('{"test": 2432232314}', headers, secret, 1614265330_000)).toBe(true);
    expect(await verifyDodoWebhook('{"test": 2432232315}', headers, secret, 1614265330_000)).toBe(false);
  });

  it("refuses empty and malformed headers without throwing", async () => {
    const secret = fakeWebhookSecret();
    const signed = await signedWebhookHeaders(secret, "msg_1", NOW, BODY);
    const cases: Array<Partial<Record<keyof typeof signed, string>>> = [
      { "webhook-signature": "" }, { "webhook-signature": "v1," }, { "webhook-signature": "v1,!!!not-base64!!!" }, { "webhook-signature": "   " },
      { "webhook-id": "" }, { "webhook-timestamp": "" }, { "webhook-timestamp": "soon" }, { "webhook-timestamp": "1.5" },
    ];
    for (const change of cases) {
      expect(await verifyDodoWebhook(BODY, new Headers({ ...signed, ...change }), secret, NOW), JSON.stringify(change)).toBe(false);
    }
    expect(await verifyDodoWebhook(BODY, new Headers(signed), "whsec_!!!not-base64", NOW)).toBe(false);
    expect(await verifyDodoWebhook(BODY, new Headers(signed), "", NOW)).toBe(false);
  });

  it("refuses a signature without the `v1,` prefix", async () => {
    const secret = fakeWebhookSecret();
    const signed = await signedWebhookHeaders(secret, "msg_1", NOW, BODY);
    const headers = new Headers({ ...signed, "webhook-signature": signed["webhook-signature"].replace(/^v1,/, "") });
    expect(await verifyDodoWebhook(BODY, headers, secret, NOW)).toBe(false);
  });
});
