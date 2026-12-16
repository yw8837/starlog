import { z } from "zod";
import { openAccountRoute, requireSession } from "@/lib/account/request";
import { errorResponse, json, readJson } from "@/lib/api/http";
import { enPublicPath } from "@/lib/i18n/enHost";
import { payProvider } from "@/lib/pay/mode";
import { mockDodo } from "@/lib/pay/providers/dodoMock";

const MockBody = z.object({ session: z.string().regex(/^cks_mock_\d{1,12}$/), action: z.enum(["pay", "cancel"]) });

/**
 * POST {session, action} → {redirectUrl}: the buttons of the local test payment page (/en/pay/mock, plan 2026-12-07 task
 * 7.3). Only under STARLOG_PAY=mock outside production (the deploy whose Dodo is the in-memory mock, lib/pay/providers
 * dodoProvider), a bare 404 anywhere else. The session must be of an order of the signed-in buyer (else FORBIDDEN). "pay" finishes the mock's
 * checkout as Dodo would (a succeeded payment; the confirm route and the webhook do the rest) and returns to
 * /en/pay/success; "cancel" returns to /en/pay/fail and moves nothing.
 */
export async function POST(request: Request): Promise<Response> {
  if (payProvider(process.env) !== "mock" || process.env.NODE_ENV === "production") return new Response(null, { status: 404 });
  const ctx = await openAccountRoute(request, { limiter: "PAY_LIMITER", write: true });
  if (ctx instanceof Response) return ctx;
  const session = requireSession(ctx);
  if (session instanceof Response) return session;
  const body = MockBody.safeParse(await readJson(request, 1_000));
  if (!body.success) return errorResponse("BAD_REQUEST");
  const order = await ctx.db
    .prepare("SELECT id FROM orders WHERE provider = 'dodo' AND provider_ref = ? AND user_id = ?")
    .bind(body.data.session, session.user.id)
    .first<{ id: string }>();
  if (!order) return errorResponse("FORBIDDEN");
  const query = `?order=${encodeURIComponent(order.id)}`;
  // The English pages' own addresses: bare on the English host (lib/i18n/enHost.ts), under /en otherwise.
  if (body.data.action === "cancel") return json({ redirectUrl: `${enPublicPath("/pay/fail")}${query}` });
  try {
    mockDodo.pay(body.data.session);
  } catch {
    // the mock forgot the session (the dev server restarted): nothing to pay
    return errorResponse("NOT_AVAILABLE");
  }
  return json({ redirectUrl: `${enPublicPath("/pay/success")}${query}` });
}
