import { openAccountRoute, requireSession } from "@/lib/account/request";
import {
  DeepTarotReadingIntlSchema,
  MatchReadingIntlSchema,
  NewYearReadingIntlSchema,
  SajuReadingIntlSchema,
  TarotReadingIntlSchema,
} from "@/lib/ai/schemasIntl";
import { errorResponse, json } from "@/lib/api/http";
import { readingForUser } from "@/lib/readings/store";

/**
 * GET ?id=<reading id> → { id, createdAt, chapter }: one reading saved in my account in English (plan 2026-12-07 task 8.3),
 * for the English chapter page (app/(intl)/en/chapter/[id]), which may not import the account or payment modules
 * (lib/i18n/enLinks.test.tsx) and asks here. A Korean reading, someone else's or an unknown id answers 404 `{ found: false }`
 * alike (task 6.9, design 5.11: an English screen never opens a Korean reading). No session: 401 LOGIN_REQUIRED.
 * A kept reading of a kind the page shows that lacks its English shape is still handed over (the page says it can't be shown)
 * and logged here by kind only: no id, no content (a paid reading the buyer cannot read is the operator's to look into).
 */

/** The English shape of each kind the chapter page shows (app/(intl)/en/chapter/[id]/chapterView.tsx). */
const SHAPES: Record<string, { safeParse: (v: unknown) => { success: boolean } }> = {
  saju: SajuReadingIntlSchema,
  tarot: TarotReadingIntlSchema,
  "newyear-2027": NewYearReadingIntlSchema,
  match: MatchReadingIntlSchema,
  "tarot-deep": DeepTarotReadingIntlSchema,
};
export async function GET(request: Request): Promise<Response> {
  const ctx = await openAccountRoute(request, { limiter: "AUTH_LIMITER" });
  if (ctx instanceof Response) return ctx;
  const session = requireSession(ctx);
  if (session instanceof Response) return session;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9]{20}$/.test(id)) return errorResponse("BAD_REQUEST");
  const saved = await readingForUser(ctx.db, ctx.accountSecret, session.user.id, id, "en");
  if (!saved) return json({ found: false }, { status: 404 });
  const chapter = saved.chapter as { kind?: unknown; reading?: unknown };
  const shape = typeof chapter.kind === "string" && Object.hasOwn(SHAPES, chapter.kind) ? SHAPES[chapter.kind] : undefined;
  if (shape && !shape.safeParse(chapter.reading).success) console.error(JSON.stringify({ evt: "readings.en.unreadable", kind: chapter.kind }));
  return json(saved);
}
