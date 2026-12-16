import { z } from "zod";
import { openAccountRoute, requireSession, type AccountContext } from "@/lib/account/request";
import { safeReturnTo } from "@/lib/account/returnTo";
import { isReviewAccount, isReviewer } from "@/lib/account/review";
import type { Session } from "@/lib/account/session";
import { errorResponse, json, readJson } from "@/lib/api/http";
import type { D1Binding } from "@/lib/db/d1";
import { isEnglishReturn, onEnHost } from "@/lib/i18n/enHost";
import { routedLocales } from "@/lib/i18n/locales";
import { isStarlogApp } from "@/lib/inApp";
import { SET_PRODUCT_ID, productById, sellable, type Product } from "@/lib/pay/catalog";
import { entitlements, localeQuery, type LocaleScope } from "@/lib/pay/ledger";
import { intlProvider, intlSalesOpen, paymentsMode, salesOpen } from "@/lib/pay/mode";
import { RECONCILE_AFTER_MS, createOrder, orderById, orderHistory, reconcileConfirming, type OrderRow } from "@/lib/pay/orders";
import { playAccountTag, playClient, playProductId } from "@/lib/pay/play";
import { paidWithPlay } from "@/lib/pay/playOrders";
import { priceFor } from "@/lib/pay/price";
import { DISPUTE_BLOCKS_NEW_ORDERS, disputeBlocksOrders } from "@/lib/pay/disputes";
import { settleDodoOrder } from "@/lib/pay/dodoOrders";
import { dodoProvider, logIntlConfigProblems } from "@/lib/pay/providers";
import { DodoError } from "@/lib/pay/providers/dodoClient";
import { reconcileRefunding } from "@/lib/pay/refunds";
import { tossClient } from "@/lib/pay/toss";
import { premiumOpen, setOpen } from "@/lib/premium/flags";
import { isPremiumId } from "@/lib/premium/products";

/** `ack: true` = the buyer ticked the 청약철회 notice on the checkout page (its time is kept on the order). */
const OrderBody = z.object({ productId: z.string().max(40), returnTo: z.string().max(200).optional(), ack: z.literal(true), locale: z.string().max(10).optional() });

/** Unopened paid readings a review account may hold before it must open or refund one (security M2). */
const REVIEW_MAX_UNOPENED = 3;

/**
 * POST {productId, returnTo?, ack: true} → a new order at the catalog price, plus Toss's success and fail URLs.
 * G3: a premium order also says how many purchases of that product the buyer holds unopened or is opening
 * (`held`), so the checkout asks before a second one; it never refuses one (two 프리미엄 궁합 for two people). A set
 * counts those of either of its readings (2027 신년운세, 프리미엄 궁합).
 * From the Android app (isStarlogApp) the order is paid with Google Play: it needs this deploy's Play client instead of
 * Toss, and also answers `play: {productId, accountTag}` for the app to buy it with (obfuscatedAccountId = accountTag,
 * obfuscatedProfileId = orderId; lib/pay/playOrders.ts checks both).
 */
