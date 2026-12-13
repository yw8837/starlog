import { isGoogleAccount } from "@/lib/account/google";
import { openingClaimed } from "@/lib/account/openingClaim";
import { openAccount } from "@/lib/account/request";
import { isReviewer } from "@/lib/account/review";
import { clearSession, sessionCookieName } from "@/lib/account/session";
import { clientKey, errorResponse, json, parseCookies, serializeCookie } from "@/lib/api/http";
import { openingFreeOn } from "@/lib/config";
import { ORDER_HELD_SQL, entitlements, localeQuery } from "@/lib/pay/ledger";
import { loginOpen, paymentsMode, salesOpen } from "@/lib/pay/mode";
import { refundDeadline } from "@/lib/pay/refunds";
import { OWNER_COOKIE, isOwner } from "@/lib/security/owner";
import { rateLimit } from "@/lib/security/rateLimit";
import { signingSecret } from "@/lib/security/sign";

/**
 * GET → { payments, login, owner, user }:
 * - `payments`: whether sales are open for this device (or for the review account logged in on it);
 * - `login`: whether this device may log in (also while sales are paused, for existing accounts);
 * - `owner`: whether it holds the owner pass;
 * - `user`: the logged-in user's nickname, `gift` (the signup gift: `{ status: "unused", until }` with
 *   its last moment, `{ status: "used" }`, or null when there is none), unopened purchases (each with
 *   `refundUntil`, the last moment 환불받기 works, and `refundAmount`, what it refunds in 원: a set's whole price, or once
 *   its other reading was opened its own part; or `refundable: false` instead, with `noRefund` saying why unless it was given
 *   back after its client left (SEC-02, the meaning without it): `refunding` (its order is being refunded), `refunded` (what was
 *   cancelled already covers it) or `other`; `otherRefunded: true` on a set's reading whose other reading was refunded, not
 *   opened; `provider: "play"` on one paid with Google Play in the Starlog app, and `noRefund: "play-part"` on such a set's
 *   reading once the other is opened: refunded on request, never by 환불받기) and `opening`, the readings being opened right now
 *   (a paid one is never also in `unused`); `review: true` only on the review account, `google: true`
 *   only on a Google account; `openingUsed: true` once the account took 오픈 기념 무료 (owner 2026-10-27), while it runs;
 *   `paymentRecords: true` only on a Google account with any order: paid (refunded or opened too) or a checkout opened and
 *   left, each kept 5 years after a deletion.
 * `?locale=en` (plan 2026-12-07 task 2.13): the purchases, readings being opened and `paymentRecords` of English orders only, and
 * `otherLocaleRecords: true` when the account holds an order made in another language, `held: true` on an unopened purchase held
 * for the operator, `currencyCode` on each unopened purchase (what its `refundAmount` counts in, task 10.1), and
 * `otherLocaleGift: true` on a Google account holding the unused signup gift (task 7.6); `ko` (the default)
 * the Korean ones, as before.
 * Without a session cookie it never touches D1, so the site works with no database. Rate-limited per
 * network (ME_LIMITER, generous: every page with an account line asks it).
 */
