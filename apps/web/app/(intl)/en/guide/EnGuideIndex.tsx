import type { Metadata } from "next";
import Link from "next/link";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { GUIDE_ARTICLES_EN_OUT, articlesInEn, guideArticlePathEn, newestUpdateEn, recentlyReviewedEn } from "@/lib/guideEn";
import { guideEnBreadcrumbJsonLd, guideEnIndexCrumbs, guideEnItemListJsonLd, guideEnJsonLdScript, guideEnMetadata } from "@/lib/guideEnSeo";
import { GUIDE_ABOUT_PATH, GUIDE_CATEGORIES, guideIndexPath, lastReviewed, type GuideCategory } from "@/lib/guideMeta";
import { unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { formatIsoDate } from "@/lib/i18n/isoDate";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { GuideThumb } from "../../../(ko)/guide/GuideThumb";
import s from "../../../(ko)/guide/guide.module.css";
import { guideNames } from "./names";

/** How many articles "Recently updated" lists. */
const RECENT_COUNT = 5;

/**
 * A tab's metadata (its own canonical: the guide's home /en/guide shows the tarot tab and names that tab's address as its
 * canonical, so the two do not compete). The English 404's title and noindex in a build that does not route English.
 */
export function guideEnIndexMetadata(category: GuideCategory): Metadata {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "guide");
  const copy = category === "tarot" ? { title: t("hub.tarot.metaTitle"), description: t("hub.tarot.description") } : { title: t("hub.saju.metaTitle"), description: t("hub.saju.description") };
  return guideEnMetadata({ ...copy, path: guideIndexPath(category), siteName: guideNames().site });
}

function Arrow() {
  return (
    <span className={s.itemArrow} aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <path d="M9 5.5 15.5 12 9 18.5" />
      </svg>
    </span>
  );
}

/**
 * An English guide tab (app/(ko)/guide/GuideIndex.tsx in English): a hero, the guide's introduction, the tabs, the tab's
 * article cards and the recently updated ones. No host character and no "free tools" list: those are Korean-app screens.
 */
export function EnGuideIndex({ category }: { category: GuideCategory }) {
  const t = getT("en", "guide");
  const names = guideNames();
  const copy =
    category === "tarot"
      ? { title: t("hub.tarot.title"), line1: t("hub.tarot.heroLine1"), line2: t("hub.tarot.heroLine2"), description: t("hub.tarot.description"), sub: t("hub.tarot.sub") }
      : { title: t("hub.saju.title"), line1: t("hub.saju.heroLine1"), line2: t("hub.saju.heroLine2"), description: t("hub.saju.description"), sub: t("hub.saju.sub") };
  const list = articlesInEn(category);
  const newest = newestUpdateEn();
  const crumbs = guideEnIndexCrumbs(category, { site: names.site, tabGuide: copy.title });
  const tabLabel = (tab: GuideCategory) => t(`tab.${tab}`);
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky fixed seed={41} />
      <EnTabBar path={guideIndexPath(category)} />
      <main className="page-col page-wide">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideEnJsonLdScript(guideEnBreadcrumbJsonLd(crumbs)) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideEnJsonLdScript(guideEnItemListJsonLd(copy.title, category, list)) }} />
        <div className={s.index}>
          <header className={s.hero}>
            <div className={s.heroText}>
              <p className={s.heroEyebrow}>{t("hub.eyebrow")}</p>
              <h1 className={s.heroTitle}>
                <span className={s.heroLine}>{copy.line1}</span> <span className={s.heroLine}>{copy.line2}</span>
              </h1>
              <p className={s.heroLead}>{copy.description}</p>
            </div>
          </header>

          <section className={s.intro} aria-labelledby="hub-intro-title">
            <h2 id="hub-intro-title" className={s.introTitle}>
              {t("hub.introTitle")}
            </h2>
            <p className={s.introText}>{t("hub.intro")}</p>
            <p className={s.introMeta}>
              {t("hub.count", { tarot: articlesInEn("tarot").length, saju: articlesInEn("saju").length })}
              {newest ? (
                <>
                  {` · ${t("hub.updated")} `}
                  <time dateTime={newest}>{formatIsoDate("en", newest)}</time>
                </>
              ) : null}
              {" · "}
              <Link href={hrefIn("en", GUIDE_ABOUT_PATH)} className={s.sourcesLink}>
                {t("hub.aboutLink")}
              </Link>
            </p>
          </section>

          <nav className={s.tabs} aria-label={t("hub.tabsLabel")}>
            {GUIDE_CATEGORIES.map((tab) => {
              const current = tab === category;
              return (
                <Link key={tab} href={hrefIn("en", guideIndexPath(tab))} className={current ? `${s.tab} ${s.tabCurrent}` : s.tab} aria-current={current ? "page" : undefined}>
                  <span className={s.dot} data-tone={tab} aria-hidden="true" />
                  {tabLabel(tab)}
                </Link>
              );
            })}
          </nav>

          <section className={s.group} aria-labelledby="guide-group-title">
            <div className={s.groupHead}>
              <h2 id="guide-group-title" className={s.groupTitle}>
                <span className={s.dot} data-tone={category} aria-hidden="true" />
                {copy.title}
              </h2>
              <p className={s.groupSub}>{copy.sub}</p>
            </div>
            {list.length ? (
              <ul className={s.list}>
                {list.map((article, i) => (
                  <li key={article.slug}>
                    <Link href={hrefIn("en", guideArticlePathEn(article))} className={s.item}>
                      <GuideThumb article={article} eager={i < 2} />
                      <span className={s.itemText}>
                        <span className={s.itemTitle}>{article.title}</span>
                        <span className={s.itemDesc}>{article.description}</span>
                      </span>
                      <Arrow />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.groupSub}>{t("hub.empty")}</p>
            )}
          </section>

          {GUIDE_ARTICLES_EN_OUT.length ? (
            <section className={s.group} aria-labelledby="hub-recent-title">
              <div className={s.groupHead}>
                <h2 id="hub-recent-title" className={s.groupTitle}>
                  {t("hub.recentTitle")}
                </h2>
                <p className={s.groupSub}>{t("hub.recentSub")}</p>
              </div>
              <ul className={s.list}>
                {recentlyReviewedEn(RECENT_COUNT).map((article) => {
                  const reviewed = lastReviewed(article);
                  return (
                    <li key={article.slug}>
                      <Link href={hrefIn("en", guideArticlePathEn(article))} className={`${s.item} ${s.itemCompact}`}>
                        <GuideThumb article={article} />
                        <span className={s.itemText}>
                          <span className={s.itemTitle}>{article.title}</span>
                          <span className={s.itemDesc}>
                            {`${tabLabel(article.category)}`}
                            {reviewed ? (
                              <>
                                {" · "}
                                <time dateTime={reviewed}>{formatIsoDate("en", reviewed)}</time>
                                {` · ${t("hub.updatedOn")}`}
                              </>
                            ) : null}
                          </span>
                        </span>
                        <Arrow />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </main>
      <EnFooter path={guideIndexPath(category)} />
    </div>
  );
}