export async function POST(request: Request): Promise<Response> {
  const ctx = await openAccountRoute(request, { limiter: "PAY_LIMITER", write: true });
  if (ctx instanceof Response) return ctx;
  const session = requireSession(ctx);
  if (session instanceof Response) return session;
  const body = OrderBody.safeParse(await readJson(request, 2_000));
  // An order from another language's pages (plan 2026-12-07 task 2.7); a body without one (or unreadable) is Korean, as before.
  const locale = body.success ? body.data.locale : undefined;
  if (body.success && locale !== undefined && locale !== "ko") {
    if (!(routedLocales() as string[]).includes(locale)) return errorResponse("BAD_REQUEST");
    return intlOrder(ctx, session, body.data, locale, isStarlogApp(request.headers.get("user-agent") ?? ""), new URL(request.url).origin);
  }
  // The review account buys like the owner pass (lib/account/review.ts), premium excepted.
  if (!salesOpen(paymentsMode(), ctx.owner || (await isReviewer(session.user, ctx.accountSecret)))) return errorResponse("NOT_AVAILABLE");
  if (await reviewCapReached(ctx.db, session.user)) return errorResponse("NOT_AVAILABLE");
  const app = isStarlogApp(request.headers.get("user-agent") ?? "");
  if (app ? !playClient() : !tossClient()) return errorResponse("PAY_UNAVAILABLE");
  if (!body.success) return errorResponse("BAD_REQUEST");
  const product = productById(body.data.productId);
  if (!product || !sellable(product, ctx.now)) return errorResponse("NOT_AVAILABLE");
  const closed = productClosed(product, ctx.owner, ctx.now);
  if (closed) return closed;
  const order = await createOrder(ctx.db, { userId: session.user.id, product, returnTo: safeReturnTo(body.data.returnTo), now: ctx.now });
  const origin = new URL(request.url).origin;
  console.info(JSON.stringify({ evt: "pay.order_created", orderId: order.id, productId: product.id }));
  const readings = product.includes ?? (isPremiumId(product.id) ? [product.id] : null);
  const held = readings ? await heldPurchases(ctx.db, session.user.id, readings, ctx.now) : null;
  return json({
    orderId: order.id, orderName: order.order_name, amount: order.amount_krw, successUrl: `${origin}/pay/success`, failUrl: `${origin}/pay/fail`,
    ...(held === null ? {} : { held }),
    ...(app ? { play: { productId: playProductId(product.id), accountTag: await playAccountTag(session.user.id) } } : {}),
  });
}

/** Security M2: a review account holding REVIEW_MAX_UNOPENED unopened paid readings buys no more until it opens or refunds one. */
async function reviewCapReached(db: D1Binding, user: Session["user"]): Promise<boolean> {
  if (!isReviewAccount(user)) return false;
  const held = await db
    .prepare("SELECT COUNT(*) AS n FROM credit_lots WHERE user_id = ? AND currency = 'paid' AND status = 'active' AND units_left > 0")
    .bind(user.id)
    .first<{ n: number }>();
  return (held?.n ?? 0) >= REVIEW_MAX_UNOPENED;
}

/** P5: premium orders also need STARLOG_PREMIUM (lib/premium/flags.ts); the set its own window (from 2026-12-01 KST) and both of its readings open. */
function productClosed(product: Product, owner: boolean, now: number): Response | null {
  if (isPremiumId(product.id) && !premiumOpen(product.id, owner, now)) return errorResponse("NOT_AVAILABLE");
  if (product.id === SET_PRODUCT_ID && !setOpen(owner, now)) return errorResponse("NOT_AVAILABLE");
  return null;
}

/**
 * An English order (plan 2026-12-07 task 2.7, design 5.3): open only while intlSalesOpen says so for this caller (the owner
 * pass or the review account count as the owner, as in the Korean check above); priced for `intl` by the provider that takes
 * it (STARLOG_INTL_PROVIDER: dollars through Dodo, won through Toss), PAY_UNAVAILABLE without one; it comes back under its
 * own language's pages only. The Android app's Google Play is Korean only.
 * Toss (task 10.1, design B6): the Korean price in won through the Korean Toss path, the order still `locale` en; the answer
 * adds the English successUrl and failUrl the widget returns to.
 * Dodo (task 3.5): right after the insert, a checkout session for the order; its id is kept in orders.provider_ref and its
 * URL answered as `redirectUrl`. A session that cannot be made closes the order `failed` (CHECKOUT_FAILED): PAY_FAILED.
 */
