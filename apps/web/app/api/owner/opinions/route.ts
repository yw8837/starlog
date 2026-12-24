import { z } from "zod";
import { openAccountRoute } from "@/lib/account/request";
import { errorResponse, json, readJson } from "@/lib/api/http";
import { ownerOpinions, removeOpinion } from "@/lib/opinions/store";

const Body = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });

/**
 * The operator's 의견과 덱 소식 on /owner (owner pass only, as the review desk). GET → OwnerOpinions: how often each reason was picked on
 * each preview, the lines, how many devices saw each form and how many addresses wait for 덱 소식 (never the addresses).
 * POST {id} → {ok}: deletes one opinion, for a line that names someone.
 */
export async function GET(request: Request): Promise<Response> {
  const ctx = await openAccountRoute(request, { limiter: "AUTH_LIMITER" });
  if (ctx instanceof Response) return ctx;
  return ctx.owner ? json(await ownerOpinions(ctx.db)) : errorResponse("FORBIDDEN");
}

export async function POST(request: Request): Promise<Response> {
  const ctx = await openAccountRoute(request, { limiter: "AUTH_LIMITER", write: true });
  if (ctx instanceof Response) return ctx;
  if (!ctx.owner) return errorResponse("FORBIDDEN");
  const body = Body.safeParse(await readJson(request, 200));
  if (!body.success) return errorResponse("BAD_REQUEST");
  return json({ ok: await removeOpinion(ctx.db, body.data.id) });
}
