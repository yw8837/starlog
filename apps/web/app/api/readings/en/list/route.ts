import { openAccountRoute, requireSession } from "@/lib/account/request";
import { json } from "@/lib/api/http";
import { listReadings } from "@/lib/readings/store";

/**
 * GET → { readings: [{ id, kind, createdAt }] }: my readings saved in English, newest first (one page of lib/readings/store.ts
 * listReadings), for the "Your readings" list on /en/me (plan 2026-12-07 review B2), which links each to /en/chapter/<id>. Only
 * the id, the reading's kind (tarot, saju or a premium id, named on the page from products.json) and when it was saved: never
 * the birth details, the question or the text. Korean readings and anyone else's are never listed. No session: 401.
 */
export async function GET(request: Request): Promise<Response> {
  const ctx = await openAccountRoute(request, { limiter: "AUTH_LIMITER" });
  if (ctx instanceof Response) return ctx;
  const session = requireSession(ctx);
  if (session instanceof Response) return session;
  const { readings } = await listReadings(ctx.db, ctx.accountSecret, session.user.id, { locale: "en" });
  return json({ readings: readings.map(({ id, createdAt, chapter }) => ({ id, kind: chapter.kind, createdAt })) });
}
