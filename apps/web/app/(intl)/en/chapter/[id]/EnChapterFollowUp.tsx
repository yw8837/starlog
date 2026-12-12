"use client";

import { useState } from "react";
import { askFollowUpEn, type EnAskResult } from "@/components/followup-en/askFollowUpEn";
import { EnFollowUp, type EnFollowUpTurn } from "@/components/followup-en/EnFollowUp";
import { keepMatchChapter, readMatchChapter } from "@/components/followup-en/matchDevice";
import { DAY_MS, FOLLOW_UP_TTL_MS } from "@/components/followup-en/followupTtl";
import { formatMessage } from "@/lib/i18n/format";
import type api from "@/lib/i18n/messages/en/api.json";
import type followup from "@/lib/i18n/messages/en/followup.json";

/** Kept for the callers that import it from here; the constant lives in components/followup-en/followupTtl.ts. */
export { FOLLOW_UP_TTL_MS } from "@/components/followup-en/followupTtl";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const turnsOf = (v: unknown): EnFollowUpTurn[] =>
  Array.isArray(v) ? v.filter((t): t is EnFollowUpTurn => isRecord(t) && typeof t.question === "string" && typeof t.answer === "string") : [];

type Kind = "saju" | "tarot" | "newyear-2027" | "match" | "tarot-deep";
type Thread = { token: string; reading: unknown; turns: EnFollowUpTurn[]; remaining: number };

/** Where this chapter's questions are asked from: the account copy, or for compatibility this browser's kept chapter (null: none here). */
function threadOf(kind: Kind, readingId: string, chapter: Record<string, unknown>): Thread | null {
  const accountLeft = typeof chapter.followUpsLeft === "number" ? chapter.followUpsLeft : 0;
  if (kind === "match") {
    const kept = readMatchChapter(readingId);
    return kept ? { token: kept.chapterToken, reading: kept.reading, turns: kept.turns, remaining: kept.followUpsLeft ?? accountLeft } : null;
  }
  const token = typeof chapter.chapterToken === "string" ? chapter.chapterToken : "";
  return token ? { token, reading: chapter.reading, turns: turnsOf(chapter.turns), remaining: accountLeft } : null;
}

/**
 * The follow-up questions of an English reading in /en/chapter/[id] (plan 2026-12-07 tasks 6.13, 8.3, 8.4), as the Korean
 * chapter offers them (app/(ko)/chapter/[id]/LocalChapter.tsx): every saju, tarot and premium reading, for 7 days (saju, tarot) or 30
 * (premium) after it was written; the turns and the count from the account's English copy, each answer kept there by the
 * server (readingId). A compatibility reading only in the browser it was written in, whose kept chapter carries the token
 * (components/followup-en/matchDevice.ts); its answers are kept there too.
 */
export function EnChapterFollowUp({
  readingId,
  kind,
  chapter,
  createdAt,
  copy,
  errors,
}: {
  readingId: string;
  kind: Kind;
  chapter: Record<string, unknown>;
  /** when the reading was written (ms) */
  createdAt: number;
  copy: typeof followup;
  errors: typeof api;
}) {
  const [thread, setThread] = useState<Thread | null>(() => threadOf(kind, readingId, chapter));
  const [openedAt] = useState(() => Date.now());
  const ttl = kind === "saju" || kind === "tarot" ? FOLLOW_UP_TTL_MS.standard : FOLLOW_UP_TTL_MS.premium;
  const expired = openedAt - createdAt >= ttl;
  const asked = isRecord(chapter.reading) ? chapter.reading.followUps : undefined;
  const suggestions = Array.isArray(asked) ? asked.filter((q): q is string => typeof q === "string") : [];

  const closedText = !thread
    ? kind === "match" && !expired
      ? copy.deviceOnly
      : expired
        ? formatMessage(copy.expired, { days: Math.round(ttl / DAY_MS) }, "en")
        : copy.unavailable
    : expired && thread.remaining > 0
      ? formatMessage(copy.expired, { days: Math.round(ttl / DAY_MS) }, "en")
      : undefined;

  const onAsk = async (question: string): Promise<EnAskResult> => {
    if (!thread) return { ok: false, line: copy.unavailable, code: "BAD_TOKEN", closed: true, care: false, urgent: false };
    const result = await askFollowUpEn(
      { chapterToken: thread.token, reading: thread.reading, question, ...(kind === "match" ? {} : { readingId }) },
      errors,
    );
    const next: Thread | null = result.ok
      ? { ...thread, token: result.chapterToken, turns: [...thread.turns, { question, answer: result.answer }], remaining: result.remaining }
      : result.closed
        ? { ...thread, remaining: 0 }
        : null;
    if (next) {
      setThread(next);
      if (kind === "match") {
        keepMatchChapter(readingId, { chapterToken: next.token, reading: next.reading, turns: next.turns, followUpsLeft: next.remaining, createdAt });
      }
    }
    return result;
  };

  return <EnFollowUp copy={copy} turns={thread?.turns ?? []} remaining={thread?.remaining ?? 0} suggestions={suggestions} closedText={closedText} onAsk={onAsk} />;
}
