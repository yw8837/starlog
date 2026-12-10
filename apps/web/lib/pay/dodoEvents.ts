import "server-only";
import type { D1Binding } from "@/lib/db/d1";
import { applyDispute } from "./disputes";
import { settleDodoOrder } from "./dodoOrders";
import { refreshDodoRefunds } from "./dodoRefunds";
import { orderById, type OrderRow } from "./orders";
import type { DodoProvider } from "./providers/dodo";

/**
 * What a Dodo event does (the webhook, plan 2026-12-07 tasks 3.7, 4.3, 4.4; the cron's retry of an event left unhandled,
 * 4.6). R4: an event is a hint; Dodo is asked again for the payment, the refunds or the dispute it names.
 * - `handled`: done, or nothing left to do (an event of another type).
 * - `wait`: not settled yet (another call holds the claim; a payment or refund Dodo still holds in flight): delivered again.
 * - `no_order`: Dodo's own object names no order of ours (or no such dispute): delivering it again cannot help.
 * Dodo not answering throws.
 */
export type DodoEventOutcome = "handled" | "wait" | "no_order";

export interface DodoEventInput {
  type: string;
  paymentRef: string | null;
  /** the refund or dispute id */
  objectId: string | null;
  /** clues only a delivery carries (metadata.order_id, checkout_session_id); the cron has neither */
  orderId?: string | null;
  sessionId?: string | null;
}

/** A Dodo order by our id, else by its checkout session. */
async function dodoOrder(db: D1Binding, orderId: string | null | undefined, sessionId: string | null | undefined): Promise<OrderRow | null> {
  const byId = orderId ? await orderById(db, orderId) : null;
  if (byId?.provider === "dodo") return byId;
  if (!sessionId) return null;
  return db.prepare("SELECT * FROM orders WHERE provider = 'dodo' AND provider_ref = ?").bind(sessionId).first<OrderRow>();
}

/**
 * The order a payment or refund event is about: by the clues in the event, by the payment id it was paid with, else by
 * Dodo's own payment object (Dodo's payment.failed example carries neither our order id nor the session).
 */
async function orderOf(db: D1Binding, provider: DodoProvider, event: DodoEventInput): Promise<OrderRow | null> {
  const fromEvent = await dodoOrder(db, event.orderId, event.sessionId);
  if (fromEvent || !event.paymentRef) return fromEvent;
  const paidWith = await db.prepare("SELECT * FROM orders WHERE provider = 'dodo' AND payment_key = ?").bind(event.paymentRef).first<OrderRow>();
  if (paidWith) return paidWith;
  const ref = await provider.paymentOrderRef(event.paymentRef);
  return ref ? dodoOrder(db, ref.orderId, ref.sessionId) : null;
}

export async function handleDodoEvent(db: D1Binding, provider: DodoProvider, event: DodoEventInput, now: number): Promise<DodoEventOutcome> {
  const { type } = event;
  if (type === "payment.succeeded" || type === "payment.failed") {
    const order = await orderOf(db, provider, event);
    if (!order) return "no_order";
    const { outcome } = await settleDodoOrder(db, provider, order, event.paymentRef, now);
    return outcome === "busy" || (outcome === "pending" && type === "payment.succeeded") ? "wait" : "handled";
  }
  if (type.startsWith("refund.")) {
    const order = await orderOf(db, provider, event);
    if (!order) return "no_order";
    const outcome = await refreshDodoRefunds(db, provider, order, now);
    if (outcome.state === "held" && outcome.reason === "LOOKUP_FAILED") throw new Error("Dodo did not answer for the payment's refunds");
    // refund.succeeded while Dodo still holds that refund in flight: delivered again once it has landed.
    if (type === "refund.succeeded" && event.objectId) {
      const row = await db.prepare("SELECT status FROM provider_refunds WHERE refund_ref = ?").bind(event.objectId).first<{ status: string }>();
      if (row && (row.status === "sending" || row.status === "pending" || row.status === "review")) return "wait";
    }
    return "handled";
  }
  if (type.startsWith("dispute.")) {
    if (!event.objectId) return "no_order";
    return applyDispute(db, provider, event.objectId, now);
  }
  return "handled";
}
