import { z } from "zod";
import { sameOrigin } from "@/lib/account/request";
import { clientKey, errorResponse, json, readJson } from "@/lib/api/http";
import { accountDb } from "@/lib/db";
import { unsubscribe } from "@/lib/notify/store";
import { rateLimit } from "@/lib/security/rateLimit";

const UnsubscribeBody = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/) });

/** Its own count on the strictest binding (5 a minute per network), against guessing tokens. */
const unsubscribeKey = (request: Request) => `notify-unsubscribe:${clientKey(request)}`;

/**
 * POST {token} (our own pages only) → {ok: true}: the unsubscribe link of 출시 알림 (design 4.6, plan 2026-12-07 task 1.3).
 * Every row of the token's email gets unsubscribed_at, once. The answer is the same whether or not the token exists, and
 * it works with NEXT_PUBLIC_EN_NOTIFY off too: an address once given can always be taken off. No login.
 */
export async function POST(request: Request): Promise<Response> {
  if (!(await rateLimit("OWNER_LOGIN_LIMITER", unsubscribeKey(request)))) return errorResponse("RATE_LIMIT");
  if (!sameOrigin(request)) return errorResponse("FORBIDDEN");
  const body = UnsubscribeBody.safeParse(await readJson(request, 1_000));
  if (!body.success) return errorResponse("BAD_REQUEST");
  const db = accountDb();
  if (!db) return errorResponse("PAY_UNAVAILABLE");
  const rows = await unsubscribe(db, body.data.token, Date.now());
  console.info(JSON.stringify({ evt: "notify.unsubscribe", rows }));
  return json({ ok: true });
}
