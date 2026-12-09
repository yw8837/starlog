import "server-only";

/**
 * Dodo webhook signatures (plan 2026-12-07 task 3.2, design B5: no dependency, WebCrypto only), per
 * docs.dodopayments.com/developer-resources/webhooks (Standard Webhooks):
 * - headers `webhook-id`, `webhook-timestamp` (seconds), `webhook-signature`;
 * - signed content `{id}.{timestamp}.{raw body}`, HMAC-SHA256 with the secret after `whsec_`, base64-decoded;
 * - the signature header holds space-separated `v1,<base64>` entries: any one matching is enough (a rotated secret);
 * - a timestamp more than 5 minutes from now is refused (the Standard Webhooks libraries' tolerance).
 * The body must be the raw text (request.text()), never re-serialised JSON.
 */

export const DODO_WEBHOOK_TOLERANCE_MS = 5 * 60_000;

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> | null => {
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
};

/** Equal bytes, compared without stopping at the first difference. */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  // A byte missing from `b` (never, after the length check) counts as a difference: 256 ^ any byte is non-zero.
  for (const [i, byte] of a.entries()) diff |= byte ^ (b[i] ?? 256);
  return diff === 0;
}

export async function verifyDodoWebhook(rawBody: string, headers: Headers, secret: string, now: number): Promise<boolean> {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(now - Number(timestamp) * 1000) > DODO_WEBHOOK_TOLERANCE_MS) return false;
  const keyBytes = fromBase64(secret.trim().replace(/^whsec_/, ""));
  if (!keyBytes || keyBytes.length === 0) return false;
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`)));
  let matched = false;
  for (const entry of signatures.split(" ")) {
    if (!entry.startsWith("v1,")) continue;
    const given = fromBase64(entry.slice(3));
    if (given && sameBytes(given, expected)) matched = true;
  }
  return matched;
}
