"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { keepMatchChapter } from "@/components/followup-en/matchDevice";
import { EnDeepDraw } from "@/components/tarot-en/EnDeepDraw";
import { Button } from "@/components/ui/Button";
import { formatMessage } from "@/lib/i18n/format";
import { apiLine } from "@/lib/i18n/apiLine.en";
import type api from "@/lib/i18n/messages/en/api.json";
import type deepDrawCopy from "@/lib/i18n/messages/en/deepDraw.json";
import type premium from "@/lib/i18n/messages/en/premium.json";
import type tarotCopy from "@/lib/i18n/messages/en/tarot.json";
import { hrefIn } from "@/lib/i18n/scope";
import { postGeneration } from "@/lib/reading/api";
import type { SajuForm } from "@/lib/sajuForm";
import { EnSajuForm } from "../saju/new/EnSajuForm";
import type { SajuFormCopy } from "../saju/new/sajuFormCopy";
import { chapterView, type ChapterViewInput } from "../chapter/[id]/chapterView";
import { BuyPanel, heldFor, type SaleState } from "./BuyPanel";
import { EnDeepQuestion } from "./EnDeepQuestion";
import { methodFor, useFreshAccount } from "./openMethod";
import s from "./premium.en.module.css";

/** The relations the compatibility reading takes, in the server's order (lib/ai/prompts/match.ts MATCH_RELATIONS; the test holds them equal). */
export const RELATIONS = ["lover", "crush", "spouse", "friend", "coworker", "family"] as const;
type Relation = (typeof RELATIONS)[number];

/** The three English premium readings this start writes. */
export type PremiumStartId = "newyear-2027" | "match" | "tarot-deep";
type Id = PremiumStartId;
type Input = Record<string, unknown>;

/** This tab's kept input for `id` (across sign-in and checkout), and the resume token of a reading half written. */
export const storageKey = (id: Id) => `sl_en_premium_${id}`;
const resumeKey = (id: Id) => `${storageKey(id)}_resume`;

export interface EnPremiumStartProps {
  id: Id;
  /** messages/en/premium.json's form copy and its Start, handed in (a client file may not import an English catalog) */
  copy: typeof premium.form & { start: string };
  /** the English birth form's copy: yours, and the other person's (compatibility) */
  forms: { me: SajuFormCopy; partner: SajuFormCopy };
  errors: typeof api;
  /** the English checkout for this reading coming back to the landing, and sign-in coming back to it */
  links: { checkout: string; signIn: string };
  /** the sales flag and its lines: the checkout with sales on, else the not-on-sale line and the notify form (BuyPanel) */
  sale: SaleState;
  /** a second way to buy it in the buy state: the 2027 + compatibility set (design D1, 3.1), on the 2027 and compatibility landings */
  also?: { label: string; href: string };
  /** the English chapter's copy, names and offer links: a reading written without an account id is shown here (not lost) */
  shown: Pick<ChapterViewInput, "copy" | "names" | "offers">;
  /** deep tarot's question and ten-card draw copy (messages/en/tarot.json, deepDraw.json) */
  deep?: { question: Pick<typeof tarotCopy, "new" | "who">; draw: typeof deepDrawCopy };
  /** opens the written reading (tests); a full page load by default, so the account is asked afresh there */
  navigate?: (href: string) => void;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A kept input this page can send, or null (an old or odd entry is dropped rather than sent). */
function readKept(id: Id): Input | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(storageKey(id)) ?? "null");
    if (!isRecord(value)) return null;
    if (id === "newyear-2027") return isRecord(value.birth) ? value : null;
    // Deep tarot: the signed deal and the catalog question (the server reads the cards from the token).
    if (id === "tarot-deep") return typeof value.drawToken === "string" && value.drawToken && isRecord(value.input) && typeof value.input.topicId === "string" ? value : null;
    const relation = value.relation;
    const ok = isRecord(value.me) && isRecord(value.me.birth) && isRecord(value.partner) && isRecord(value.partner.birth);
    return ok && value.ack === true && RELATIONS.includes(relation as Relation) ? value : null;
  } catch {
    return null;
  }
}

function keep(id: Id, input: Input) {
  try {
    sessionStorage.setItem(storageKey(id), JSON.stringify(input));
  } catch {
    // Storage refused (private mode): the reading still starts; only a return from checkout loses the details.
  }
}

function forget(id: Id) {
  try {
    sessionStorage.removeItem(storageKey(id));
    sessionStorage.removeItem(resumeKey(id));
  } catch {
    // nothing kept
  }
}

