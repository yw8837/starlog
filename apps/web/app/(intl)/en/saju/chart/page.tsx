import type { Metadata } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnPricingCta } from "@/components/pay/EnPricingCta";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { formatMessage, type MessageValues } from "@/lib/i18n/format";
import enChart from "@/lib/i18n/messages/en/chart.json";
import enChartScreen from "@/lib/i18n/messages/en/chartScreen.json";
import { hrefIn } from "@/lib/i18n/scope";
import { lookup, type Leaves } from "@/lib/i18n/shape";
import { NOINDEX } from "@/lib/seoMeta";
import { ChartOnlyView, type ChartScreenCopy } from "./ChartOnlyView";
import s from "./chartScreen.module.css";

/**
 * The lock through next/dynamic: its styles still arrive with this page (prerendered, in an English-only chunk), but the CSS
 * chunking no longer counts them on this route; a plain import moved the chart screen's rules inside the shared chunk the
 * Korean pages load (the Stage 8 gate's Korean HTML diff, measured 2026-12-13).
 */
const EnLock = dynamic(() => import("@/components/pay/EnLock").then((m) => m.EnLock));

const PATH = "/saju/chart";
/** The copy, handed to the view as props with chart.json until the namespaces are registered (a client file may not import them). */
const COPY: ChartScreenCopy = enChartScreen;
const t = (key: Leaves<ChartScreenCopy>, values?: MessageValues) => formatMessage(lookup(COPY, key) ?? key, values, "en");

/** A personal chart stays out of search, as the Korean one does (spec section 10). */
export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: t("meta.title", { title: t("title") }), robots: NOINDEX };
}

/**
 * The English chart (plan 2026-12-02 5.3), app/(ko)/saju/chart/page.tsx in English: the chart alone (ChartOnlyView), with a
 * back link to the English form and the English footer (its 한국어 link opens /saju/chart). The guard first, like every page here.
 */
export default function EnSajuChartPage() {
  assertEnglishRouted();
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={11} />
      <main className={`page-col ${s.screen}`}>
        <header className={s.top}>
          <Link href={hrefIn("en", "/saju/new")} className={s.back} aria-label={t("back")}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M15 5.5 8.5 12l6.5 6.5" />
            </svg>
          </Link>
        </header>
        {/* the pricing CTA under the visitor's own chart only (ChartOnlyView), never under the example */}
        <ChartOnlyView copy={COPY} chart={enChart} pricing={<EnPricingCta tool="saju_chart" />} />
        <EnLock spot="chart" path={PATH} />
      </main>
      <EnFooter path={PATH} />
    </div>
  );
}
