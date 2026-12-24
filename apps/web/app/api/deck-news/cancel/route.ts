import { z } from "zod";
import { errorResponse, json, readJson } from "@/lib/api/http";
import { openForm } from "@/lib/api/openForm";
import { cancelDeckSignup } from "@/lib/deckNews/store";

const Body = z.object({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()) });

/**
 * POST {email} (our own pages only) → {ok: true}: takes the address off the 덱 소식 list and deletes it at once. No login (정보통신망법
 * 제50조 제5항), open whatever the date or the switch says, and the same answer whether or not the address was on the list.
 */
export async function POST(request: Request): Promise<Response> {
  const form = await openForm(request, { name: "deck-news-cancel", limiter: "OWNER_LOGIN_LIMITER", open: () => true });
  if (form instanceof Response) return form;
  const body = Body.safeParse(await readJson(request, 1_000));
  if (!body.success) return errorResponse("BAD_REQUEST");
  const removed = await cancelDeckSignup(form.db, body.data.email);
  console.info(JSON.stringify({ evt: "deck_news.cancel", removed }));
  return json({ ok: true });
}