type Step = { status: "continue"; resume: string; done: number; of: number } | { status: "done"; readingId?: unknown; reading?: unknown; chapterToken?: unknown };
const isStep = (data: unknown): data is Step =>
  isRecord(data) &&
  ((data.status === "continue" && typeof data.resume === "string" && typeof data.done === "number" && typeof data.of === "number") || data.status === "done");

type Phase = { k: "idle" } | { k: "me" } | { k: "partner" } | { k: "details" } | { k: "question" } | { k: "draw"; input: Input } | { k: "run" };
type Run =
  | { k: "wait" }
  | { k: "signIn" }
  | { k: "buy" }
  | { k: "redraw" }
  | { k: "writing"; done: number; of: number }
  | { k: "error"; message: string }
  | { k: "shown"; chapter: Record<string, unknown>; at: number };

/** The chapter a reading written here would have in the account, enough to show it (chapterView.tsx). */
function writtenChapter(id: Id, input: Input, reading: unknown): Record<string, unknown> {
  const partner = isRecord(input.partner) ? input.partner : {};
  const asked = isRecord(input.input) ? input.input : {};
  return {
    kind: id,
    reading,
    ...(id === "match" && typeof partner.label === "string" ? { partnerLabel: partner.label } : {}),
    ...(id === "tarot-deep" && typeof asked.question === "string" ? { question: asked.question } : {}),
  };
}

/**
 * The start of an English premium reading on its landing (plan 2026-12-07 task 8.5, design 4): Start opens the English birth form
 * in place (compatibility: yours, theirs, then who they are to you; deep tarot: the question, then the ten-card draw,
 * components/tarot-en/EnDeepDraw); the details (for deep tarot the signed deal) are kept in this tab, so sign-in and the
 * checkout can come back to them. A deal past its token's life asks for a new draw. Then, with a session: an English purchase of this reading (or the owner pass) writes it part by
 * part through POST /api/premium/<id>/reading with locale "en" and opens it in the English chapter; without a purchase, the
 * checkout for it, back to the landing. Who may really open it is the server's to say: its refusals are worded here by code
 * (lib/i18n/apiLine.en.ts), never with its own message. Progress shows only the parts really written.
 */
export function EnPremiumStart({ id, copy, forms, errors, links, sale, also, shown, deep, navigate = (href) => window.location.assign(href) }: EnPremiumStartProps) {
  const [phase, setPhase] = useState<Phase>({ k: "idle" });
  const [input, setInput] = useState<Input | null>(null);
  const [partial, setPartial] = useState<{ me?: SajuForm; partner?: SajuForm }>({});

  useEffect(() => {
    const kept = readKept(id);
    if (!kept) return;
    setInput(kept);
    setPhase({ k: "run" });
  }, [id]);

  const begin = (next: Input) => {
    keep(id, next);
    setInput(next);
    setPhase({ k: "run" });
  };

  if (phase.k === "idle") {
    return (
      <Button block trailing="→" onClick={() => setPhase({ k: id === "tarot-deep" ? "question" : "me" })}>
        {copy.start}
      </Button>
    );
  }
  if (phase.k === "question" && deep) {
    return <EnDeepQuestion copy={deep.question} next={deep.question.new.next} onDone={(question) => setPhase({ k: "draw", input: { ...question } })} />;
  }
  if (phase.k === "draw" && deep) {
    const asked = typeof phase.input.question === "string" ? phase.input.question : undefined;
    return <EnDeepDraw copy={deep.draw} errors={errors} heading={asked} onDrawn={(draw) => begin({ drawToken: draw.drawToken, input: phase.input })} />;
  }
  if (id === "newyear-2027" && phase.k === "me") {
    return (
      <section className={s.card} aria-labelledby="premium-form-title">
        <h2 id="premium-form-title" className={s.sectionTitle}>
          {copy["newyear-2027"].title}
        </h2>
        <p>{copy["newyear-2027"].lead}</p>
        <EnSajuForm copy={forms.me} onDone={(birth) => begin({ birth })} />
      </section>
    );
  }
  if (phase.k === "me" || phase.k === "partner") {
    const mine = phase.k === "me";
    return (
      <section className={s.card} aria-labelledby="premium-form-title" key={phase.k}>
        <h2 id="premium-form-title" className={s.sectionTitle}>
          {mine ? copy.match.me : copy.match.partner}
        </h2>
        {mine ? <p>{copy.match.lead}</p> : null}
        <EnSajuForm
          copy={mine ? { ...forms.me, submit: copy.match.next } : forms.partner}
          fresh={!mine}
          onDone={(birth) => {
            setPartial((prev) => (mine ? { ...prev, me: birth } : { ...prev, partner: birth }));
            setPhase({ k: mine ? "partner" : "details" });
          }}
        />
      </section>
    );
  }
  if (phase.k === "details") {
    return (
      <MatchDetails
        copy={copy}
        onDone={({ relation, label, concern }) => {
          if (!partial.me || !partial.partner) return setPhase({ k: "me" });
          begin({
            me: { birth: partial.me },
            partner: { birth: partial.partner, ...(label ? { label } : {}) },
            relation,
            ...(concern ? { concern } : {}),
            ack: true,
          });
        }}
      />
    );
  }
  return input ? (
    <Writer
      id={id}
      input={input}
      copy={copy}
      errors={errors}
      links={links}
      sale={sale}
      also={also}
      shown={shown}
      navigate={navigate}
      onEdit={() => {
        forget(id);
        setInput(null);
        setPartial({});
        setPhase({ k: id === "tarot-deep" ? "question" : "me" });
      }}
    />
  ) : null;
}

