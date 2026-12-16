"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { INTL_PLACES, borrowedClockNote } from "@/lib/birthPlacesIntl";
import { formatMessage } from "@/lib/i18n/format";
import { apiLine } from "@/lib/i18n/apiLine.en";
import type api from "@/lib/i18n/messages/en/api.json";
import type premium from "@/lib/i18n/messages/en/premium.json";
import { hrefIn } from "@/lib/i18n/scope";
import { postGeneration } from "@/lib/reading/api";
import type { SajuForm } from "@/lib/sajuForm";
import { chapterView, type ChapterFrom, type ChapterViewInput } from "../../chapter/[id]/chapterView";
import { BuyPanel, heldFor, type SaleState } from "../../premium/BuyPanel";
import { methodFor, useFreshAccount } from "../../premium/openMethod";
import { EnSajuForm } from "../new/EnSajuForm";
import { enSajuProfileStore } from "../new/enSajuProfile";
import type { SajuFormCopy } from "../new/sajuFormCopy";
import s from "../../premium/premium.en.module.css";

export interface EnSajuStartProps {
  /** messages/en/premium.json's form lines and its saju block, handed in (a client file may not import an English catalog) */
  copy: typeof premium.form & { saju: typeof premium.saju };
  /** the English birth form's copy, for a browser with no birth details saved (and the gender words of the summary) */
  form: SajuFormCopy;
  errors: typeof api;
  /** the English checkout for the saju reading coming back here, and sign-in coming back here */
  links: { checkout: string; signIn: string };
  /** the sales flag and its lines (BuyPanel): the checkout with sales on, else the not-on-sale line and the notify form */
  sale: SaleState;
  /** the English chapter's copy, names and offer links: a reading written without an account id is shown here (not lost) */
  shown: Pick<ChapterViewInput, "copy" | "names" | "offers">;
  /** the entry the purchase came from (`?from=`, chapterView.tsx), carried on to the chapter for its next offer */
  from?: ChapterFrom;
  /** opens the written reading (tests); a full page load by default */
  navigate?: (href: string) => void;
}

type Done = { reading: unknown; chapterToken: string; readingId?: unknown };
const isDone = (v: unknown): v is Done =>
  typeof v === "object" && v !== null && typeof (v as Record<string, unknown>).chapterToken === "string" && Boolean((v as Record<string, unknown>).chapterToken);

type Run = { k: "wait" } | { k: "signIn" } | { k: "buy" } | { k: "writing" } | { k: "error"; message: string } | { k: "shown"; reading: unknown; at: number };

const SOLAR_DATE = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const pad = (n: number) => String(n).padStart(2, "0");

/** "May 4, 1990 · 08:30 · Female · Seoul": the details the reading will be written from, in English. */
function birthSummary(birth: SajuForm, copy: EnSajuStartProps["copy"]["saju"], form: SajuFormCopy): string {
  const solar = SOLAR_DATE.format(Date.UTC(birth.year, birth.month - 1, birth.day));
  const date = birth.calendar === "lunar" ? formatMessage(copy.lunar, { date: `${birth.year}-${pad(birth.month)}-${pad(birth.day)}` }, "en") : solar;
  const time = birth.timeKnown && birth.hour !== null && birth.minute !== null ? `${pad(birth.hour)}:${pad(birth.minute)}` : copy.timeUnknown;
  const place = INTL_PLACES.find((p) => p.id === birth.placeId)?.label;
  return [date, time, birth.gender === "male" ? form.gender.male : form.gender.female, ...(place ? [place] : [])].join(" · ");
}

/**
 * /en/saju/reading's start (plan 2026-12-07 task 8.7, design 4): where the saju locks of /en/saju/chart and /en/saju/grade come
 * back to after checkout. The birth details are the ones those pages read (enSajuProfileStore, the key the Korean form shares;
 * with none saved, the English birth form first, saved like /en/saju/new saves it). Nothing is spent before the visitor confirms
 * them: a summary, a way to change them, and "Write my reading" (a written reading counts as opened and is not refundable).
 * Then, with a session and an English saju purchase (or the owner pass), it writes the reading (POST /api/saju/reading,
 * `locale: "en"`, the overall reading) and opens it in the English chapter, the entry carried on (`?from=`); where a purchase is
 * needed, BuyPanel (held, checkout with sales on, else not on sale and the notify form). A reading written without an account id
 * is shown here. Refusals are worded by code (lib/i18n/apiLine.en.ts), never with the server's own message.
 */
