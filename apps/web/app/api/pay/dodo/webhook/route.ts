import { z } from "zod";
import { clientKey, errorResponse, json } from "@/lib/api/http";
import { accountDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { settleDodoOrder } from "@/lib/pay/dodoOrders";
import { orderById, type OrderRow } from "@/lib/pay/orders";
import { dodoProvider } from "@/lib/pay/providers";
import type { DodoProvider } from "@/lib/pay/providers/dodo";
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
/** Dodo waits 30 s for an answer (F14); a delivery makes at most two Dodo calls (the payment to find the order and to settle it, or the session and the payment). */
const DODO_CALL_TIMEOUT_MS = 8_000;

/** A Dodo order by our id, else by its checkout session. */
async function dodoOrder(db: D1Binding, orderId: string | null | undefined, sessionId: string | null | undefined): Promise<OrderRow | null> {
  const byId = orderId ? await orderById(db, orderId) : null;
  if (byId?.provider === "dodo") return byId;
  if (!sessionId) return null;
  return db.prepare("SELECT * FROM orders WHERE provider = 'dodo' AND provider_ref = ?").bind(sessionId).first<OrderRow>();
}

/**
 * The order a payment event is about: by the clues in the event, else by Dodo's own payment object (R4; Dodo's
 * payment.failed example carries neither our order id nor the session). Asking Dodo may throw (no answer).
 */
async function orderOf(db: D1Binding, provider: DodoProvider, data: z.infer<typeof Event>["data"]): Promise<OrderRow | null> {
  const fromEvent = await dodoOrder(db, data.metadata?.order_id, data.checkout_session_id);
  if (fromEvent || !data.payment_id) return fromEvent;
  const ref = await provider.paymentOrderRef(data.payment_id);
  return ref ? dodoOrder(db, ref.orderId, ref.sessionId) : null;
}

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
 * - payment.succeeded / payment.failed → settleDodoOrder. Not settled yet → 409, unhandled: another call holds the claim
 *   (busy), or payment.succeeded while Dodo still says pending. A throw (Dodo not answering included) → 500, unhandled;
 * - an order found neither from the event nor from Dodo's payment → alert, unhandled, 200: Dodo's own object names no
 *   order of ours, so delivering again cannot help; the row stays for the operator and the cron (4.6);
 * - refund.* and dispute.* are recorded and left unhandled (Stage 4); other events are recorded and handled.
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
  if (type.startsWith("refund.") || type.startsWith("dispute.")) return json({ ok: true });

  if (type === "payment.succeeded" || type === "payment.failed") {
    const provider = dodoProvider(process.env, { timeoutMs: DODO_CALL_TIMEOUT_MS });
    if (!provider) return errorResponse("PAY_UNAVAILABLE");
    try {
      const order = await orderOf(db, provider, data);
      if (!order) {
        console.error(JSON.stringify({ evt: "pay.dodo_webhook_no_order", eventId, type }));
        return json({ ok: true });
      }
      const { outcome } = await settleDodoOrder(db, provider, order, data.payment_id ?? null, now);
      if (outcome === "busy" || (outcome === "pending" && type === "payment.succeeded")) return errorResponse("PAY_PENDING");
    } catch (error) {
      console.error(JSON.stringify({ evt: "pay.dodo_webhook_failed", eventId, type, error: error instanceof Error ? error.name : typeof error }));
      return json({ ok: false }, { status: 500 });
    }
  }
  await handled(db, eventId);
  return json({ ok: true });
}
