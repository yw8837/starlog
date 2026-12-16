import { cardImage, getCard } from "@starlog/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Script from "next/script";
import { Fragment } from "react";
import { AdSlot } from "@/components/ads/AdSlot";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { Paper } from "@/components/tarot/Paper";
import { Stepper } from "@/components/tarot/Stepper";
import { TarotCard } from "@/components/tarot/TarotCard";
import { adsConfig, adsScriptSrc } from "@/lib/ads";
import { enAds } from "@/lib/enFlags";
import { GUIDE_ARTICLES_EN_OUT, adjacentArticlesEn, articlesInEn, findArticleEn, guideArticlePathEn, guideSectionTextEn } from "@/lib/guideEn";
import { guideEnArticleCrumbs, guideEnArticleJsonLd, guideEnBreadcrumbJsonLd, guideEnFaqJsonLd, guideEnJsonLdScript, guideEnMetadata } from "@/lib/guideEnSeo";
import { guideIndexPath, lastReviewed } from "@/lib/guideMeta";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { GuideThumb } from "../../../../(ko)/guide/GuideThumb";
import s from "../../../../(ko)/guide/guide.module.css";
import { EnGuideBlocks } from "../EnGuideBlocks";
import { EnBreadcrumbs, EnGuideByline, EnGuideTrustBox } from "../EnGuideEvidence";
import { EnGuideText } from "../EnGuideText";
import { guideNames } from "../names";

/**
 * Built ahead (generateStaticParams), and rendered on demand when the built copy cannot be read, as the Korean article
 * page (HKG, 2026-10-28). Any other address, and an article dated ahead (publishAt), is the English 404.
 */
export const dynamicParams = true;

/** The ad unit sits after this many sections of the body (the Korean article's rule). */
const SECTIONS_BEFORE_AD = 2;

/** An article gets the unit only with a body at least this long (its sections' text joined by line breaks): the Korean rule, AdSense wants real content on a screen with an ad. */
const MIN_AD_BODY_CHARS = 2500;

/** The articles out at build time; one dated ahead is not built and renders on request from its day. */
export function generateStaticParams() {
  return GUIDE_ARTICLES_EN_OUT.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: PageProps<"/en/guide/[slug]">): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const article = findArticleEn((await params).slug);
  const t = getT("en", "guide");
  const names = guideNames();
  if (!article) return { title: `${getT("en", "common")("notFound.title")} · ${names.site}`, robots: NOINDEX };
  const card = article.cardId ? getCard(article.cardId) : null;
  return guideEnMetadata({
    title: article.title,
    description: article.description,
    path: guideArticlePathEn(article),
    siteName: names.site,
    author: names.editorName,
    type: "article",
    publishedTime: article.published,
    modifiedTime: lastReviewed(article),
    // A card article leads with its card scan (all 600×1040), as its Article JSON-LD does.
    ...(card ? { image: { url: cardImage(card.id, "lg"), width: 600, height: 1040, alt: t("article.cardAlt", { card: card.names.en }) } } : {}),
  });
}

/**
 * An English guide article (app/(ko)/guide/[slug]/page.tsx in English): the 요약-first header with its byline, the card
 * scan, the sections on cream paper (the one ad unit after section 2 only with NEXT_PUBLIC_EN_ADS and a long enough body),
 * About this article, related reads and the tab's order. No app call-to-action and no paid-product row: those are Korean-app
 * links. The guard first, like every page here.
 */
