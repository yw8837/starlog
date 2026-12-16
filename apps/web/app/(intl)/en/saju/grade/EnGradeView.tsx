"use client";

import { gradeChartOf, SAJU_GRADE_RULE, type GradeChart, type SajuChart } from "@starlog/core";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { resultEntryEn, trackEn, trackEnWhenReady } from "@/lib/analytics.en";
import { boundaryFacts, currentGradeYear, gradeChips, nextBrightFacts, percentileFacts } from "@/lib/sajuGrade";
import { GRADE_FIXED_LINE_EN, GRADE_NOTICE_EN, boundaryMessageEn, gradeObservationsEn, nextBrightLineEn, percentileTextEn } from "@/lib/sajuGrade.en";
import { enSajuProfileStore } from "../new/enSajuProfile";
import { EnGradeCard } from "./EnGradeCard";
import { EnGradeShare } from "./EnGradeShare";
import { GRADE_EXAMPLE_FORM_EN, chartForEn } from "./enGradeProfile";
import { GRADE_SCREEN_EN, longDateEn, tEn } from "./gradeCopy.en";
import s from "./grade.en.module.css";

type Kind = "own" | "example";

/** The pages this view links to, given by the server page (hrefIn); `form` is null while /saju/new is not an English page. */
export interface GradeLinks {
  rules: string;
  form: string | null;
}

const c = GRADE_SCREEN_EN.view;
const EXAMPLE_NOTE = tEn(c.exampleNote, { date: longDateEn(GRADE_EXAMPLE_FORM_EN.year, GRADE_EXAMPLE_FORM_EN.month, GRADE_EXAMPLE_FORM_EN.day) });

/** ?y= when it names one of the ten chips from this year, else this year. */
function yearFromAddress(thisYear: number): number {
  if (typeof window === "undefined") return thisYear;
  const y = Number(new URLSearchParams(window.location.search).get("y"));
  return Number.isInteger(y) && y >= thisYear && y < thisYear + 10 ? y : thisYear;
}

/**
 * /en/saju/grade (plan 2026-12-02 5.5): the Korean GradeView's card in English, computed here in the browser from the birth
 * the English form saved (nothing about it leaves the device; the address carries ?y= at most). Without one, the example
 * (labelled Example) and the way to the English form. Not here, as they are Korean-only or paid: the friend's-birth fields,
 * 이 등급인 이유, 다음 풀이 and the app banner.
 */
