import { openAccountRoute } from "@/lib/account/request";
import { isReviewer } from "@/lib/account/review";
import { json } from "@/lib/api/http";
import { productById } from "@/lib/pay/catalog";
import { intlProvider, intlSalesOpen, payProvider, tossClientKey } from "@/lib/pay/mode";
import { priceFor } from "@/lib/pay/price";

/**
 * GET → { open }: whether this caller may buy an English reading now (plan 2026-12-07 task 7.1, design 10), by intlSalesOpen
 * with the caller's owner pass or review account, as the order route judges it (app/api/pay/orders/route.ts intlOrder). The
 * English checkout asks here because no English page may import lib/pay (lib/i18n/enLinks.test.tsx); it only decides whether
 * the pay button shows. The real gate stays the orders API (NOT_AVAILABLE). Closed for the owner too: answered without D1.
 * Toss as the English provider (task 10.1, design B6), `?product=<id>`: also `price` ({amount, currencyCode: "KRW"}, the
 * Korean price the order will be charged, priceFor), and while open for a signed-in caller `toss` ({clientKey, customerKey}:
 * what the widget needs; clientKey null under STARLOG_PAY=mock, which has no widget). Under Dodo, or without a product, the
 * answer is the same as before.
 */
export async function GET(request: Request): Promise<Response> {
  const productId = new URL(request.url).searchParams.get("product");
  const product = productId && intlProvider() === "toss" ? productById(productId) : undefined;
  const price = product ? priceFor(product.id, "intl", "toss") : null;
  const priced = price ? { price: { amount: price.amount, currencyCode: price.currencyCode } } : {};
  if (!intlSalesOpen(process.env, true)) return json({ open: false, ...priced });
  const ctx = await openAccountRoute(request, { limiter: "PAY_LIMITER" });
  if (ctx instanceof Response) return ctx;
  const owner = ctx.owner || (await isReviewer(ctx.session?.user ?? null, ctx.accountSecret));
  const open = intlSalesOpen(process.env, owner);
  const user = ctx.session?.user;
  const widget = price && open && user ? { toss: { clientKey: payProvider() === "mock" ? null : tossClientKey(), customerKey: user.customer_key } } : {};
  return json({ open, ...priced, ...widget });
}