export function EnSajuStart({ copy, form, errors, links, sale, shown, from, navigate = (href) => window.location.assign(href) }: EnSajuStartProps) {
  const saved = enSajuProfileStore.useValue();
  const [birth, setBirth] = useState<SajuForm | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const chosen = editing ? null : (birth ?? saved ?? null);
  const edit = () => {
    setBirth(null);
    setConfirmed(false);
    setEditing(true);
  };

  if (saved === undefined && !birth) return <p className={s.note} role="status" aria-busy="true" />;
  if (!chosen) {
    return (
      <section className={s.card} aria-labelledby="saju-start-form">
        <h2 id="saju-start-form" className={s.sectionTitle}>
          {copy.saju.title}
        </h2>
        <p>{copy.saju.needBirth}</p>
        <EnSajuForm
          copy={{ ...form, submit: copy.saju.useThese }}
          fresh={editing}
          onDone={(next) => {
            enSajuProfileStore.save(next);
            setBirth(next);
            setEditing(false);
          }}
        />
      </section>
    );
  }
  // The note the form shows for a city read by another city's clock rules, repeated before anything is spent (review 2026-12-17).
  const borrowed = chosen.timeKnown ? borrowedClockNote(chosen.placeId, chosen.year) : null;
  if (!confirmed) {
    return (
      <section className={s.card} aria-labelledby="saju-start-confirm">
        <h2 id="saju-start-confirm" className={s.sectionTitle}>
          {copy.saju.title}
        </h2>
        <p>{copy.saju.confirm}</p>
        <p className={s.meta} data-birth-summary>
          {birthSummary(chosen, copy.saju, form)}
        </p>
        {borrowed ? (
          <p className={s.note} role="note">
            {formatMessage(form.place.history, { city: borrowed.city, zoneCity: borrowed.zoneCity, before: String(borrowed.before) }, "en")}
          </p>
        ) : null}
        <p className={s.note}>{copy.saju.opened}</p>
        <Button block trailing="→" onClick={() => setConfirmed(true)}>
          {copy.submit}
        </Button>
        <Button variant="ghost" block onClick={edit}>
          {copy.saju.change}
        </Button>
      </section>
    );
  }
  return <SajuWriter key={JSON.stringify(chosen)} birth={chosen} copy={copy} errors={errors} links={links} sale={sale} shown={shown} from={from} navigate={navigate} onEdit={edit} />;
}

function SajuWriter({
  birth,
  copy,
  errors,
  links,
  sale,
  shown,
  from,
  navigate,
  onEdit,
}: Pick<EnSajuStartProps, "copy" | "errors" | "links" | "sale" | "shown" | "from"> & { birth: SajuForm; navigate: (href: string) => void; onEdit: () => void }) {
  const { ready, account } = useFreshAccount();
  const [run, setRun] = useState<Run>({ k: "wait" });
  const [round, setRound] = useState(0);
  const signedIn = Boolean(account?.user);
  const method = ready && account ? methodFor(account, "saju") : null;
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
    setRun({ k: "writing" });
    void (async () => {
      const result = await postGeneration<Done>("/api/saju/reading", { birth, locale: "en", unlock: { method } }, { accept: isDone });
      if (!live) return;
      if (result.ok) {
        const id = result.data.readingId;
        if (typeof id === "string" && /^[a-z0-9]{20}$/.test(id)) return open(hrefIn("en", from ? `/chapter/${id}?from=${from}` : `/chapter/${id}`));
        // Written and paid for, but the account kept no copy (its reservation was lost, lib/api/unlock.ts): shown here, not lost.
        return setRun({ k: "shown", reading: result.data.reading, at: Date.now() });
      }
      const { error } = result;
      if (error.code === "LOGIN_REQUIRED") return setRun({ k: "signIn" });
      if (error.code === "NO_CREDIT" || error.code === "PAYMENT_REQUIRED") return setRun({ k: "buy" });
      setRun({ k: "error", message: apiLine(lines, error.code, error) });
    })();
    return () => {
      live = false;
    };
  }, [ready, signedIn, method, birth, round, from]);

  if (run.k === "shown") {
    const view = chapterView({ ...shown, from, chapter: { kind: "saju", reading: run.reading }, createdAt: run.at });
    return view.ok ? view.node : <p role="alert">{apiLine(errors, "UPSTREAM")}</p>;
  }
  const head = (
    <>
      <h2 className={s.sectionTitle}>{copy.saju.title}</h2>
      <p>{copy.saju.lead}</p>
    </>
  );
  if (run.k === "wait") return <p className={s.note} role="status" aria-busy="true" />;
  if (run.k === "signIn") {
    return (
      <section className={s.card}>
        {head}
        {sale.sales ? null : <BuyPanel productId="saju" held={false} sale={sale} errors={errors} lead={copy.buyFirst} checkout={{ label: copy.buy, href: links.checkout }} />}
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
        {head}
        <BuyPanel productId="saju" held={heldFor(account, "saju")} sale={sale} errors={errors} lead={copy.buyFirst} checkout={{ label: copy.buy, href: links.checkout }} />
        <Button variant="ghost" block onClick={onEdit}>
          {copy.saju.change}
        </Button>
      </section>
    );
  }
  if (run.k === "error") {
    return (
      <section className={s.card}>
        {head}
        <p role="alert">{run.message}</p>
        <Button variant="secondary" block onClick={() => setRound((n) => n + 1)}>
          {copy.retry}
        </Button>
        <Button variant="ghost" block onClick={onEdit}>
          {copy.saju.change}
        </Button>
      </section>
    );
  }
  return (
    <section className={s.card} role="status">
      {head}
      <p>{copy.writing}</p>
    </section>
  );
}
