import Link from "next/link";
import { SITE } from "@/lib/config";
import type { Crumb } from "@/lib/guideEnSeo";
import { GUIDE_ABOUT_PATH, lastReviewed, type GuideArticle, type GuideCategory } from "@/lib/guideMeta";
import { formatIsoDate } from "@/lib/i18n/isoDate";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import type { Translate } from "@/lib/i18n/translate";
import s from "../../../(ko)/guide/guide.module.css";

/**
 * The trust elements of an English guide article (app/(ko)/guide/GuideEvidence.tsx for English, built from facts that
 * exist: the editor's registered name and English title, how the article was made, its two dates, the sources its category
 * rests on, and where to report a mistake). No credentials and no review mark: lib/guideReview.ts GUIDE_REVIEWS is empty,
 * and the English pages do not read it. The Korean file keeps its Korean words; it must not import English copy.
 */

type Guide = Translate<"guide">;

/** The registered name carries Hangul: marked as the registration's own words, as the footer's business block is. */
function EditorName() {
  return (
    <span lang="ko" data-i18n-allow="ko">
      {SITE.business.ceo.trim()}
    </span>
  );
}

/** 만든 방법 of an article: its own (the English articles may carry `madeHow`), else the line for its category. */
export function madeHowEn(article: GuideArticle, t: Guide): { short: string; long: string } {
  if (article.madeHow) return article.madeHow;
  return article.category === "tarot" ? { short: t("madeHow.tarot.short"), long: t("madeHow.tarot.long") } : { short: t("madeHow.saju.short"), long: t("madeHow.saju.long") };
}

/** The sources a category's English articles cite, in the evidence page's order (lib/evidence.ts guideReferences, in English): for tarot only Waite's book and the 1909 deck, which the articles quote and describe. */
export function referencesEn(category: GuideCategory, t: Guide): Array<{ title: string; note: string; href?: string }> {
  if (category === "tarot") {
    return [
      { title: t("refs.tarot.waite.title"), note: t("refs.tarot.waite.note") },
      { title: t("refs.tarot.rws.title"), note: t("refs.tarot.rws.note") },
    ];
  }
  return [
    { title: t("refs.saju.engine.title"), note: t("refs.saju.engine.note") },
    { title: t("refs.saju.kasi.title"), note: t("refs.saju.kasi.note") },
    { title: t("refs.saju.jpl.title"), note: t("refs.saju.jpl.note") },
    { title: t("refs.saju.sofa.title"), note: t("refs.saju.sofa.note") },
    { title: t("refs.saju.time.title"), note: t("refs.saju.time.note") },
    { title: t("refs.saju.osm.title"), note: t("refs.saju.osm.note"), href: "https://www.openstreetmap.org/copyright" },
  ];
}

/** The trail above the title: the very crumbs the BreadcrumbList JSON-LD carries, each a link but the page itself. */
export function EnBreadcrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  const t = getT("en", "guide");
  const last = crumbs.length - 1;
  return (
    <nav className={s.crumbs} aria-label={t("crumbs.label")}>
      <ol className={s.crumbList}>
        {crumbs.map((crumb, i) =>
          i < last ? (
            <li key={crumb.path} className={s.crumb}>
              <Link href={hrefIn("en", crumb.path)} className={s.crumbLink}>
                {crumb.name}
              </Link>
            </li>
          ) : (
            <li key={crumb.path} className={s.crumb} aria-current="page">
              {crumb.name}
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

/** Under the title: how it was made, the editor, the two dates and the editorial policy. */
export function EnGuideByline({ article }: { article: GuideArticle }) {
  const t = getT("en", "guide");
  const { published } = article;
  const changed = lastReviewed(article);
  return (
    <p className={s.dates}>
      {`${t("byline.made")} ${madeHowEn(article, t).short} · ${t("byline.editor")} `}
      <EditorName />
      {` (${t("editor.title")})`}
      {published ? (
        <>
          {` · ${t("byline.first")} `}
          <time dateTime={published}>{formatIsoDate("en", published)}</time>
        </>
      ) : null}
      {changed ? (
        <>
          {` · ${t("byline.updated")} `}
          <time dateTime={changed}>{formatIsoDate("en", changed)}</time>
        </>
      ) : null}
      {" · "}
      <Link href={hrefIn("en", GUIDE_ABOUT_PATH)} className={s.sourcesLink}>
        {t("byline.policy")}
      </Link>
    </p>
  );
}

/**
 * About this article, after the body (the ad never sits inside it): editor, how it was made, the two dates, the sources its
 * category rests on, where to report a mistake (the English contact page once it is in the scope, else the footer's support address) and the editorial policy.
 */
export function EnGuideTrustBox({ article }: { article: GuideArticle }) {
  const t = getT("en", "guide");
  const { published } = article;
  const changed = lastReviewed(article);
  const contact = inScope("en", "/contact");
  return (
    <section className={s.trust} aria-labelledby="trust-title">
      <h2 id="trust-title" className={s.trustTitle}>
        {t("trust.title")}
      </h2>
      <dl className={s.trustFacts}>
        <div className={s.trustRow}>
          <dt>{t("trust.editor")}</dt>
          <dd>
            <EditorName />
            {` (${t("editor.title")})`}
          </dd>
        </div>
        <div className={s.trustRow}>
          <dt>{t("trust.made")}</dt>
          <dd>{madeHowEn(article, t).long}</dd>
        </div>
        {published ? (
          <div className={s.trustRow}>
            <dt>{t("trust.first")}</dt>
            <dd>
              <time dateTime={published}>{formatIsoDate("en", published)}</time>
            </dd>
          </div>
        ) : null}
        {changed ? (
          <div className={s.trustRow}>
            <dt>{t("trust.updated")}</dt>
            <dd>
              <time dateTime={changed}>{formatIsoDate("en", changed)}</time>
            </dd>
          </div>
        ) : null}
      </dl>
      <h3 className={s.trustSub}>{t("trust.refs")}</h3>
      <ul className={s.trustList}>
        {referencesEn(article.category, t).map((row) => (
          <li key={row.title}>
            {row.href ? (
              <a href={row.href} className={s.sourcesLink}>
                {row.title}
              </a>
            ) : (
              <span className={s.trustSource}>{row.title}</span>
            )}{" "}
            <span className={s.trustNote}>{row.note}</span>
          </li>
        ))}
      </ul>
      {contact ? (
        <p className={s.trustNote}>
          {`${t("trust.report")} `}
          <Link href={hrefIn("en", "/contact")} className={s.sourcesLink}>
            {t("trust.contact")}
          </Link>
        </p>
      ) : (
        <p className={s.trustNote}>
          {`${t("trust.reportMail")} `}
          <a href={`mailto:${SITE.business.email}`} className={s.sourcesLink}>
            {SITE.business.email}
          </a>
        </p>
      )}
      <p className={s.trustNote}>
        <Link href={hrefIn("en", GUIDE_ABOUT_PATH)} className={s.sourcesLink}>
          {t("trust.policy")}
        </Link>
      </p>
    </section>
  );
}
