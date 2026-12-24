import { z } from "zod";
import { sameOrigin } from "@/lib/account/request";
import { errorResponse, json, parseCookies, readJson } from "@/lib/api/http";
import { openForm } from "@/lib/api/openForm";
import { checkBot } from "@/lib/api/turnstile";
import { addDeckSignup } from "@/lib/deckNews/store";
import { deckNewsOpen } from "@/lib/legal";
import { BOT_TOKEN_HEADER } from "@/lib/reading/api";
import { OWNER_COOKIE } from "@/lib/security/owner";

const Body = z.object({
  // Trimmed and lowered before the format check, so one address is one row whatever was typed.
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  // The three boxes of the form, each on its own: 만 14세 이상, 개인정보 수집·이용, 광고성 정보 수신.
  age: z.literal(true),
  privacy: z.literal(true),
  ads: z.literal(true),
});

/**
 * POST {email, age, privacy, ads: true} (our own pages only) → {ok: true}: 덱 소식 신청. 404 before DECK_NEWS_DATE, except on the owner's
 * device. Turnstile and its slot-free first round as POST /api/notify. An address already on the list gets the same answer, so it
 * never tells who is on it. The email appears in no log line and no response.
 */
export async function POST(request: Request): Promise<Response> {
  if (deckNewsOpen() && !request.headers.get(BOT_TOKEN_HEADER)?.trim() && !parseCookies(request)[OWNER_COOKIE] && sameOrigin(request)) {
    const ask = await checkBot(request, { owner: false });
    if (ask) return ask;
  }
  const form = await openForm(request, { name: "deck-news", limiter: "OWNER_LOGIN_LIMITER", open: deckNewsOpen });
  if (form instanceof Response) return form;
  const bot = await checkBot(request, form);
  if (bot) return bot;
  const body = Body.safeParse(await readJson(request, 2_000));
  if (!body.success) return errorResponse("BAD_REQUEST");
  await addDeckSignup(form.db, body.data.email, form.now);
  console.info(JSON.stringify({ evt: "deck_news.signup" }));
  return json({ ok: true });
}
