import { z } from "zod";
import { crisisCheck, errorResponse, json, readJson } from "@/lib/api/http";
import { openForm } from "@/lib/api/openForm";
import { kstDate } from "@/lib/kst";
import { opinionsOpen } from "@/lib/legal";
import { OPINION_NOTE_MAX, OPINION_PLACES, OPINION_REASONS } from "@/lib/opinions/shared";
import { addOpinion, addOpinionNote } from "@/lib/opinions/store";
import { contactProblem } from "@/lib/reviews/text";
import { randomId } from "@/lib/security/sign";

const Body = z.union([
  z.object({ place: z.enum(OPINION_PLACES), reason: z.enum(OPINION_REASONS) }),
  z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/), note: z.string().trim().min(1).max(OPINION_NOTE_MAX) }),
]);

/**
 * 의견 칸 (our own pages only). POST {place, reason} → {ok, id}; then, if the reader adds a line, POST {id, note} → {ok}, once per id.
 * Stored: the preview it was on, the reason, the line and the KST day. The login that comes with the request is not read, and the
 * line is in no log. A line with a way to reach someone is turned away, saying why. One with crisis words is not kept: 422
 * REFUSED with `care`, or {ok, care} for the milder ones, and the box shows the helplines. The owner's own tries answer the same and
 * keep nothing.
 */
export async function POST(request: Request): Promise<Response> {
  const form = await openForm(request, { name: "opinion", limiter: "OWNER_LOGIN_LIMITER", open: opinionsOpen });
  if (form instanceof Response) return form;
  const body = Body.safeParse(await readJson(request, 2_000));
  if (!body.success) return errorResponse("BAD_REQUEST");
  if ("reason" in body.data) {
    return json({ ok: true, id: form.owner ? randomId() : await addOpinion(form.db, { ...body.data, day: kstDate(form.now) }) });
  }
  const { id, note } = body.data;
  const { refusal, care } = crisisCheck("/api/opinions", note);
  if (refusal) return refusal;
  if (care) return json({ ok: true, care: true });
  const contact = contactProblem(note);
  if (contact) return errorResponse("BAD_REQUEST", { message: contact, reason: "contact" });
  await addOpinionNote(form.db, id, note);
  return json({ ok: true });
}
