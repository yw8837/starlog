import "server-only";
import { openAccount } from "@/lib/account/request";
import { updateReadingChapter, type ReadingLocale } from "./store";

/**
 * Writes a follow-up answer into the account's copy of the reading, so another device sees it.
 * Best effort: a failure is logged and never fails the answer, which the device keeps anyway.
 * `locale`: the reading's language ("en" for an English chapter; Korean callers pass nothing).
 */
export async function saveFollowUpTurn(
  request: Request,
  now: number,
  readingId: string,
  turn: { question: string; answer: string },
  chapterToken: string,
  followUpsLeft: number,
  locale?: ReadingLocale,
): Promise<void> {
  try {
    const ctx = await openAccount(request, now);
    if (ctx instanceof Response || !ctx.session) return;
    await updateReadingChapter(ctx.db, ctx.accountSecret, ctx.session.user.id, readingId, (chapter) => ({ ...chapter, turns: [...chapter.turns, turn], chapterToken, followUpsLeft }), now, locale);
  } catch (error) {
    console.error(JSON.stringify({ evt: "readings.turn_not_saved", error: error instanceof Error ? error.constructor.name : typeof error }));
  }
}
