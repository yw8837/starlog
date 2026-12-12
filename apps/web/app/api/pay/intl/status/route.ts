import { openAccountRoute } from "@/lib/account/request";
import { isReviewer } from "@/lib/account/review";
import { json } from "@/lib/api/http";
import { intlSalesOpen } from "@/lib/pay/mode";

/**
 * GET → { open }: whether this caller may buy an English reading now (plan 2026-12-07 task 7.1, design 10), by intlSalesOpen
 * with the caller's owner pass or review account, as the order route judges it (app/api/pay/orders/route.ts intlOrder). The
 * English checkout asks here because no English page may import lib/pay (lib/i18n/enLinks.test.tsx); it only decides whether
 * the pay button shows. The real gate stays the orders API (NOT_AVAILABLE). Closed for the owner too: answered without D1.
 */
export async function GET(request: Request): Promise<Response> {
  if (!intlSalesOpen(process.env, true)) return json({ open: false });
  const ctx = await openAccountRoute(request, { limiter: "PAY_LIMITER" });
  if (ctx instanceof Response) return ctx;
  const owner = ctx.owner || (await isReviewer(ctx.session?.user ?? null, ctx.accountSecret));
  return json({ open: intlSalesOpen(process.env, owner) });
}