async function intlOrder(ctx: AccountContext, session: Session, body: z.infer<typeof OrderBody>, locale: string, app: boolean, origin: string): Promise<Response> {
  if (!intlSalesOpen(process.env, ctx.owner || (await isReviewer(session.user, ctx.accountSecret)))) return errorResponse("NOT_AVAILABLE");
  if (await reviewCapReached(ctx.db, session.user)) return errorResponse("NOT_AVAILABLE");
  if (app) return errorResponse("PAY_UNAVAILABLE");
  const product = productById(body.productId);
  if (!product || !sellable(product, ctx.now)) return errorResponse("NOT_AVAILABLE");
  const closed = productClosed(product, ctx.owner, ctx.now);
  if (closed) return closed;
  const price = priceFor(product.id, "intl", intlProvider());
  const dodo = price?.provider === "dodo" ? dodoProvider() : null;
  if (!price || (price.provider === "toss" && !tossClient()) || (price.provider === "dodo" && !dodo)) {
    // Without STARLOG_INTL_PROVIDER dodoProvider is never reached: its config log is written here (docs/ops/dodo-api-notes.md).
    logIntlConfigProblems();
    return errorResponse("PAY_UNAVAILABLE");
  }
  if (DISPUTE_BLOCKS_NEW_ORDERS && (await disputeBlocksOrders(ctx.db, session.user.id))) return errorResponse("NOT_AVAILABLE");
  const prefix = `/${locale}`;
  // On the English host (lib/i18n/enHost.ts) the English pages have bare paths; every other host keeps the locale's prefix.
  const bare = locale === "en" && onEnHost(new URL(origin).host);
  const returnTo = body.returnTo === undefined ? (bare ? "/" : prefix) : safeReturnTo(body.returnTo);
  const ownPage = locale === "en" ? isEnglishReturn(returnTo, bare) : returnTo === prefix || returnTo.startsWith(`${prefix}/`) || returnTo.startsWith(`${prefix}?`);
  if (!ownPage) return errorResponse("BAD_REQUEST");
  const order = await createOrder(ctx.db, {
    userId: session.user.id, product, returnTo, now: ctx.now,
    sale: { amount: price.amount, currencyCode: price.currencyCode, provider: price.provider, market: "intl", locale },
  });
  console.info(JSON.stringify({ evt: "pay.order_created", orderId: order.id, productId: product.id, locale, provider: price.provider }));
  // Toss (task 10.1): the widget sends the buyer back to the English success and fail pages, which confirm through
  // /api/pay/confirm (the order's own won amount checked there) like the Korean ones.
  let redirect: { redirectUrl: string } | { successUrl: string; failUrl: string } | Record<string, never> =
    price.provider === "toss" ? { successUrl: `${origin}${bare ? "" : prefix}/pay/success`, failUrl: `${origin}${bare ? "" : prefix}/pay/fail` } : {};
  if (dodo) {
    try {
      const checkout = await dodo.checkout(order, origin);
      await ctx.db.prepare("UPDATE orders SET provider_ref = ?, updated_at = ? WHERE id = ? AND status = 'created'").bind(checkout.sessionId, ctx.now, order.id).run();
      redirect = { redirectUrl: checkout.url };
    } catch (error) {
      await ctx.db
        .prepare("UPDATE orders SET status = 'failed', fail_code = 'CHECKOUT_FAILED', updated_at = ? WHERE id = ? AND status = 'created'")
        .bind(ctx.now, order.id)
        .run();
      const dodoError = error instanceof DodoError ? { status: error.status, code: error.code } : {};
      console.error(JSON.stringify({ evt: "pay.checkout_failed", orderId: order.id, error: error instanceof Error ? error.name : typeof error, ...dodoError }));
      return errorResponse("PAY_FAILED");
    }
  }
  const readings = product.includes ?? (isPremiumId(product.id) ? [product.id] : null);
  const held = readings ? await heldPurchases(ctx.db, session.user.id, readings, ctx.now, locale as LocaleScope) : null;
  return json({ orderId: order.id, orderName: order.order_name, amount: order.amount_krw, currencyCode: order.currency_code, ...redirect, ...(held === null ? {} : { held }) });
}

