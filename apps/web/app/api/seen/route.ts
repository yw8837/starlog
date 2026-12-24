import { z } from "zod";
import { errorResponse, json, readJson } from "@/lib/api/http";
import { openForm } from "@/lib/api/openForm";
import { kstDate } from "@/lib/kst";
import { deckNewsOpen, opinionsOpen } from "@/lib/legal";
import { countSeen } from "@/lib/opinions/store";
import { DECK_FORM_SEEN, SEEN_NAMES } from "@/lib/seen";

const Body = z.object({ name: z.enum(SEEN_NAMES) });

/**
 * POST {name} (our own pages only) → {ok: true}: one more device had the form on screen today, so its answers can be read against how
 * many saw it. The browser sends it once (its own mark), nothing about it is kept, and the owner's device is not counted.
 */
export async function POST(request: Request): Promise<Response> {
  const form = await openForm(request, { name: "seen", limiter: "OWNER_LOGIN_LIMITER", open: (now) => opinionsOpen(now) || deckNewsOpen(now) });
  if (form instanceof Response) return form;
  const body = Body.safeParse(await readJson(request, 200));
  if (!body.success) return errorResponse("BAD_REQUEST");
  const { name } = body.data;
  const open = name === DECK_FORM_SEEN ? deckNewsOpen : opinionsOpen;
  if (!form.owner && open(form.now)) await countSeen(form.db, name, kstDate(form.now));
  return json({ ok: true });
}
