"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { EnChip as Chip } from "@/components/ui/Chip.en";
import { CrisisContactsEn } from "@/components/ui/CrisisContacts.en";
import { formatMessage } from "@/lib/i18n/format";
import type followup from "@/lib/i18n/messages/en/followup.json";
import type { EnAskResult } from "./askFollowUpEn";
import s from "./EnFollowUp.module.css";

/** The server's cap on a question (lib/api/inputs.ts FollowUpBody: 200 characters, trimmed). */
export const FOLLOW_UP_MAX = 200;

export interface EnFollowUpTurn {
  question: string;
  answer: string;
}

export interface EnFollowUpProps {
  /** messages/en/followup.json, handed in (a client file may not import an English catalog) */
  copy: typeof followup;
  /** the questions asked so far, with their answers */
  turns: readonly EnFollowUpTurn[];
  /** questions left on this chapter (the reading's `followUpsLeft`, then each answer's `remaining`) */
  remaining: number;
  /** the reading's own suggested questions (they fill the box; nothing is sent until Ask) */
  suggestions?: readonly string[];
  /** why no question can be asked here (expired, this browser only, not offered); without it, 0 left says used up */
  closedText?: string;
  /**
   * Sends one question (askFollowUpEn over POST /api/followup) and keeps what came back: the owner of the chapter adds the turn,
   * the new token and the count, then hands them back through `turns` and `remaining`.
   */
  onAsk: (question: string) => Promise<EnAskResult>;
}

/**
 * The follow-up questions of an English reading (plan 2026-12-07 task 6.13, design 6.1): the turns so far, then the box while
 * questions are left, with the count left and the reading's suggestions. One question at a time; an error is worded by its
 * code (askFollowUpEn), a refusal or an answer written with care shows the English helplines (components/ui/CrisisContacts.en).
 * Shared by the English chapter (saju and the premium readings) and the English tarot result.
 */
export function EnFollowUp({ copy, turns, remaining, suggestions = [], closedText, onAsk }: EnFollowUpProps) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ line: string; care: boolean; urgent: boolean } | null>(null);
  const [care, setCare] = useState(false);
  /** why the server closed the box just now: used up (BETA_LIMIT), else a token that no longer reads or a chapter not offered any */
  const [closedLine, setClosedLine] = useState<string | null>(null);
  const open = !closedText && !closedLine && remaining > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const question = draft.trim();
    if (pending) return;
    if (!question) return setError({ line: copy.empty, care: false, urgent: false });
    setPending(true);
    setError(null);
    const result = await onAsk(question);
    setPending(false);
    if (result.ok) {
      setDraft("");
      if (result.care) setCare(true);
      return;
    }
    if (result.closed) return setClosedLine(result.code === "BETA_LIMIT" ? copy.usedUp : copy.unavailable);
    setError({ line: result.line, care: result.care, urgent: result.urgent });
  };

  return (
    <section className={s.box} aria-labelledby="en-followup-title">
      <h2 id="en-followup-title" className={s.title}>
        {copy.title}
      </h2>
      {turns.length > 0 ? (
        <ol className={s.turns}>
          {turns.map((turn, i) => (
            <li key={`${i}-${turn.question}`}>
              <p className={s.asked}>{copy.you}</p>
              <p>{turn.question}</p>
              <p className={s.answer}>{turn.answer}</p>
            </li>
          ))}
        </ol>
      ) : null}
      {care ? <CrisisContactsEn /> : null}
      {open ? (
        <form className={s.form} onSubmit={submit} noValidate>
          <p>{copy.lead}</p>
          {suggestions.length > 0 ? (
            <div className={s.suggestions} role="group" aria-label={copy.suggestions}>
              {suggestions.map((q) => (
                <Chip key={q} onClick={() => setDraft(q.slice(0, FOLLOW_UP_MAX))}>
                  {q}
                </Chip>
              ))}
            </div>
          ) : null}
          <label htmlFor="en-followup-question">{copy.label}</label>
          <textarea
            id="en-followup-question"
            className={s.input}
            rows={3}
            maxLength={FOLLOW_UP_MAX}
            value={draft}
            placeholder={copy.placeholder}
            disabled={pending}
            onChange={(e) => setDraft(e.target.value)}
            aria-describedby="en-followup-left"
          />
          <p id="en-followup-left" className={s.note}>
            {formatMessage(copy.left, { count: remaining }, "en")}
          </p>
          {pending ? (
            <p className={s.note} role="status">
              {copy.asking}
            </p>
          ) : null}
          {error ? (
            <>
              <p className={s.error} role="alert">
                {error.line}
              </p>
              {error.care ? <CrisisContactsEn urgent={error.urgent} /> : null}
            </>
          ) : null}
          <Button type="submit" block disabled={pending}>
            {copy.ask}
          </Button>
        </form>
      ) : (
        <p className={s.note} role={closedLine ? "status" : undefined}>
          {closedText ?? closedLine ?? copy.usedUp}
        </p>
      )}
    </section>
  );
}