export function EnGradeView({ links, site }: { links: GradeLinks; site: string }) {
  const profile = enSajuProfileStore.useValue();
  const thisYear = useMemo(() => currentGradeYear(), []);
  const [year, setYear] = useState(() => yearFromAddress(thisYear));
  const result = useMemo(() => (profile === undefined ? null : chartForEn(profile ?? GRADE_EXAMPLE_FORM_EN)), [profile]);
  // The visitor's own grade card (not the example): one free_result_view as it shows (only with the visitor's consent).
  const own = Boolean(profile) && result !== null && "chart" in result;
  useEffect(() => (own ? trackEnWhenReady("free_result_view", { tool: "saju_grade", entry: resultEntryEn("saju_grade") }) : undefined), [own]);

  if (profile === undefined || result === null) return <div className={s.placeholder} aria-hidden="true" />;

  const kind: Kind = profile ? "own" : "example";

  // only y changes: the address's other parameters (utm_* …) and its hash stay
  const pickYear = (y: number) => {
    setYear(y);
    const url = new URL(window.location.href);
    url.searchParams.set("y", String(y));
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const find = links.form ? (
    <section id="find" className={s.find} aria-labelledby="grade-find-title">
      <h2 id="grade-find-title" className={s.blockTitle}>
        {c.findTitle}
      </h2>
      <p className={s.prose}>{c.findLead}</p>
      {/* the grade has no form of its own: following the way to the birth form is its start (?next=grade: the form does not count it again) */}
      <Button href={`${links.form}${links.form.includes("?") ? "&" : "?"}next=grade`} block trailing="→" onClick={() => trackEn("tool_start", { tool: "saju_grade" })}>
        {c.find}
      </Button>
    </section>
  ) : null;

  if (!("chart" in result)) {
    return (
      <div className={s.view}>
        <p className={s.failed} role="alert">
          {c.failed}
        </p>
        {find}
      </div>
    );
  }

  return (
    <div className={s.view}>
      {/* the example's way to the form comes right under its card: the visitor's own birth is the next step */}
      <GradeResult chart={result.chart} kind={kind} year={year} thisYear={thisYear} onYear={pickYear} afterCard={kind === "example" ? find : null} links={links} site={site} />
      <p className={s.notice}>{GRADE_NOTICE_EN}</p>
    </div>
  );
}

function GradeResult({
  chart, kind, year, thisYear, onYear, afterCard, links, site,
}: { chart: SajuChart; kind: Kind; year: number; thisYear: number; onYear: (y: number) => void; afterCard: ReactNode; links: GradeLinks; site: string }) {
  const gc = useMemo(() => gradeChartOf(chart), [chart]);
  const chips = useMemo(() => gradeChips(gc, thisYear), [gc, thisYear]);
  const shown = chips.find((chip) => chip.year === year) ?? chips[0]!;
  const observations = gradeObservationsEn(gc, shown.year);
  const boundary = boundaryFacts(chart, shown.year);
  return (
    <>
      <EnGradeCard year={shown.year} grade={shown.grade} thisYear={shown.year === thisYear} tag={kind === "example" ? c.example : undefined} />
      {kind === "example" ? <p className={s.exampleNote}>{EXAMPLE_NOTE}</p> : null}
      <p className={s.fixed}>{GRADE_FIXED_LINE_EN}</p>
      {afterCard}

      <div className={s.chips} role="group" aria-label={c.chips}>
        {chips.map((chip) => (
          <button key={chip.year} type="button" className={s.chip} aria-pressed={chip.year === shown.year} aria-label={tEn(c.chipLabel, { year: String(chip.year), grade: chip.grade })} onClick={() => onYear(chip.year)}>
            <span className={s.chipYear}>{chip.year}</span>
            <span className={s.chipGz}>{chip.gz}</span>
            <span className={s.chipGrade}>{chip.grade}</span>
          </button>
        ))}
      </div>

      <section className={s.block} aria-labelledby="grade-why-title">
        <h2 id="grade-why-title" className={s.blockTitle}>
          {c.whyTitle}
        </h2>
        <ul className={s.observations}>
          {observations.map((line) => (
            <li key={line}>{line}</li>
          ))}
          <li className={s.next}>{nextBrightLineEn(nextBrightFacts(gc, shown.year, chips.at(-1)!.year))}</li>
        </ul>
        {boundary ? <p className={s.boundary}>{boundaryMessageEn(boundary)}</p> : null}
      </section>

      {kind === "own" ? <EnGradeShare year={shown.year} grade={shown.grade} thisYear={shown.year === thisYear} site={site} /> : null}
      <HowItWorks gc={gc} year={shown.year} rules={links.rules} />
    </>
  );
}

/** How is the grade worked out? The rule in short; the top % is loaded (the rank table, a dynamic import) only when opened. */
function HowItWorks({ gc, year, rules }: { gc: GradeChart; year: number; rules: string }) {
  const h = c.how;
  const [open, setOpen] = useState(false);
  const [percentile, setPercentile] = useState<{ key: string; value: string | null } | null>(null);
  const key = `${gc.stems.join("")}${gc.branches.join("")}-${year}`;
  useEffect(() => {
    if (!open || percentile?.key === key) return;
    let live = true;
    percentileFacts(gc, year).then(
      (facts) => live && setPercentile({ key, value: percentileTextEn(facts) }),
      () => live && setPercentile({ key, value: null }),
    );
    return () => {
      live = false;
    };
  }, [open, key, gc, year, percentile?.key]);
  const current = percentile?.key === key ? percentile : null;
  return (
    <details className={s.how} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={s.howSummary}>{h.summary}</summary>
      <div className={s.howBody}>
        <p>{h.rule}</p>
        <p>{h.mix}</p>
        <p aria-live="polite">{current ? (current.value ?? h.failed) : open ? h.loading : ""}</p>
        <p>{tEn(h.version, { id: SAJU_GRADE_RULE.id, date: SAJU_GRADE_RULE.date })}</p>
        <p>
          <Link href={rules} className={s.howLink}>
            {h.all}
          </Link>
        </p>
      </div>
    </details>
  );
}
