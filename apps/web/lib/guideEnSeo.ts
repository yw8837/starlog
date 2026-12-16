import { cardImage } from "@starlog/core";
import type { Metadata } from "next";
import { SITE } from "./config";
import { guideArticlePathEn, guideSectionTextEn } from "./guideEn";
import { guidePlainText } from "./guideLinks";
import { GUIDE_ABOUT_PATH, guideIndexPath, lastReviewed, type GuideArticle, type GuideCategory } from "./guideMeta";
import { enOrigin } from "./i18n/enHost";
import { hrefIn } from "./i18n/scope";
import { OG_IMAGE } from "./seoMeta";

/**
 * Metadata and schema.org JSON-LD of the English guide (plan 2026-12-15), the English half of lib/seo.ts pageMetadata and
 * lib/jsonld.ts, which no English page may reach (they import lib/guide, lib/i18n/enLinks.test.tsx). Every address goes
 * through hrefIn("en", …), so the host rewrite that later serves English at the root strips /en in one place; JSON-LD
 * urls are those paths on the English host (else SITE.url), as the English birth card's breadcrumb builds them. Every text is the page's own text,
 * passed in by the page (it holds the English messages); inLanguage is "en".
 */

const CONTEXT = "https://schema.org";

/**
 * An English guide path (without /en) as an absolute URL: on the English host (lib/i18n/enHost.ts) its own origin and the
 * bare path (hrefIn strips /en there), else the app's origin and the /en path, as the English birth card builds its breadcrumb.
 */
export const guideEnUrl = (path: string): string => `${enOrigin() ?? SITE.url}${hrefIn("en", path)}`;

/** The guide's home, which is the tarot tab: the page /en/guide names as its canonical, so the WebSite's url is the same address. */
const GUIDE_HOME_PATH = guideIndexPath("tarot");

/** JSON for a <script type="application/ld+json">, with "<" escaped so no text can close the tag (lib/jsonld.ts jsonLdScript). */
export const guideEnJsonLdScript = (data: unknown): string => JSON.stringify(data).replace(/</g, "\\u003c");

/** The words the schema nodes carry, from the page's English messages. */
export interface GuideEnNames {
  /** "Starlog". */
  site: string;
  /** "Starlog Guide". */
  guide: string;
  /** The publisher in English ("Studio Yeolmae"). */
  org: string;
  /** The editor: Korean name as registered, and his English title. */
  editorName: string;
  editorTitle: string;
}

export interface Crumb {
  name: string;
  path: string;
}

/** The Organization of the app's one graph (the same @id as lib/jsonld.ts, so the nodes merge), as an embedded reference. */
function organizationRef(names: GuideEnNames) {
  return {
    "@type": "Organization",
    "@id": `${SITE.url}/#organization`,
    name: names.org,
    url: `${SITE.url}/`,
    logo: { "@type": "ImageObject", url: `${SITE.url}/logo.png`, width: 512, height: 512 },
  };
}

/** The editor as a Person who works for the publisher; his page is the English editorial page's #editor. */
function editorRef(names: GuideEnNames) {
  return { "@type": "Person", name: names.editorName, jobTitle: names.editorTitle, url: `${guideEnUrl(GUIDE_ABOUT_PATH)}#editor`, worksFor: organizationRef(names) };
}

/** The guide's own site, carried by every English guide page (app/(intl)/en/guide/layout.tsx). */
export const guideEnWebsiteId = (): string => `${guideEnUrl(GUIDE_HOME_PATH)}#website`;

export function guideEnWebsiteJsonLd(names: GuideEnNames) {
  return { "@context": CONTEXT, "@type": "WebSite", "@id": guideEnWebsiteId(), name: names.guide, url: guideEnUrl(GUIDE_HOME_PATH), inLanguage: "en", publisher: { "@id": `${SITE.url}/#organization` } };
}

export function guideEnBreadcrumbJsonLd(crumbs: readonly Crumb[]) {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name, item: guideEnUrl(crumb.path) })),
  };
}

/** An article's trail: the site's home, its tab, the article (the visible breadcrumb shows the same). */
export const guideEnArticleCrumbs = (article: GuideArticle, names: { site: string; tabGuide: string }): Crumb[] => [
  { name: names.site, path: "/" },
  { name: names.tabGuide, path: guideIndexPath(article.category) },
  { name: article.title, path: guideArticlePathEn(article) },
];

/** A tab's trail: the site's home, the tab. */
export const guideEnIndexCrumbs = (category: GuideCategory, names: { site: string; tabGuide: string }): Crumb[] => [
  { name: names.site, path: "/" },
  { name: names.tabGuide, path: guideIndexPath(category) },
];

/** The editorial page's trail: the site's home, the guide's home, the page. */
export const guideEnAboutCrumbs = (names: { site: string; guide: string; title: string }): Crumb[] => [
  { name: names.site, path: "/" },
  { name: names.guide, path: GUIDE_HOME_PATH },
  { name: names.title, path: GUIDE_ABOUT_PATH },
];