export default async function EnGuideArticlePage({ params }: PageProps<"/en/guide/[slug]">) {
  assertEnglishRouted();
  const article = findArticleEn((await params).slug);
  if (!article) notFound();
  const t = getT("en", "guide");
  const names = guideNames();
  const card = article.cardId ? getCard(article.cardId) : null;
  const tab = t(`tab.${article.category}`);
  const tabGuide = t("tabTitle", { tab });
  const tabHref = hrefIn("en", guideIndexPath(article.category));
  const picked = (article.related ?? []).map((other) => findArticleEn(other)).filter((other) => other !== undefined);
  const others = picked.length ? picked : GUIDE_ARTICLES_EN_OUT.filter((other) => other.category === article.category && other.slug !== article.slug).slice(0, 4);
  const { prev, next } = adjacentArticlesEn(article);
  // The unit only when the flag is on and the publisher id is valid; the script never loads otherwise.
  const ads = enAds() ? adsConfig() : null;
  const substantial = article.sections.map(guideSectionTextEn).join("\n").length >= MIN_AD_BODY_CHARS;
  const adAt = ads?.guideSlot && substantial && article.sections.length > SECTIONS_BEFORE_AD ? SECTIONS_BEFORE_AD : null;
  const breaks = [...new Set([0, ...(adAt === null ? [] : [adAt])])].sort((a, b) => a - b);
  const crumbs = guideEnArticleCrumbs(article, { site: names.site, tabGuide });
  const faq = guideEnFaqJsonLd(article);
  const sections = (from: number, to: number) =>
    article.sections.slice(from, to).map((section, i) => (
      <section key={section.heading} className={s.section}>
        <h2 className={s.sectionTitle}>{section.heading}</h2>
        <p className={s.prose}>
          <EnGuideText text={section.body} />
        </p>
        {section.blocks ? <EnGuideBlocks blocks={section.blocks} id={`s${from + i + 1}`} /> : null}
      </section>
    ));

  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky fixed seed={41} moon={false} />
      <EnTabBar path={guideIndexPath(article.category)} />
      <main className="page-col page-wide">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideEnJsonLdScript(guideEnArticleJsonLd(article, names, tabGuide)) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideEnJsonLdScript(guideEnBreadcrumbJsonLd(crumbs)) }} />
        {faq ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideEnJsonLdScript(faq) }} /> : null}
        <article className={s.article}>
          <Stepper label={tabGuide} backHref={tabHref} backLabel={t("article.back", { tab })} />

          <header className={s.head}>
            <EnBreadcrumbs crumbs={crumbs} />
            <h1 className={s.title}>{article.title}</h1>
            {/* The answer first, so a reader, a search snippet or an AI answer gets it in one place. */}
            {article.summary ? (
              <div className={s.answer}>
                <p className={s.answerLabel}>{t("article.summary")}</p>
                <p className={s.answerText}>{article.summary}</p>
              </div>
            ) : (
              <p className={s.lead}>{article.description}</p>
            )}
            {article.keyPoints ? (
              <div className={s.keyPoints}>
                <p id="key-points" className={s.answerLabel}>
                  {t("article.atAGlance")}
                </p>
                <ul className={s.keyList} aria-labelledby="key-points">
                  {article.keyPoints.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <EnGuideByline article={article} />
          </header>

          {card && article.cardId ? (
            <figure className={s.figure}>
              <TarotCard cardId={article.cardId} faceUp size="lg" className={s.figureCard} alt={t("article.cardAlt", { card: card.names.en })} deck="rws1909" />
              <figcaption className={s.caption}>{t("article.cardCaption", { card: `${card.arcana === "major" ? `${card.roman} ` : ""}${card.names.en}` })}</figcaption>
            </figure>
          ) : null}

          {/* Sheets of paper split where the ad stands on the sky: its light ink would be hidden on the cream paper. */}
          {breaks.map((from, i) => {
            const to = breaks[i + 1] ?? article.sections.length;
            return (
              <Fragment key={from}>
                {from === adAt && ads?.guideSlot ? <AdSlot client={ads.client} slot={ads.guideSlot} label={t("article.adLabel")} /> : null}
                <Paper className={s.body}>{sections(from, to)}</Paper>
              </Fragment>
            );
          })}
          <EnGuideTrustBox article={article} />

          {others.length ? (
            <nav className={s.more} aria-labelledby="more-title">
              <h2 id="more-title" className={s.moreTitle}>
                {t("article.related")}
              </h2>
              <ul className={s.list}>
                {others.map((other) => (
                  <li key={other.slug}>
                    <Link href={hrefIn("en", guideArticlePathEn(other))} className={`${s.item} ${s.itemCompact}`}>
                      <GuideThumb article={other} />
                      <span className={s.itemText}>
                        <span className={s.itemTitle}>{other.title}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          {/* The tab's order, so no article ends in a dead end: the one before, the one after, and the whole list. */}
          <nav className={s.more} aria-labelledby="pager-title">
            <h2 id="pager-title" className={s.moreTitle}>
              {t("article.pagerTitle", { tab })}
            </h2>
            <ul className={s.pager}>
              {prev ? (
                <li>
                  <Link href={hrefIn("en", guideArticlePathEn(prev))} rel="prev" className={`${s.item} ${s.itemCompact} ${s.itemPlain}`}>
                    <span className={s.itemText}>
                      <span className={s.itemDesc}>{t("article.prev")}</span>
                      <span className={s.itemTitle}>{prev.title}</span>
                    </span>
                  </Link>
                </li>
              ) : null}
              {next ? (
                <li>
                  <Link href={hrefIn("en", guideArticlePathEn(next))} rel="next" className={`${s.item} ${s.itemCompact} ${s.itemPlain} ${s.pagerNext}`}>
                    <span className={s.itemText}>
                      <span className={s.itemDesc}>{t("article.next")}</span>
                      <span className={s.itemTitle}>{next.title}</span>
                    </span>
                  </Link>
                </li>
              ) : null}
            </ul>
            <p className={s.sources}>
              <Link href={tabHref} className={s.sourcesLink}>
                {t("article.all", { count: articlesInEn(article.category).length, tab })}
              </Link>
            </p>
          </nav>
        </article>
      </main>
      <EnFooter path={guideIndexPath(article.category)} />
      {/* Article pages only, and only with NEXT_PUBLIC_EN_ADS: the hubs are lists to find an article by. */}
      {ads ? <Script async src={adsScriptSrc(ads.client)} crossOrigin="anonymous" strategy="afterInteractive" /> : null}
    </div>
  );
}
