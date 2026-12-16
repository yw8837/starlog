import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { publicLocales } from "@/lib/i18n/locales";
import { enAlternates } from "@/lib/i18n/enAlternates";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { gradeSlug, gradeStaticSlugs, parseGradeSlug } from "@/lib/sajuGrade";
import { GRADE_FIXED_LINE_EN, GRADE_NICKNAME_EN, GRADE_NOTICE_EN, yearNameEn } from "@/lib/sajuGrade.en";
import { NOINDEX } from "@/lib/seoMeta";
import { BackLink } from "../BackLink";
import { GRADE_SCREEN_EN, tEn } from "../gradeCopy.en";
import s from "../grade.en.module.css";
import { EnGradeVisitor, EnSharedGradeCard } from "./EnGradeVisitor";

/**
 * The ten chips' years from the build are built ahead (the same 40 as the Korean page); any other year of GRADE_YEARS
 * (2026–2085), and a built copy that cannot be read, renders on demand. Anything parseGradeSlug refuses is the English 404.
 */
export const dynamicParams = true;

export function generateStaticParams() {
  return gradeStaticSlugs().map((slug) => ({ slug }));
}

const c = GRADE_SCREEN_EN.shared;

/** The English 404's title (../../../not-found.tsx), for an address that is no card. */
function notFoundMetadata(): Metadata {
  const t = getT("en", "common");
  return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
}

/**
 * The card's own title, description, canonical and preview (/api/og/saju-grade/<slug>?lang=en: its year and grade, never the
 * site's picture). Robots: the layout's noindex while English is a preview; once English is public, noindex but followed, as
 * the Korean shared cards are (a metadata `robots` replaces the layout's, so it is set only then).
 */
export async function generateMetadata({ params }: PageProps<"/en/saju/grade/[slug]">): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const card = parseGradeSlug((await params).slug);
  if (!card) return notFoundMetadata();
  const slug = gradeSlug(card.year, card.grade);
  const path = hrefIn("en", `/saju/grade/${slug}`);
  const values = { year: yearNameEn(card.year), grade: card.grade, nickname: GRADE_NICKNAME_EN[card.grade], site: getT("en", "common")("site.name") };
  const image = { url: `/api/og/saju-grade/${slug}?lang=en`, width: 1200, height: 630, alt: tEn(c.imageAlt, values) };
  return {
    title: tEn(c.metaTitle, values),
    description: tEn(c.metaDescription, values),
    alternates: enAlternates(`/saju/grade/${slug}`),
    openGraph: { type: "website", url: path, siteName: values.site, images: [image] },
    ...(publicLocales().includes("en") ? { robots: { index: false, follow: true } } : {}),
  };
}

/**
 * A shared grade card in English (app/(ko)/saju/grade/[slug]/page.tsx in English): the same for whoever opens it, knowing
 * only the year and the grade in its address. The visitor finds their own (EnGradeVisitor) from the birth saved on this
 * device, or through the English form. The guard first, like every page here.
 */
export default async function EnSharedGradePage({ params }: PageProps<"/en/saju/grade/[slug]">) {
  assertEnglishRouted();
  const card = parseGradeSlug((await params).slug);
  if (!card) notFound();
  const rules = hrefIn("en", "/saju/grade/how");
  const links = { grade: hrefIn("en", "/saju/grade"), form: inScope("en", "/saju/new") ? hrefIn("en", "/saju/new") : null };
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={28} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href={links.grade} label={c.back} />
        <header className={s.intro}>
          <h1 className={s.title}>{c.title}</h1>
          <p className={s.lead}>{c.lead}</p>
        </header>
        <EnSharedGradeCard year={card.year} grade={card.grade} />
        <p className={s.fixed}>{GRADE_FIXED_LINE_EN}</p>
        <EnGradeVisitor year={card.year} grade={card.grade} links={links} />
        <p className={s.notice}>
          {GRADE_NOTICE_EN}{" "}
          <Link href={rules} className={s.howLink}>
            {c.rules}
          </Link>
        </p>
      </main>
      <EnFooter path={`/saju/grade/${gradeSlug(card.year, card.grade)}`} />
    </div>
  );
}
