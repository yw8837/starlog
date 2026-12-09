/**
 * Tests only: a made-up Dodo webhook secret and the Standard Webhooks headers Dodo would send for a body
 * (docs.dodopayments.com/developer-resources/webhooks: `{id}.{timestamp}.{body}`, HMAC-SHA256 with the base64-decoded
 * secret after `whsec_`, header `v1,<base64>`). Never a real secret.
 */

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/** A fresh `whsec_` secret of 32 random bytes. */
export function fakeWebhookSecret(): string {
  return `whsec_${toBase64(crypto.getRandomValues(new Uint8Array(32)))}`;
}

/** The base64 signature of `id.timestamp.body` under `secret`. */
export async function webhookSignature(secret: string, id: string, timestamp: number, body: string): Promise<string> {
  const binary = atob(secret.replace(/^whsec_/, ""));
  const keyBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) keyBytes[i] = binary.charCodeAt(i);
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  return toBase64(new Uint8Array(mac));
}

export type WebhookHeaders = { "webhook-id": string; "webhook-timestamp": string; "webhook-signature": string };

/** The three headers of a delivery of `body` with event id `id`, sent at `nowMs`. */
export async function signedWebhookHeaders(secret: string, id: string, nowMs: number, body: string): Promise<WebhookHeaders> {
  const timestamp = Math.floor(nowMs / 1000);
  return {
    "webhook-id": id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": `v1,${await webhookSignature(secret, id, timestamp, body)}`,
  };
}
