import type { Metadata } from "next";
import Link from "next/link";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnLock } from "@/components/pay/EnLock";
import { EnPricingCta } from "@/components/pay/EnPricingCta";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { enAlternates } from "@/lib/i18n/enAlternates";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { BackLink } from "./BackLink";
import { EnGradeView } from "./EnGradeView";
import { GRADE_SCREEN_EN } from "./gradeCopy.en";
import s from "./grade.en.module.css";

const PATH = "/saju/grade";
const c = GRADE_SCREEN_EN.page;

/** Robots are the layout's: noindex while English is a preview. The site's picture, as on the Korean page. */
export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: c.metaTitle, description: c.metaDescription, alternates: enAlternates(PATH) };
}

/**
 * This year's Four Pillars grade in English (plan 2026-12-02 5.5), app/(ko)/saju/grade/page.tsx in English: the card is
 * computed in the browser (EnGradeView); the server's HTML is the title, the lead and the link to the rule page. The way to
 * the English form shows once /saju/new is an English page. The guard first, like every page here.
 */
export default function EnGradePage() {
  assertEnglishRouted();
  const rules = hrefIn("en", `${PATH}/how`);
  const links = { rules, form: inScope("en", "/saju/new") ? hrefIn("en", "/saju/new") : null };
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={26} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href={hrefIn("en", "/")} label={c.back} />
        <header className={s.intro}>
          <h1 className={s.title}>{c.title}</h1>
          <p className={s.lead}>
            {c.lead} · <Link href={rules}>{c.rules}</Link>
          </p>
        </header>
        <EnGradeView links={links} site={getT("en", "common")("site.name")} />
        <EnLock spot="grade" path={PATH} />
        <EnPricingCta tool="saju_grade" />
      </main>
      <EnFooter path={PATH} />
    </div>
  );
}
