import { z } from "zod";
import { clientKey, errorResponse, json } from "@/lib/api/http";
import { accountDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { handleDodoEvent } from "@/lib/pay/dodoEvents";
import { dodoProvider } from "@/lib/pay/providers";
import { verifyDodoWebhook } from "@/lib/pay/providers/dodoSignature";
import { rateLimit } from "@/lib/security/rateLimit";

/** The fields read from a delivery (docs/ops/dodo-api-notes.md F13); the rest of Dodo's object is ignored, never stored. */
const Event = z.object({
  type: z.string().max(64),
  data: z
    .object({
      payment_id: z.string().max(200).nullish(),
      refund_id: z.string().max(200).nullish(),
      dispute_id: z.string().max(200).nullish(),
      checkout_session_id: z.string().max(200).nullish(),
      metadata: z.object({ order_id: z.string().max(64).optional() }).passthrough().nullish(),
    })
    .passthrough(),
}).passthrough();

const MAX_BODY = 256_000;
/** Dodo waits 30 s for an answer (F14); a delivery makes at most two Dodo calls (the payment to find the order and to settle it or read its refunds, or the session and the payment). */
const DODO_CALL_TIMEOUT_MS = 8_000;

const handled = (db: D1Binding, eventId: string) =>
  db.prepare("UPDATE provider_events SET handled_at = ? WHERE provider = 'dodo' AND event_id = ? AND handled_at IS NULL").bind(Date.now(), eventId).run();

/**
 * POST from Dodo (plan 2026-12-07 task 3.7, design 5.4 point 5; R4: an event is a hint, Dodo is asked again). Dodo delivers
 * again only after a non-2xx answer (docs/ops/dodo-api-notes.md F14), so an event not processed is never answered 2xx
 * unless delivering it again cannot help:
 * - a body over MAX_BODY → 413 (by content-length first); the raw body is verified (Standard Webhooks,
 *   DODO_PAYMENTS_WEBHOOK_KEY): 401 without a valid signature, nothing written;
 * - a signed body that cannot be read → recorded as `unreadable`, unhandled, 200 (the same body again would not help);
 * - the event is recorded by (dodo, webhook-id) in provider_events (type, payment id, refund or dispute id), once;
 *   one already handled (handled_at set) is answered 200 with no work; one whose handling threw is handled again;
 * - what the event does: lib/pay/dodoEvents.ts (payment.* → settleDodoOrder; refund.* → the payment's refunds as Dodo holds
 *   them, task 4.3; dispute.* → the dispute as Dodo holds it, task 4.4; other events: nothing). Not settled yet → 409,
 *   unhandled: another call holds the claim (busy), payment.succeeded while Dodo still says pending, refund.succeeded while
 *   Dodo still holds that refund in flight. A throw (Dodo not answering included) → 500, unhandled;
 * - an order found neither from the event nor from Dodo's payment (or no such dispute) → alert, unhandled, 200: delivering
 *   again cannot help; the cron (4.6) tries it once more, then alerts and moves on.
 */
export async function POST(request: Request): Promise<Response> {
  if (!(await rateLimit("WEBHOOK_LIMITER", clientKey(request)))) return errorResponse("RATE_LIMIT");
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  const db = accountDb();
  if (!secret || !db) return errorResponse("PAY_UNAVAILABLE");
  const tooLarge = () => json({ ok: false }, { status: 413 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return tooLarge();
  const raw = await request.text();
  if (raw.length > MAX_BODY) return tooLarge();
  const now = Date.now();
  if (!(await verifyDodoWebhook(raw, request.headers, secret, now))) return json({ ok: false }, { status: 401 });
  const eventId = request.headers.get("webhook-id") ?? "";
  const record = (type: string, paymentRef: string | null, objectId: string | null) =>
    db
      .prepare("INSERT INTO provider_events (provider, event_id, type, payment_ref, object_id, received_at) VALUES ('dodo', ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(eventId, type, paymentRef, objectId, now)
      .run();

  let event: z.infer<typeof Event>;
  try {
    const parsed = Event.safeParse(JSON.parse(raw));
    if (!parsed.success) throw new Error("unexpected shape");
    event = parsed.data;
  } catch {
    await record("unreadable", null, null);
    console.error(JSON.stringify({ evt: "pay.dodo_webhook_unreadable", eventId }));
    return json({ ok: true });
  }
  const { type, data } = event;
  await record(type, data.payment_id ?? null, data.refund_id ?? data.dispute_id ?? null);
  const seen = await db.prepare("SELECT handled_at FROM provider_events WHERE provider = 'dodo' AND event_id = ?").bind(eventId).first<{ handled_at: number | null }>();
  if (seen?.handled_at != null) return json({ ok: true });
  const provider = dodoProvider(process.env, { timeoutMs: DODO_CALL_TIMEOUT_MS });
  if (!provider) return errorResponse("PAY_UNAVAILABLE");
  try {
    const outcome = await handleDodoEvent(
      db, provider,
      { type, paymentRef: data.payment_id ?? null, objectId: data.refund_id ?? data.dispute_id ?? null, orderId: data.metadata?.order_id, sessionId: data.checkout_session_id },
      now,
    );
    if (outcome === "no_order") {
      console.error(JSON.stringify({ evt: "pay.dodo_webhook_no_order", eventId, type }));
      return json({ ok: true });
    }
    if (outcome === "wait") return errorResponse("PAY_PENDING");
  } catch (error) {
    console.error(JSON.stringify({ evt: "pay.dodo_webhook_failed", eventId, type, error: error instanceof Error ? error.name : typeof error }));
    return json({ ok: false }, { status: 500 });
  }
  await handled(db, eventId);
  return json({ ok: true });
}
