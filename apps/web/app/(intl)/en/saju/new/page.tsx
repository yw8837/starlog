import type { Metadata } from "next";
import Link from "next/link";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import enSajuForm from "@/lib/i18n/messages/en/sajuForm.json";
import { enAlternates } from "@/lib/i18n/enAlternates";
import { hrefIn } from "@/lib/i18n/scope";
import { EnSajuForm } from "./EnSajuForm";
import { copyT, type SajuFormCopy } from "./sajuFormCopy";
import s from "./sajuNew.module.css";

const PATH = "/saju/new";
/** The English copy, held to the Korean file's keys; handed to the form as a prop until the namespace is registered. */
const COPY: SajuFormCopy = enSajuForm satisfies SajuFormCopy;
const t = copyT(COPY);

/** Robots are the layout's: noindex while English is a preview. */
export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: t("meta.title", { title: t("title") }), description: t("meta.description"), alternates: enAlternates(PATH) };
}

/**
 * The English Four Pillars (Saju) input (plan 2026-12-02 5.1), app/(ko)/saju/new/page.tsx in English: the form alone, with
 * no topic step, characters or guide, a back link home and the English footer (its 한국어 link opens /saju/new). The form
 * opens /en/saju/chart. The guard first, like every page here.
 */
export default function EnSajuNewPage() {
  assertEnglishRouted();
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={11} />
      <main className={`page-col ${s.screen}`}>
        <header className={s.top}>
          <Link href={hrefIn("en", "/")} className={s.back} aria-label={t("back")}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M15 5.5 8.5 12l6.5 6.5" />
            </svg>
          </Link>
        </header>
        <div className={s.intro}>
          <h1 className={s.heading}>
            <span className={s.title}>{t("title")}</span> <span className={s.sub}>{t("sub")}</span>
          </h1>
          <p className={s.lead}>{t("lead")}</p>
        </div>
        <EnSajuForm copy={COPY} />
      </main>
      <EnFooter path={PATH} />
    </div>
  );
}