export async function GET(request: Request): Promise<Response> {
  if (!(await rateLimit("ME_LIMITER", clientKey(request)))) return errorResponse("RATE_LIMIT");
  const locale = localeQuery(new URL(request.url).searchParams.get("locale"));
  if (!locale) return errorResponse("BAD_REQUEST");
  const now = Date.now();
  const cookies = parseCookies(request);
  const secret = signingSecret();
  const owner = secret ? await isOwner(cookies[OWNER_COOKIE], secret, now) : false;
  const mode = paymentsMode();
  const payments = salesOpen(mode, owner);
  const login = loginOpen(mode, owner);
  if (!cookies[sessionCookieName()]) return json({ payments, login, owner, user: null });
  const ctx = await openAccount(request, now);
  if (ctx instanceof Response) return json({ payments: false, login: false, owner, user: null });
  if (!ctx.session) return json({ payments, login, owner, user: null }, { cookies: [serializeCookie(clearSession())] });
  const held = await entitlements(ctx.db, ctx.session.user.id, now, locale);
  const { gift } = held;
  // The review account buys like the owner pass (lib/account/review.ts); `owner` stays the device's pass.
  const review = await isReviewer(ctx.session.user, ctx.accountSecret);
  const openingUsed = openingFreeOn(now) && (await openingClaimed(ctx.db, ctx.session.user.kakao_key));
  // Paid on Google Play in the Starlog app (payments.mode 'play', migration 0024): the screen words its refund for Google Play.
  const orderIds = [...new Set(held.unused.map((item) => item.orderId))];
  const onPlay = new Set(
    orderIds.length
      ? (
          await ctx.db
            .prepare(`SELECT order_id FROM payments WHERE mode = 'play' AND order_id IN (${orderIds.map(() => "?").join(", ")})`)
            .bind(...orderIds)
            .all<{ order_id: string }>()
        ).results.map((row) => row.order_id)
      : [],
  );
  // A set paid with Google Play whose other reading is no longer refundable (opened, or being opened): Google refunds a Play
  // order whole only, so 환불받기 would always be refused (lib/pay/playOrders.ts refundUnusedPlayOrder); the operator
  // refunds that part on request (`play-part`).
  const playPart = (item: (typeof held.unused)[number]) =>
    onPlay.has(item.orderId) && Boolean(item.set) && item.refundable > 0 && !held.unused.some((other) => other.orderId === item.orderId && other.productId !== item.productId && other.refundable > 0);
  // The English account page deletes a Google account only, and only one without any order (paid, or a checkout opened and
  // left: a deletion keeps every order 5 years, lib/account/deletion.ts, which only the Korean sheet says): asked for Google
  // accounts alone, so a Kakao account's /api/me reads nothing more. The covering index orders_user answers it. Should it fail,
  // the account counts as holding an order: the English delete button hides and the rest of the answer stands.
  const google = isGoogleAccount(ctx.session.user);
  let paymentRecords = false;
  if (google) {
    try {
      paymentRecords = Boolean(await ctx.db.prepare("SELECT 1 AS x FROM orders WHERE user_id = ? AND locale = ? LIMIT 1").bind(ctx.session.user.id, locale).first());
    } catch (error) {
      console.error(JSON.stringify({ evt: "me.orders_failed", error: error instanceof Error ? error.constructor.name : typeof error }));
      paymentRecords = true;
    }
  }
  // An English page says the account holds records in another language (they are listed on that language's pages only).
  let otherLocaleRecords = false;
  // English answers only (plan 2026-12-07 task 7.6), for the English deletion notice to say what a deletion does: `held` on an
  // unopened purchase whose order is held for the operator (ORDER_HELD_SQL: an open dispute, a dashboard refund under review),
  // which a deletion sets aside unrefunded (lib/account/deletion.ts refundDodoForDeletion); `otherLocaleGift` when a Google
  // account (the one the English page deletes) still holds the unused signup gift, a Korean-site lot a deletion forfeits.
  let heldOrders = new Set<string>();
  let otherLocaleGift = false;
  if (locale !== "ko") {
    try {
      otherLocaleRecords = Boolean(await ctx.db.prepare("SELECT 1 AS x FROM orders WHERE user_id = ? AND locale <> ? LIMIT 1").bind(ctx.session.user.id, locale).first());
    } catch (error) {
      console.error(JSON.stringify({ evt: "me.other_orders_failed", error: error instanceof Error ? error.constructor.name : typeof error }));
    }
    try {
      if (orderIds.length) {
        const { results } = await ctx.db
          .prepare(`SELECT o.id FROM orders o WHERE o.id IN (${orderIds.map(() => "?").join(", ")}) AND ${ORDER_HELD_SQL("o.id")}`)
          .bind(...orderIds)
          .all<{ id: string }>();
        heldOrders = new Set(results.map((row) => row.id));
      }
      if (google) {
        otherLocaleGift = Boolean(
          await ctx.db
            .prepare("SELECT 1 AS x FROM credit_lots WHERE user_id = ? AND currency = 'free' AND status = 'active' AND units_left > 0 AND (expires_at IS NULL OR expires_at > ?) LIMIT 1")
            .bind(ctx.session.user.id, now)
            .first(),
        );
      }
    } catch (error) {
      console.error(JSON.stringify({ evt: "me.deletion_notice_failed", error: error instanceof Error ? error.constructor.name : typeof error }));
    }
  }
  return json({
    payments: salesOpen(mode, owner || review),
    login: loginOpen(mode, owner || review),
    owner,
    user: {
      nickname: ctx.session.user.nickname ?? "별손님",
      gift:
        gift?.status === "unused"
          ? { status: "unused", until: gift.expiresAt === null ? null : new Date(gift.expiresAt).toISOString() }
          : gift,
      unused: held.unused.map((item) => {
        const { orderId, productId, paidAt, refundable, noRefund, set, otherRefunded, currencyCode } = item;
        return {
          ...(playPart(item)
            ? { orderId, productId, refundable: false, noRefund: "play-part" }
            : refundable > 0
              ? { orderId, productId, refundUntil: new Date(refundDeadline(paidAt)).toISOString(), refundAmount: refundable }
              : { orderId, productId, refundable: false, ...(noRefund && noRefund !== "left" ? { noRefund } : {}) }),
          ...(set ? { set } : {}),
          ...(otherRefunded ? { otherRefunded } : {}),
          ...(onPlay.has(orderId) ? { provider: "play" } : {}),
          ...(heldOrders.has(orderId) ? { held: true } : {}),
          // an English order's refund counts in its own currency (task 10.1: won through Toss, dollars through Dodo); never on a Korean one
          ...(currencyCode ? { currencyCode } : {}),
        };
      }),
      opening: held.opening,
      ...(review ? { review: true } : {}),
      ...(google ? { google: true } : {}),
      ...(openingUsed ? { openingUsed: true } : {}),
      ...(paymentRecords ? { paymentRecords: true } : {}),
      ...(otherLocaleRecords ? { otherLocaleRecords: true } : {}),
      ...(otherLocaleGift ? { otherLocaleGift: true } : {}),
    },
  });
}
