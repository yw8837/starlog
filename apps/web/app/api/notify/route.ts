import { z } from "zod";
import { sameOrigin } from "@/lib/account/request";
import { clientKey, errorResponse, json, parseCookies, readJson } from "@/lib/api/http";
import { checkBot } from "@/lib/api/turnstile";
import { accountDb } from "@/lib/db";
import { enNotify } from "@/lib/enFlags";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { addSignup } from "@/lib/notify/store";
import { BOT_TOKEN_HEADER } from "@/lib/reading/api";
import { OWNER_COOKIE, isOwner } from "@/lib/security/owner";
import { rateLimit } from "@/lib/security/rateLimit";
import { signingSecret } from "@/lib/security/sign";

type ProductId = keyof typeof INTL_USD_CENTS;
const PRODUCT_IDS = Object.keys(INTL_USD_CENTS) as [ProductId, ...ProductId[]];

const NotifyBody = z.object({
  // Trimmed and lowered before the format check, so one address is one row whatever was typed.
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  productId: z.enum(PRODUCT_IDS),
  // The form is on English pages only (design 4.6).
  locale: z.literal("en"),
  // Where the form was: a path of ours, never a query or another site.
  sourcePath: z.string().max(200).regex(/^\/(?!\/)[^?#\s\\]*$/),
  consent: z.literal(true),
});

/** Its own count on the strictest binding (5 a minute per network), as 신고 does (app/api/readings/report/route.ts). */
const notifyKey = (request: Request) => `notify:${clientKey(request)}`;

/**
 * POST {email, productId, locale, sourcePath, consent: true} (our own pages only) → {ok: true}: 출시 알림 (design 4.6, plan
 * 2026-12-07 task 1.3). 404 while NEXT_PUBLIC_EN_NOTIFY is off. The per-network limiter, the same-origin check and Turnstile
 * (lib/api/turnstile.ts) come before the body. One launch_notify row per email and product: a second request for the same
 * pair gets the same 200 and writes nothing, so the answer never tells whether an address is already on the list. The email
 * appears in no log line and no response.
 */
export async function POST(request: Request): Promise<Response> {
  if (!enNotify()) return new Response("Not found", { status: 404 });
  // The challenge's first round spends no slot: a request of ours with no token and no owner cookie gets the 403 BOT_CHECK
  // here, which reads only the two keys (no Siteverify, no database, nothing written). Every other request, a token or a
  // cookie with it, spends its slot below before Siteverify or the owner check, so nothing unlimited reaches real work.
  if (!request.headers.get(BOT_TOKEN_HEADER)?.trim() && !parseCookies(request)[OWNER_COOKIE] && sameOrigin(request)) {
    const ask = await checkBot(request, { owner: false });
    if (ask) return ask;
  }
  if (!(await rateLimit("OWNER_LOGIN_LIMITER", notifyKey(request)))) return errorResponse("RATE_LIMIT");
  if (!sameOrigin(request)) return errorResponse("FORBIDDEN");
  const now = Date.now();
  const secret = signingSecret();
  const owner = secret ? await isOwner(parseCookies(request)[OWNER_COOKIE], secret, now) : false;
  // The owner pass alone: this route opens no generation gate (openGate would ask for the AI config).
  const bot = await checkBot(request, { owner });
  if (bot) return bot;
  const body = NotifyBody.safeParse(await readJson(request, 2_000));
  if (!body.success) return errorResponse("BAD_REQUEST");
  const db = accountDb();
  if (!db) return errorResponse("PAY_UNAVAILABLE");
  const { email, productId, locale, sourcePath } = body.data;
  const added = await addSignup(db, { email, productId, locale, sourcePath }, now);
  console.info(JSON.stringify({ evt: "notify.signup", productId, locale, added }));
  return json({ ok: true });
}