/** G3: a hint for the checkout, never a gate: null (no `held`) when it cannot be read. */
async function heldPurchases(db: D1Binding, userId: string, readings: readonly string[], now: number, locale: LocaleScope = "ko"): Promise<number | null> {
  try {
    const { unused, opening } = await entitlements(db, userId, now, locale);
    return [...unused, ...opening].filter((item) => readings.includes(item.productId)).length;
  } catch (error) {
    console.error(JSON.stringify({ evt: "pay.held_failed", error: error instanceof Error ? error.constructor.name : typeof error }));
    return null;
  }
}

/**
 * GET ?id= → one order's status, settling a lost confirm with Toss. No session needed: the success
 * page may run in another browser (spec 5.3); the 24-character order id is the proof.
 * GET → 결제 내역 (session); `?locale=en` lists the English orders only, `ko` (the default) the Korean ones (plan 2026-12-07
 * task 2.13).
 */
export async function GET(request: Request): Promise<Response> {
  const ctx = await openAccountRoute(request, { limiter: "PAY_LIMITER" });
  if (ctx instanceof Response) return ctx;
  const toss = tossClient();
  const id = new URL(request.url).searchParams.get("id");
  if (id !== null) {
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return errorResponse("BAD_REQUEST");
    let order = await orderById(ctx.db, id);
    if (!order) return errorResponse("BAD_REQUEST");
    // A Play order settles with Google (the cron), never with Toss; nor does another provider's (R11, plan 2026-12-07 task 2.11).
    if (toss && order.provider === "toss" && !(await paidWithPlay(ctx.db, order.id))) {
      order = await reconcileConfirming(ctx.db, toss, order, ctx.now);
      order = await reconcileRefunding(ctx.db, toss, order, ctx.now);
    }
    // A Dodo order not settled yet, through Dodo (plan 2026-12-07 task 4.6), at most once per RECONCILE_AFTER_MS (a settle
    // moves updated_at). Dodo not answering leaves it as it is: the confirm route, the webhook and the cron settle it too.
    if (order.provider === "dodo" && (order.status === "created" || order.status === "confirming") && order.updated_at < ctx.now - RECONCILE_AFTER_MS) {
      const dodo = dodoProvider();
      if (dodo) {
        try {
          order = (await settleDodoOrder(ctx.db, dodo, order, null, ctx.now)).order;
        } catch (error) {
          console.warn(JSON.stringify({ evt: "pay.dodo_order_get_failed", orderId: order.id, error: error instanceof Error ? error.name : typeof error }));
          order = (await orderById(ctx.db, order.id)) ?? order;
        }
      }
    }
    // An English order also says what it was sold for (the English success pages' purchase event, plan 2026-12-07 task 9.2):
    // `amount` in the smallest unit of `currencyCode`. A Korean order's answer is as it was.
    // Shown without a session on purpose (review N5, low risk): the amount follows from the product id, and the order id is the capability.
    const sold = order.locale === "en" ? { amount: order.amount_krw, currencyCode: order.currency_code } : {};
    return json({ orderId: order.id, productId: order.product_id, status: order.status, returnTo: order.return_to, signedIn: ctx.session?.user.id === order.user_id, ...sold });
  }
  const session = requireSession(ctx);
  if (session instanceof Response) return session;
  const locale = localeQuery(new URL(request.url).searchParams.get("locale"));
  if (!locale) return errorResponse("BAD_REQUEST");
  if (toss) {
    const { results } = await ctx.db
      .prepare(
        `SELECT * FROM orders WHERE user_id = ? AND status IN ('confirming', 'refunding') AND provider = 'toss' AND updated_at < ?
           AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = orders.id AND p.mode = 'play')`,
      )
      .bind(session.user.id, ctx.now - RECONCILE_AFTER_MS)
      .all<OrderRow>();
    for (const stale of results) {
      await reconcileConfirming(ctx.db, toss, stale, ctx.now);
      await reconcileRefunding(ctx.db, toss, stale, ctx.now);
    }
  }
  return json({ orders: await orderHistory(ctx.db, session.user.id, undefined, locale) });
}
