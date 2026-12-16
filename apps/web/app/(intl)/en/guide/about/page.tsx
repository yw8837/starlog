import type { Metadata } from "next";
import Link from "next/link";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { Paper } from "@/components/tarot/Paper";
import { Stepper } from "@/components/tarot/Stepper";
import { SITE } from "@/lib/config";
import { articlesInEn } from "@/lib/guideEn";
import { guideEnAboutCrumbs, guideEnBreadcrumbJsonLd, guideEnJsonLdScript, guideEnMetadata } from "@/lib/guideEnSeo";
import { GUIDE_ABOUT_PATH, GUIDE_CATEGORIES, guideIndexPath } from "@/lib/guideMeta";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import s from "../../../../(ko)/guide/guide.module.css";
import { EnGuideBlocks } from "../EnGuideBlocks";
import { EnBreadcrumbs, referencesEn } from "../EnGuideEvidence";
import { guideNames } from "../names";

/** The English 404's title and noindex in a build that does not route English; else the page's own. No static `metadata` (lib/i18n/enRouted.test.ts). */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "guide");
  return guideEnMetadata({ title: t("about.title"), description: t("about.metaDescription"), path: GUIDE_ABOUT_PATH, siteName: guideNames().site });
}

/**
 * About this guide and our editorial policy (app/(ko)/guide/about/page.tsx in English): what the guide is, who makes it,
 * the editor (#editor, where the Article JSON-LD's author points), how an article is written, when it is updated, how to read
 * tarot and Saju, how to report a mistake (#contact) and the sources. Facts only: the editor's registered name and title,
 * no credentials, no review marks. Where to write: the English contact page once it is in the scope, else the footer's
 * support address (SITE.business.email). No ads.
 */
export default function EnGuideAboutPage() {
  assertEnglishRouted();
  const t = getT("en", "guide");
  const names = guideNames();
  const crumbs = guideEnAboutCrumbs({ site: names.site, guide: names.guide, title: t("about.title") });
  const contact = inScope("en", "/contact");
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky fixed seed={41} moon={false} />
      <EnTabBar path={GUIDE_ABOUT_PATH} />
      <main className="page-col page-wide">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideEnJsonLdScript(guideEnBreadcrumbJsonLd(crumbs)) }} />
        <article className={s.article}>
          <Stepper label={t("stepper.label")} backHref={hrefIn("en", "/guide")} backLabel={t("stepper.back")} />

          <header className={s.head}>
            <EnBreadcrumbs crumbs={crumbs} />
            <h1 className={s.title}>{t("about.title")}</h1>
            <p className={s.lead}>{t("about.lead")}</p>
          </header>

          <Paper className={s.body}>
            <section className={s.section} aria-labelledby="what-title">
              <h2 id="what-title" className={s.sectionTitle}>
                {t("about.what.title")}
              </h2>
              <p className={s.prose}>{t("about.what.body")}</p>
              <EnGuideBlocks
                id="what"
                blocks={[
                  {
                    kind: "list",
                    items: [t("about.what.tarot", { count: articlesInEn("tarot").length }), t("about.what.saju", { count: articlesInEn("saju").length })],
                  },
                ]}
              />
            </section>

            <section className={s.section} aria-labelledby="who-title">
              <h2 id="who-title" className={s.sectionTitle}>
                {t("about.who.title")}
              </h2>
              <p className={s.prose}>{t("about.who.body", { org: names.org })}</p>
            </section>

            {/* The Article JSON-LD's author links here (#editor). Facts only: the registered name and title, no credentials. */}
            <section id="editor" className={s.section} aria-labelledby="editor-title">
              <h2 id="editor-title" className={s.sectionTitle}>
                {t("about.editorSection.title")}
              </h2>
              <p className={s.prose}>
                <span lang="ko" data-i18n-allow="ko">
                  {SITE.business.ceo.trim()}
                </span>
                {` (${names.editorTitle}) ${t("about.editorSection.p1")}`}
              </p>
              <p className={s.prose}>{t("about.editorSection.p2")}</p>
            </section>

            <section className={s.section} aria-labelledby="how-title">
              <h2 id="how-title" className={s.sectionTitle}>
                {t("about.how.title")}
              </h2>
              <p className={s.prose}>{t("about.how.p")}</p>
              <EnGuideBlocks id="how" blocks={[{ kind: "list", items: [t("about.how.l1"), t("about.how.l2"), t("about.how.l3"), t("about.how.l4")] }]} />
            </section>

            <section className={s.section} aria-labelledby="review-title">
              <h2 id="review-title" className={s.sectionTitle}>
                {t("about.review.title")}
              </h2>
              <p className={s.prose}>{t("about.review.p")}</p>
            </section>

            <section className={s.section} aria-labelledby="disclaimer-title">
              <h2 id="disclaimer-title" className={s.sectionTitle}>
                {t("about.disclaimer.title")}
              </h2>
              <p className={s.prose}>{t("about.disclaimer.p")}</p>
              <EnGuideBlocks id="disclaimer" blocks={[{ kind: "callout", tone: "caution", title: t("about.disclaimer.calloutTitle"), text: t("about.disclaimer.callout") }]} />
            </section>

            <section id="contact" className={s.section} aria-labelledby="contact-title">
              <h2 id="contact-title" className={s.sectionTitle}>
                {t("about.contact.title")}
              </h2>
              <p className={s.prose}>{t("about.contact.p")}</p>
              {contact ? (
                <p className={s.prose}>
                  {`${t("about.contact.more")} `}
                  <Link href={hrefIn("en", "/contact")} className={s.paperLink}>
                    {t("about.contact.link")}
                  </Link>
                  .
                </p>
              ) : (
                <p className={s.prose}>
                  {`${t("about.contact.mail")} `}
                  <a href={`mailto:${SITE.business.email}`} className={s.paperLink}>
                    {SITE.business.email}
                  </a>
                  .
                </p>
              )}
            </section>

            <section className={s.section} aria-labelledby="sources-title">
              <h2 id="sources-title" className={s.sectionTitle}>
                {t("about.sources.title")}
              </h2>
              <p className={s.prose}>{t("about.sources.p")}</p>
              {GUIDE_CATEGORIES.map((category) => (
                <div key={category}>
                  <h3 className={s.paperSub}>{category === "tarot" ? t("about.sources.tarot") : t("about.sources.saju")}</h3>
                  <EnGuideBlocks id={`sources-${category}`} blocks={[{ kind: "list", items: referencesEn(category, t).map((row) => `${row.title}: ${row.note}`) }]} />
                </div>
              ))}
            </section>
          </Paper>

          <nav className={s.more} aria-labelledby="about-more-title">
            <h2 id="about-more-title" className={s.moreTitle}>
              {t("about.more.title")}
            </h2>
            <ul className={s.list}>
              {GUIDE_CATEGORIES.map((category) => (
                <li key={category}>
                  <Link href={hrefIn("en", guideIndexPath(category))} className={`${s.item} ${s.itemCompact} ${s.itemPlain}`}>
                    <span className={s.itemText}>
                      <span className={s.itemTitle}>{category === "tarot" ? t("about.more.tarot") : t("about.more.saju")}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </article>
      </main>
      <EnFooter path={GUIDE_ABOUT_PATH} />
    </div>
  );
}
