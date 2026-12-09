import { z } from "zod";
import { openAccountRoute, requireSession } from "@/lib/account/request";
import { errorResponse, json, readJson } from "@/lib/api/http";
import { settleDodoOrder } from "@/lib/pay/dodoOrders";
import { orderForUser } from "@/lib/pay/orders";
import { dodoProvider } from "@/lib/pay/providers";

const ConfirmBody = z.object({ orderId: z.string().regex(/^[A-Za-z0-9_-]{6,64}$/) });

/** English pages show their own words by code and status (B12); these replace PAY_FAILED's Korean "nothing was charged". */
const MISMATCH_MESSAGE = "This payment did not match the order, so no reading was added and the full amount is being refunded.";
const REFUND_MESSAGE = { refunding: "This payment is being refunded.", refunded: "This payment was refunded." } as const;

/**
 * POST {orderId} from the page Dodo returns the buyer to (plan 2026-12-07 task 3.7): settles the order the caller owns with
 * what Dodo says (settleDodoOrder; the query Dodo appends is never trusted: the payment is found through the order's checkout
 * session). Safe to repeat and to race the webhook.
 * - 200 {status: "paid", orderId, returnTo} once paid; PAY_PENDING while Dodo has no final answer (or another call is
 *   settling it, or Dodo could not be asked); PAY_FAILED {status} when the payment failed, or {status, message} when it is
 *   being (or was) refunded: an amount mismatch (a deleted account cannot sign in to confirm).
 * - Not gated by the sales switch: a payment that already started must always be confirmable.
 */
export async function POST(request: Request): Promise<Response> {
  const ctx = await openAccountRoute(request, { limiter: "PAY_LIMITER", write: true });
  if (ctx instanceof Response) return ctx;
  const session = requireSession(ctx);
  if (session instanceof Response) return session;
  const body = ConfirmBody.safeParse(await readJson(request, 2_000));
  if (!body.success) return errorResponse("BAD_REQUEST");
  const order = await orderForUser(ctx.db, body.data.orderId, session.user.id);
  if (!order || order.provider !== "dodo") return errorResponse("BAD_REQUEST");
  const provider = dodoProvider();
  if (!provider) return errorResponse("PAY_UNAVAILABLE");
  let settled: Awaited<ReturnType<typeof settleDodoOrder>>;
  try {
    settled = await settleDodoOrder(ctx.db, provider, order, null, ctx.now);
  } catch (error) {
    console.error(JSON.stringify({ evt: "pay.dodo_confirm_failed", orderId: order.id, error: error instanceof Error ? error.name : typeof error }));
    return errorResponse("PAY_PENDING");
  }
  const { status } = settled.order;
  if (status === "paid") return json({ status: "paid", orderId: order.id, returnTo: settled.order.return_to });
  if (status === "failed") return errorResponse("PAY_FAILED", { status });
  // Money was taken here (an amount mismatch is refunded in full): never PAY_FAILED's "nothing was charged".
  if (status === "refunding" || status === "refunded") {
    const message = settled.order.fail_code === "AMOUNT_MISMATCH" ? MISMATCH_MESSAGE : REFUND_MESSAGE[status];
    return errorResponse("PAY_FAILED", { status, message });
  }
  return errorResponse("PAY_PENDING");
}
