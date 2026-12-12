import { apiLine } from "@/lib/i18n/apiLine.en";
import type api from "@/lib/i18n/messages/en/api.json";
import { commitQuota, postGeneration } from "@/lib/reading/api";

/** What one English follow-up question came back with: the answer and the chapter's next token, or the reason worded in English. */
export type EnAskResult =
  | { ok: true; answer: string; chapterToken: string; remaining: number; care: boolean }
  | {
      ok: false;
      /** the error's line from messages/en/api.json by its code, never the server's own (Korean) message */
      line: string;
      code: string;
      /** no more questions on this chapter: used up, its token no longer reads, or not offered on it */
      closed: boolean;
      /** a refusal with care (crisis words): the helplines show */
      care: boolean;
      urgent: boolean;
    };

export interface EnAskBody {
  /** the chapter's signed token, as the reading (or the last answer) handed it */
  chapterToken: string;
  /** the reading exactly as it came with that token (the server checks it against the token) */
  reading: unknown;
  question: string;
  /** the reading's id in the account: the answer is kept with its English copy there (not for compatibility, whose server keeps none) */
  readingId?: string;
}

type Answer = { answer: string; chapterToken: string; remaining: number; care?: boolean };
const isAnswer = (v: unknown): v is Answer => {
  if (typeof v !== "object" || v === null) return false;
  const a = v as Record<string, unknown>;
  return typeof a.answer === "string" && a.answer.length > 0 && typeof a.chapterToken === "string" && a.chapterToken.length > 0 && typeof a.remaining === "number" && Number.isFinite(a.remaining);
};

/**
 * POST /api/followup for an English chapter (plan 2026-12-07 task 6.13, design 6.1): the chapter's token says it is English, so
 * the server answers with the English check and writer. Errors as the Korean chapter takes them (LocalChapter askFollowUp): a
 * chapter used up (BETA_LIMIT for the chapter), a token that no longer reads (BAD_TOKEN) or one not offered follow-ups
 * (NOT_AVAILABLE) closes the box; the rest can be asked again. `post` is for tests.
 */
export async function askFollowUpEn(body: EnAskBody, errors: typeof api, post = postGeneration<Answer>): Promise<EnAskResult> {
  const result = await post("/api/followup", body, { accept: isAnswer });
  if (result.ok) {
    if (result.commit) void commitQuota(result.commit);
    const { answer, chapterToken, remaining, care } = result.data;
    return { ok: true, answer, chapterToken, remaining: Math.max(0, remaining), care: care === true };
  }
  const { error } = result;
  const closed = (error.code === "BETA_LIMIT" && error.scope === "chapter") || error.code === "BAD_TOKEN" || error.code === "NOT_AVAILABLE";
  return { ok: false, line: apiLine(errors, error.code, error), code: error.code, closed, care: error.care === true, urgent: error.urgent === true };
}