function MatchDetails({ copy, onDone }: { copy: EnPremiumStartProps["copy"]; onDone: (v: { relation: Relation; label: string; concern: string }) => void }) {
  const [relation, setRelation] = useState<Relation | null>(null);
  const [label, setLabel] = useState("");
  const [concern, setConcern] = useState("");
  const [missing, setMissing] = useState(false);
  const t = copy.match;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!relation) return setMissing(true);
    onDone({ relation, label: label.trim(), concern: concern.trim() });
  };
  return (
    <form className={s.card} onSubmit={submit} noValidate aria-labelledby="premium-details-title">
      <h2 id="premium-details-title" className={s.sectionTitle}>
        {t.details}
      </h2>
      <fieldset className={s.field} aria-describedby={missing ? "premium-relation-error" : undefined}>
        <legend>{t.relation.legend}</legend>
        <div className={s.choices}>
          {RELATIONS.map((r) => (
            <label key={r} className={s.choice}>
              <input
                type="radio"
                name="relation"
                value={r}
                checked={relation === r}
                onChange={() => {
                  setRelation(r);
                  setMissing(false);
                }}
              />
              {t.relation[r]}
            </label>
          ))}
        </div>
        {missing ? (
          <p id="premium-relation-error" className={s.error} role="alert">
            {t.relation.error}
          </p>
        ) : null}
      </fieldset>
      <label className={s.field}>
        <span>{t.label.label}</span>
        <input className={s.input} value={label} maxLength={30} onChange={(e) => setLabel(e.target.value)} aria-describedby="premium-label-help" />
        <span id="premium-label-help" className={s.note}>
          {t.label.helper}
        </span>
      </label>
      <label className={s.field}>
        <span>{t.concern.label}</span>
        <textarea className={s.input} value={concern} maxLength={150} rows={3} onChange={(e) => setConcern(e.target.value)} aria-describedby="premium-concern-help" />
        <span id="premium-concern-help" className={s.note}>
          {t.concern.helper}
        </span>
      </label>
      <Button type="submit" block trailing="→">
        {copy.submit}
      </Button>
    </form>
  );
}

function readResume(id: Id): string | undefined {
  try {
    return sessionStorage.getItem(resumeKey(id)) ?? undefined;
  } catch {
    return undefined;
  }
}

