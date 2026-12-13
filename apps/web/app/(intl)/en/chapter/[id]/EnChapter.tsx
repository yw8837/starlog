"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { trackEnReadingOpenWhenReady } from "@/lib/analytics.en";
import type api from "@/lib/i18n/messages/en/api.json";
import type followup from "@/lib/i18n/messages/en/followup.json";
import { chapterView, type ChapterFrom, type ChapterKind } from "./chapterView";
import { EnChapterFollowUp } from "./EnChapterFollowUp";
import type { ChapterCopy, OfferLinks } from "./parts";
import s from "./chapter.en.module.css";

export type { ChapterKind } from "./chapterView";

export interface EnChapterProps {
  /** the saved reading's id in the account (20 of [a-z0-9]; the page 404s any other) */
  id: string;
  /** messages/en/chapter.json, handed in: a client file may not import an English catalog (lib/i18n/clientImports.test.ts) */
  copy: ChapterCopy;
  /** the English name of each kind (messages/en/products.json) */
  names: Readonly<Record<ChapterKind, string>>;
  links: { account: string; signIn: string; contact: string; offers: OfferLinks };
  /** the entry the purchase came from (`?from=`), which picks the next offer (design 4) */
  from?: ChapterFrom;
  /** messages/en/followup.json and messages/en/api.json, for the follow-up questions */
  followUpCopy: typeof followup;
  errors: typeof api;
}

type Saved = { createdAt: number; chapter: Record<string, unknown> };
type Load = { kind: "loading" } | { kind: "signIn" } | { kind: "missing" } | { kind: "failed" } | ({ kind: "ok" } & Saved);

const READING_KINDS: ReadonlySet<string> = new Set(["saju", "tarot", "newyear-2027", "match", "tarot-deep"]);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** GET /api/readings/en: the reading, or why there is none. The server's message is never read (design B12). */
async function load(id: string): Promise<Load> {
  try {
    const res = await fetch(`/api/readings/en?id=${encodeURIComponent(id)}`, { cache: "no-store", credentials: "same-origin" });
    if (res.status === 401) return { kind: "signIn" };
    if (res.status === 404 || res.status === 400) return { kind: "missing" };
    if (!res.ok) return { kind: "failed" };
    const body: unknown = await res.json();
    if (!isRecord(body) || typeof body.createdAt !== "number" || !isRecord(body.chapter)) return { kind: "failed" };
    return { kind: "ok", createdAt: body.createdAt, chapter: body.chapter };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * /en/chapter/[id]'s reading (plan 2026-12-07 tasks 8.3, 8.4): asked from the account in English only (GET /api/readings/en;
 * a Korean reading, someone else's or an unknown id answers 404, design 5.11), then shown by its kind once its English shape
 * checks out (chapterView.tsx): saju, the three-card tarot reading, the 2027 reading, compatibility and deep tarot, each with
 * its follow-up questions from the account's copy (EnChapterFollowUp) and the next offer for its entry (`from`). A kind this
 * page does not show reads as not found; a reading of a shown kind without its English shape says it can't be shown (the
 * reading route logs it, app/api/readings/en/route.ts).
 * No session: the sign-in link back here. Readings are not cached on the device.
 */
export function EnChapter({ id, copy, names, links, from, followUpCopy, errors }: EnChapterProps) {
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    void load(id).then((next) => {
      if (live) setState(next);
    });
    return () => {
      live = false;
    };
  }, [id, round]);
  // design 11: a reading of a kind this page shows was opened (nothing is sent without the visitor's consent), once per reading
  // and browser: a reopening, or the tarot result that opened it, has counted it already (review S5)
  const shownKind = state.kind === "ok" && typeof state.chapter.kind === "string" && READING_KINDS.has(state.chapter.kind) ? state.chapter.kind : null;
  useEffect(() => (shownKind ? trackEnReadingOpenWhenReady(id, shownKind) : undefined), [shownKind, id]);
  const retry = () => {
    setState({ kind: "loading" });
    setRound((n) => n + 1);
  };

  if (state.kind === "loading") return <p className={s.state} role="status">{copy.loading}</p>;
  if (state.kind === "signIn") {
    return (
      <section className={s.state} aria-labelledby="chapter-state">
        <h1 id="chapter-state" className={s.title}>
          {copy.signIn.title}
        </h1>
        <p>{copy.signIn.body}</p>
        <Button href={links.signIn} block trailing="→">
          {copy.signIn.action}
        </Button>
      </section>
    );
  }
  if (state.kind === "failed") {
    return (
      <section className={s.state} aria-labelledby="chapter-state">
        <h1 id="chapter-state" className={s.title}>
          {copy.failed.title}
        </h1>
        <Button variant="secondary" block onClick={retry}>
          {copy.failed.action}
        </Button>
      </section>
    );
  }
  const view =
    state.kind === "ok"
      ? chapterView({
          chapter: state.chapter,
          createdAt: state.createdAt,
          copy,
          names,
          offers: links.offers,
          from,
          followUp: (kind) => <EnChapterFollowUp readingId={id} kind={kind} chapter={state.chapter} createdAt={state.createdAt} copy={followUpCopy} errors={errors} />,
        })
      : null;
  if (view?.ok) return view.node;
  if (view?.reason === "unreadable") {
    return (
      <section className={s.state} aria-labelledby="chapter-state">
        <h1 id="chapter-state" className={s.title}>
          {copy.unreadable.title}
        </h1>
        <p>{copy.unreadable.body}</p>
        <Button href={links.contact} variant="secondary" block>
          {copy.unreadable.action}
        </Button>
      </section>
    );
  }
  return (
    <section className={s.state} aria-labelledby="chapter-state">
      <h1 id="chapter-state" className={s.title}>
        {copy.missing.title}
      </h1>
      <p>{copy.missing.body}</p>
      <Button href={links.account} variant="secondary" block>
        {copy.missing.action}
      </Button>
    </section>
  );
}
