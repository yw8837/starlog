"use client";

import { computeChart } from "@starlog/core";
import Link from "next/link";
import { useEffect, useMemo, type ReactNode } from "react";
import { ChartPanel } from "@/components/saju/ChartPanel";
import type { ChartResult } from "@/components/saju/useSajuChart";
import { Button } from "@/components/ui/Button";
import { DotLine } from "@/components/ui/DotLine";
import { resultEntryEn, trackEnWhenReady } from "@/lib/analytics.en";
import { INTL_PLACES, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { formatMessage, type MessageValues } from "@/lib/i18n/format";
import type enChart from "@/lib/i18n/messages/en/chart.json";
import type enChartScreen from "@/lib/i18n/messages/en/chartScreen.json";
import { hrefIn } from "@/lib/i18n/scope";
import { lookup, type Leaves } from "@/lib/i18n/shape";
import { makeEnChartText, type ChartT } from "@/lib/saju/chartText.en";
import { DEFAULT_SAJU_FORM, describeSajuError, type SajuForm } from "@/lib/sajuForm";
import { enSajuProfileStore } from "../new/enSajuProfile";
import s from "./chartScreen.module.css";

export type ChartScreenCopy = typeof enChartScreen;
export type ChartCatalog = typeof enChart;
type ChartScreenKey = Leaves<ChartScreenCopy>;

const pad = (n: number) => String(n).padStart(2, "0");
const SOLAR_DATE = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** The chart for a birth form, worked out with the English form's places (toSajuInputIntl: a place abroad has its longitude). */
function chartOf(form: SajuForm): ChartResult {
  try {
    return { chart: computeChart(toSajuInputIntl(form)) };
  } catch (error) {
    // ChartPanel's English text words the refusal by its field, never by this Korean message.
    return { error: describeSajuError(error) };
  }
}

/** The birthplace's English name from the form's id; a Korean place the English form does not list has none (not the Korean label). */
const placeLabelOf = (placeId: string): string | null => INTL_PLACES.find((place) => place.id === placeId)?.label ?? null;

/**
 * /en/saju/chart (plan 2026-12-02 5.3): the saved birth profile (or, with nothing saved, the example input labelled as
 * such, with the way to the English form) worked out here in the browser and shown by ChartPanel in English. Only the
 * chart: no teaser, topics, unlock, share or report, and none of the Korean-only chips. Its own chart ends with the way
 * to this year's grade card (/en/saju/grade, which reads the same saved profile); GradeMini is Korean-only. Nothing
 * shows before the browser's profile is read, so no example flashes before the visitor's own chart.
 * `copy` and `chart` are messages/en/chartScreen.json and chart.json, handed over by the page: a client file may not
 * import an English catalog (lib/i18n/clientImports.test.ts). `pricing` (EnPricingCta, from the page) shows under the
 * visitor's own chart only, never under the example.
 */
export function ChartOnlyView({ copy, chart, pricing = null }: { copy: ChartScreenCopy; chart: ChartCatalog; pricing?: ReactNode }) {
  const profile = enSajuProfileStore.useValue();
  const ready = profile !== undefined;
  const saved = Boolean(profile);
  const form = profile ?? DEFAULT_SAJU_FORM;
  const placeLabel = placeLabelOf(form.placeId);
  const result = useMemo(() => (profile === undefined ? null : chartOf(profile ?? DEFAULT_SAJU_FORM)), [profile]);
  const text = useMemo(() => {
    const chartT: ChartT = (key, values) => formatMessage(lookup(chart, key) ?? key, values, "en");
    return makeEnChartText(chartT, { placeLabel });
  }, [chart, placeLabel]);
  const t = (key: ChartScreenKey, values?: MessageValues) => formatMessage(lookup(copy, key) ?? key, values, "en");
  const computed = result !== null && "chart" in result;
  // The visitor's own chart (not the example): one free_result_view as it shows (only with the visitor's consent).
  const own = saved && computed;
  useEffect(() => (own ? trackEnWhenReady("free_result_view", { tool: "saju_chart", entry: resultEntryEn("saju_chart") }) : undefined), [own]);

  /** "June 15, 1990 · 12:00 · Female · Singapore"; years and days as strings (formatMessage groups numbers). */
  const inputParts = (f: SajuForm): string[] => {
    let date = SOLAR_DATE.format(Date.UTC(f.year, f.month - 1, f.day));
    if (f.calendar === "lunar") {
      date = t("input.lunar", { year: String(f.year), month: String(f.month), day: String(f.day) });
      if (f.isLeapMonth) date = t("input.leap", { date });
      else if (f.leapMonthUnknown) date = t("input.leapUnknown", { date });
    }
    const time = f.timeKnown && f.hour !== null && f.minute !== null ? `${pad(f.hour)}:${pad(f.minute)}` : t("input.timeUnknown");
    return [date, time, t(f.gender === "male" ? "input.male" : "input.female"), ...(placeLabel ? [placeLabel] : [])];
  };

  return (
    <>
      <header className={s.head}>
        <p className={s.eyebrow}>{t("eyebrow")}</p>
        <h1 className={s.title}>{ready ? t(saved ? "title" : "example") : " "}</h1>
        <p className={s.input} data-input-line="">
          {ready ? <DotLine parts={inputParts(form)} /> : " "}
        </p>
      </header>
      <ChartPanel result={result} text={text} />
      {saved && computed ? (
        <Link href={hrefIn("en", "/saju/grade")} className={s.grade}>
          <span className={s.gradeText}>
            <span className={s.gradeTitle}>{t("grade.title")}</span>
            <span className={s.gradeBody}>{t("grade.body")}</span>
          </span>
          <span className={s.arrow} aria-hidden="true">
            →
          </span>
        </Link>
      ) : null}
      {ready && !saved && computed ? (
        <section className={s.cta} aria-labelledby="own-chart-title">
          <h2 id="own-chart-title" className={s.ctaTitle}>
            {t("own.title")}
          </h2>
          <p className={s.ctaText}>{t("own.text")}</p>
          <Button href={hrefIn("en", "/saju/new")} block trailing="→">
            {t("own.cta")}
          </Button>
        </section>
      ) : null}
      {own ? pricing : null}
    </>
  );
}