function Writer({
  id,
  input,
  copy,
  errors,
  links,
  navigate,
  onEdit,
  sale,
  also,
  shown,
}: Pick<EnPremiumStartProps, "id" | "copy" | "errors" | "links" | "sale" | "also" | "shown"> & { input: Input; navigate: (href: string) => void; onEdit: () => void }) {
  const { ready, account } = useFreshAccount();
  const [run, setRun] = useState<Run>({ k: "wait" });
  const [round, setRound] = useState(0);

  const signedIn = Boolean(account?.user);
  const method = ready && account ? methodFor(account, id) : null;
  // Read when a round starts; a new function or catalog object on a re-render does not start another round.
  const latest = useRef({ navigate, errors });
  useEffect(() => {
    latest.current = { navigate, errors };
  });

  useEffect(() => {
    if (!ready) return;
    if (!signedIn) return setRun({ k: "signIn" });
    if (!method) return setRun({ k: "buy" });
    let live = true;
    const { navigate: open, errors: lines } = latest.current;
    const chapter = (readingId: unknown) =>
      open(typeof readingId === "string" && /^[a-z0-9]{20}$/.test(readingId) ? hrefIn("en", `/chapter/${readingId}`) : hrefIn("en", "/me"));
    void (async () => {
      let resume = readResume(id);
      let restarted = false;
      for (let part = 0; part < 12 && live; part++) {
        const result = await postGeneration<Step>(`/api/premium/${id}/reading`, { ...input, locale: "en", unlock: { method }, ...(resume ? { resume } : {}) }, { accept: isStep });
        if (!live) return;
        if (!result.ok) {
          const { error } = result;
          if (error.code === "BAD_TOKEN" && error.token === "resume" && resume && !restarted) {
            restarted = true;
            resume = undefined;
            try {
              sessionStorage.removeItem(resumeKey(id));
            } catch {
              // nothing kept
            }
            continue;
          }
          // A deal past its token's life (deep tarot): a new draw, with the question asked again.
          if (error.code === "BAD_TOKEN" && error.token === "draw") return setRun({ k: "redraw" });
          if (error.code === "LOGIN_REQUIRED") return setRun({ k: "signIn" });
          if (error.code === "NO_CREDIT" || error.code === "PAYMENT_REQUIRED") return setRun({ k: "buy" });
          if (error.code === "NOT_AVAILABLE" && error.readingId) {
            forget(id);
            return chapter(error.readingId);
          }
          return setRun({ k: "error", message: apiLine(lines, error.code, error) });
        }
        const step = result.data;
        if (step.status === "done") {
          forget(id);
          // Compatibility: its follow-ups are asked from this browser only (the account copy has no token), so it keeps the chapter.
          if (id === "match" && typeof step.readingId === "string" && typeof step.chapterToken === "string" && step.chapterToken) {
            keepMatchChapter(step.readingId, { chapterToken: step.chapterToken, reading: step.reading, turns: [], createdAt: Date.now() });
          }
          if (typeof step.readingId === "string" && /^[a-z0-9]{20}$/.test(step.readingId)) return chapter(step.readingId);
          // Written and paid for, but the account kept no copy (its reservation was lost, lib/api/unlock.ts): shown here, not lost.
          return setRun({ k: "shown", chapter: writtenChapter(id, input, step.reading), at: Date.now() });
        }
        resume = step.resume;
        try {
          sessionStorage.setItem(resumeKey(id), step.resume);
        } catch {
          // kept in this loop only
        }
        setRun({ k: "writing", done: step.done, of: step.of });
      }
      if (live) setRun({ k: "error", message: apiLine(lines, "UPSTREAM") });
    })();
    setRun((prev) => (prev.k === "writing" ? prev : { k: "writing", done: 0, of: 0 }));
    return () => {
      live = false;
    };
  }, [ready, signedIn, method, id, input, round]);

  if (run.k === "wait") return <p className={s.note} role="status" aria-busy="true" />;
  if (run.k === "shown") {
    const view = chapterView({ ...shown, chapter: run.chapter, createdAt: run.at });
    return view.ok ? view.node : <p role="alert">{apiLine(errors, "UPSTREAM")}</p>;
  }
  if (run.k === "signIn") {
    return (
      <section className={s.card}>
        {sale.sales ? null : <BuyPanel productId={id} held={false} sale={sale} errors={errors} lead={copy.buyFirst} checkout={{ label: copy.buy, href: links.checkout }} />}
        <p>{copy.signIn}</p>
        <Button href={links.signIn} variant={sale.sales ? "primary" : "secondary"} block trailing="→">
          {copy.signInAction}
        </Button>
      </section>
    );
  }
  if (run.k === "buy") {
    return (
      <section className={s.card}>
        <BuyPanel productId={id} held={heldFor(account, id)} sale={sale} errors={errors} lead={copy.buyFirst} checkout={{ label: copy.buy, href: links.checkout }} also={also} />
        <Button variant="ghost" block onClick={onEdit}>
          {copy.edit}
        </Button>
      </section>
    );
  }
  if (run.k === "redraw") {
    return (
      <section className={s.card}>
        <p role="alert">{copy.redraw}</p>
        <Button block trailing="→" onClick={onEdit}>
          {copy.drawAgain}
        </Button>
      </section>
    );
  }
  if (run.k === "error") {
    return (
      <section className={s.card}>
        <p role="alert">{run.message}</p>
        <Button
          variant="secondary"
          block
          onClick={() => {
            setRun({ k: "writing", done: 0, of: 0 });
            setRound((n) => n + 1);
          }}
        >
          {copy.retry}
        </Button>
      </section>
    );
  }
  return (
    <section className={s.card} role="status">
      <p>{copy.writing}</p>
      {run.of > 0 ? <p className={s.note}>{formatMessage(copy.part, { done: run.done, of: run.of }, "en")}</p> : null}
    </section>
  );
}
