"use client";

import { useSyncExternalStore } from "react";
import { EN_HOTLINES_LABEL, crisisLead, hotlinesFor, type Hotline } from "@/lib/i18n/crisis";
import s from "./CrisisContacts.en.module.css";

const unchanging = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimeZone = () => undefined;

function Line({ line }: { line: Hotline }) {
  return (
    <p role="listitem" className={s.contact}>
      {line.number ? (
        <a href={`tel:${line.number.replace(/\s/g, "")}`} className={s.link}>
          {`${line.name} `}
          <span className={s.number}>{line.number}</span>
        </a>
      ) : (
        <a href={line.url} className={s.link}>
          {line.name}
        </a>
      )}
      {line.note ? <span className={s.note}>{` · ${line.note}`}</span> : null}
    </p>
  );
}

/**
 * The English helplines (plan 2026-12-02 Stage 3.2): the lead, then one line each as the Korean list shows them, in the
 * order of the browser's time zone (lib/i18n/crisis.ts hotlinesFor). The server has no time zone, so the page arrives
 * with the directory first and the browser puts a Singapore or Malaysia reader's own lines first. English pages import
 * this directly; the Korean CrisisContacts never does, so no Korean page carries English code or copy.
 */
export function CrisisContactsEn({ lead = true, className }: { lead?: boolean; className?: string }) {
  const timeZone = useSyncExternalStore<string | undefined>(unchanging, browserTimeZone, serverTimeZone);
  return (
    <div className={[s.crisis, className].filter(Boolean).join(" ")}>
      {lead ? <p className={s.lead}>{crisisLead("en")}</p> : null}
      <div className={s.contacts} role="list" aria-label={EN_HOTLINES_LABEL}>
        {hotlinesFor("en", timeZone).map((line) => (
          <Line key={line.name} line={line} />
        ))}
      </div>
    </div>
  );
}
