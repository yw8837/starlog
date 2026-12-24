import "server-only";
import { sameOrigin } from "@/lib/account/request";
import { accountDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { OWNER_COOKIE, isOwner } from "@/lib/security/owner";
import { rateLimit, type LimiterName } from "@/lib/security/rateLimit";
import { signingSecret } from "@/lib/security/sign";
import { clientKey, errorResponse, parseCookies } from "./http";

/**
 * What a form that asks for no account needs (의견 칸, 덱 소식 신청): its own count on a per-network limiter, our own pages only, open
 * to everyone from its date and to the owner's device before it (404 otherwise), and the database. The session is never read:
 * nothing kept by these forms may be tied to an account.
 */
export async function openForm(
  request: Request,
  options: { name: string; limiter: LimiterName; open: (now: number) => boolean },
): Promise<{ db: D1Binding; owner: boolean; now: number } | Response> {
  if (!(await rateLimit(options.limiter, `${options.name}:${clientKey(request)}`))) return errorResponse("RATE_LIMIT");
  if (!sameOrigin(request)) return errorResponse("FORBIDDEN");
  const now = Date.now();
  const secret = signingSecret();
  const owner = secret ? await isOwner(parseCookies(request)[OWNER_COOKIE], secret, now) : false;
  if (!owner && !options.open(now)) return new Response("Not found", { status: 404 });
  const db = accountDb();
  return db ? { db, owner, now } : errorResponse("PAY_UNAVAILABLE");
}