/**
 * Article for an English guide article: dates from the article, the card scan first for a card article, then the shared
 * image; the editor as author, the business as publisher, the editorial page as publishingPrinciples. No reviewedBy: no
 * English article carries a review mark.
 */
export function guideEnArticleJsonLd(article: GuideArticle, names: GuideEnNames, articleSection: string) {
  const url = guideEnUrl(guideArticlePathEn(article));
  const modified = lastReviewed(article);
  const origin = enOrigin() ?? SITE.url;
  const images = [...(article.cardId ? [`${origin}${cardImage(article.cardId, "lg")}`] : []), `${origin}${OG_IMAGE.url}`];
  return {
    "@context": CONTEXT,
    "@type": "Article",
    "@id": `${url}#article`,
    headline: article.title,
    description: article.description,
    ...(article.summary ? { abstract: article.summary } : {}),
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    inLanguage: "en",
    articleSection,
    ...(article.published ? { datePublished: article.published } : {}),
    ...(modified ? { dateModified: modified } : {}),
    image: images,
    author: editorRef(names),
    publisher: organizationRef(names),
    publishingPrinciples: guideEnUrl(GUIDE_ABOUT_PATH),
    isPartOf: { "@type": "WebSite", "@id": guideEnWebsiteId(), name: names.guide, url: guideEnUrl(GUIDE_HOME_PATH) },
  };
}

/** A heading written as a question. */
export const isQuestionEn = (text: string): boolean => text.trim().endsWith("?");

/** A section of questions and answers, one step per question. */
const FAQ_HEADING = /\b(?:FAQ|frequently asked questions)\b/i;

/**
 * Question-and-answer pairs the page shows, as the Korean page counts them: the title when it asks a question (answered by
 * the summary), every section whose heading asks (answered by its text) and every question of an FAQ section (a step whose
 * title asks, answered by its text).
 */
export function guideQuestionsEn(article: GuideArticle): Array<{ q: string; a: string }> {
  const fromTitle = isQuestionEn(article.title) && article.summary ? [{ q: article.title.trim(), a: article.summary }] : [];
  const fromSections = article.sections.flatMap((section) => {
    if (isQuestionEn(section.heading)) return [{ q: section.heading.trim(), a: guideSectionTextEn(section) }];
    if (!FAQ_HEADING.test(section.heading)) return [];
    return (section.blocks ?? []).flatMap((block) =>
      block.kind === "steps" ? block.items.filter((step) => isQuestionEn(step.title)).map((step) => ({ q: step.title.trim(), a: guidePlainText(step.text) })) : [],
    );
  });
  return [...fromTitle, ...fromSections];
}

/** FAQPage for an article with at least two question-style parts; null otherwise. */
export function guideEnFaqJsonLd(article: GuideArticle) {
  const questions = guideQuestionsEn(article);
  if (questions.length < 2) return null;
  return {
    "@context": CONTEXT,
    "@type": "FAQPage",
    inLanguage: "en",
    mainEntity: questions.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

/** A guide tab's articles, in the tab's order. */
export function guideEnItemListJsonLd(name: string, category: GuideCategory, articles: readonly GuideArticle[]) {
  return {
    "@context": CONTEXT,
    "@type": "ItemList",
    name,
    url: guideEnUrl(guideIndexPath(category)),
    numberOfItems: articles.length,
    itemListElement: articles.map((article, i) => ({ "@type": "ListItem", position: i + 1, name: article.title, url: guideEnUrl(guideArticlePathEn(article)) })),
  };
}

interface GuideEnMetadataInput {
  title: string;
  description: string;
  /** The page's path without /en. */
  path: string;
  siteName: string;
  /** The editor's name, as og:article:author. */
  author?: string;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  /** A card article's scan, ahead of the shared picture. */
  image?: { url: string; width: number; height: number; alt: string };
}

/**
 * Title, description, canonical and Open Graph of an English guide page: canonical and og:url are the page's own /en path
 * (hrefIn), og:locale en_US. No robots: the English layout is noindex while English is a preview and indexable once it is
 * public (app/(intl)/en/layout.tsx). The Korean alternates (the feed) are not carried: the RSS feed lists Korean articles.
 */
export function guideEnMetadata({ title, description, path, siteName, author, type = "website", publishedTime, modifiedTime, image }: GuideEnMetadataInput): Metadata {
  const url = hrefIn("en", path);
  const shared = { url, siteName, locale: "en_US", images: [...(image ? [image] : []), { url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height }] };
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph:
      type === "article"
        ? { ...shared, type: "article", ...(publishedTime ? { publishedTime } : {}), ...(modifiedTime ? { modifiedTime } : {}), ...(author ? { authors: [author] } : {}) }
        : { ...shared, type: "website" },
  };
}
