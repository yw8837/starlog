import type { Metadata } from "next";
import { BIRTH_CARD_PATH } from "./birthCard";
import { CARD_PATH } from "./cardPath";
import { SITE } from "./config";
import { MY_CARDS_PATH } from "./freshStart";
import { ALL_GUIDE_ARTICLES, GUIDE_ABOUT_PATH, GUIDE_ARTICLES, GUIDE_CATEGORIES, guideIndexPath, lastReviewed, publishedArticles } from "./guide";
import { GUIDE_EDITOR } from "./guideReview";
import { FEED_URL, GUIDE_HOST_PAGES, absoluteUrl, isGuidePath, originOf, type SiteHost } from "./hosts";
import { publicLocales } from "./i18n/locales";
import { inScope } from "./i18n/scope";
import { INFO_PAGES } from "./infoPages";
import { KEYWORD_PATH } from "./keyword2027";
import { PREMIUM_IDS, premiumPath } from "./premium/products";
import { OG_IMAGE } from "./seoMeta";
import { WORRIES_PATH, visibleWorries, worryPath } from "./worries";

/** NOT_FOUND_METADATA, NOINDEX and OG_IMAGE live in lib/seoMeta.ts, which the English pages import without the rest of this file. */
export { NOINDEX, NOT_FOUND_METADATA, OG_IMAGE } from "./seoMeta";

/**
 * Templated result pages that exist to be shared (a 일주's keyword, a birth card): one page per answer, the same
 * for whoever opens it, so Search Console reads them as thin duplicates. Out of the index and the sitemaps, but
 * their links are followed and canonical and Open Graph stay, so a shared link still previews.
 */
export const NOINDEX_FOLLOW: NonNullable<Metadata["robots"]> = { index: false, follow: true };

/** og:site_name, as Kakao and the other link previews show it. */
export const OG_SITE_NAME = `${SITE.name} · ${SITE.nameKo}`;

/** <link rel="alternate" type="application/rss+xml">: the guide articles' feed (app/rss.xml/route.ts), on the root domain with the articles. */
export const FEED_ALTERNATES = { "application/rss+xml": [{ url: FEED_URL, title: `${SITE.nameKo} 가이드` }] };

/** The home's title and the default for pages without one: brand first, then what the site is for. */
export const HOME_TITLE = `${SITE.nameKo}(${SITE.name}) · 내 질문에 맞춘 타로와 사주 풀이`;

/** The home's meta description and the default for pages without one. */
export const HOME_DESCRIPTION =
  "1909년 원판 구도를 따른 스타로그 타로 카드와 만세력 사주로 내 질문에 맞춰 풀이해요. 지금의 한 장은 바로, 오늘의 한 장과 맛보기는 로그인하면 무료로 볼 수 있어요.";

interface PageMetadataInput {
  /** Leave out to keep the layout's default title (the home). */
  title?: Metadata["title"];
  description: string;
  /** Canonical path, also og:url. A guide path (/guide/…) becomes a full URL on the root domain. */
  path: string;
  type?: "website" | "article";
  /** YYYY-MM-DD, for article pages. */
  publishedTime?: string;
  modifiedTime?: string;
  /** The page's own picture, ahead of the shared one (a card article's scan, SEO audit 2026-10-27). */
  image?: { url: string; width: number; height: number; alt: string };
  /** A page both hosts serve (GUIDE_HOST_PAGES): the origin that served it (lib/servedOrigin.ts), so it is its own canonical there. */
  origin?: string;
}

/**
 * Title, description, canonical and Open Graph for an indexable page. og:title and og:description
 * follow the page's title and description (Next fills them in), Twitter follows Open Graph, and the
 * layout sets the large-image Twitter card. Paths resolve against metadataBase (the app host), except
 * the guide's: those pages live on the root domain, so their canonical and og:url name it in full,
 * whichever host serves them.
 */
export function pageMetadata({ title, description, path, type = "website", publishedTime, modifiedTime, image, origin }: PageMetadataInput): Metadata {
  const url = isGuidePath(path) ? absoluteUrl(path) : origin ? new URL(path, origin).toString() : path;
  const shared = { url, siteName: OG_SITE_NAME, locale: "ko_KR", images: [...(image ? [image] : []), { ...OG_IMAGE }] };
  return {
    ...(title === undefined ? {} : { title }),
    description,
    // A page's alternates replace the layout's, so the feed link rides along with the canonical.
    alternates: { canonical: url, types: FEED_ALTERNATES },
    openGraph:
      type === "article"
        ? { ...shared, type: "article", ...(publishedTime ? { publishedTime } : {}), ...(modifiedTime ? { modifiedTime } : {}), authors: [GUIDE_EDITOR.name] }
        : { ...shared, type: "website" },
  };
}

type VerificationCodes = { google?: string; naver?: string; bing?: string };

/**
 * Search console ownership codes, read at build time (NEXT_PUBLIC_*, inlined like the bonds flag) so
 * the owner adds them in .env.local without a code change. Empty values add no tag.
 */
const VERIFICATION_ENV: VerificationCodes = {
  google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  naver: process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION,
  bing: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION,
};

/**
 * One code, or several separated by commas: the guide domain and the app host are separate sites in
 * each console, each with its own code, and both hosts serve every tag (an extra one is harmless).
 */
function verificationCodes(value: string | undefined): string | string[] | undefined {
  const list = (value ?? "").split(",").map((code) => code.trim()).filter(Boolean);
  return list.length > 1 ? list : list[0];
}

/** <meta name="google-site-verification">, "naver-site-verification" and "msvalidate.01" (Bing). */
export function siteVerification(codes: VerificationCodes = VERIFICATION_ENV): Metadata["verification"] {
  const google = verificationCodes(codes.google);
  const naver = verificationCodes(codes.naver);
  const bing = verificationCodes(codes.bing);
  const other = { ...(naver ? { "naver-site-verification": naver } : {}), ...(bing ? { "msvalidate.01": bing } : {}) };
  if (!google && Object.keys(other).length === 0) return undefined;
  return { ...(google ? { google } : {}), ...(Object.keys(other).length ? { other } : {}) };
}

export type ChangeFrequency = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

export interface SitemapEntry {
  path: string;
  /** YYYY-MM-DD, only where the content has a known last change (guide articles, PAGE_UPDATED). Never a date still ahead. */
  lastModified?: string;
  changeFrequency?: ChangeFrequency;
  priority?: number;
}

/**
 * The service pages' and pricing's last content change (YYYY-MM-DD), for their lastmod (SEO audit 2026-10-27 M6): the
 * latest commit to the files that hold each page's words (the page, its copy module and the data it lists), read from
 * git on 2026-10-27. Bump a date with that page's copy, as GUIDE_DATES. The entries, the free tools, the forms and the
 * policies (whose only date is a 시행일 that can be ahead) carry none.
 */
const PAGE_UPDATED: Readonly<Record<string, string>> = {
  "/about": "2026-10-27", // app/about/page.tsx
  "/how": "2026-10-02", // app/how/page.tsx
  "/evidence": "2026-10-23", // app/evidence/page.tsx, lib/evidence.ts, content/evidence.json and the KB sources
  "/help": "2026-10-27", // lib/helpGuide.ts
  "/faq": "2026-10-27", // lib/faq.ts
  "/pricing": "2026-11-26", // app/pricing, lib/pricing.ts, and 오픈 기념 무료's wording in lib/helpGuide.ts; 고민으로 고르기 (lib/worries.ts)
};

const latest = (dates: ReadonlyArray<string | undefined>): string | undefined =>
  dates.filter((date): date is string => Boolean(date)).sort().at(-1);

/**
 * Public, indexable pages of both hosts: the entry points, the free daily cards, the guide tabs and
 * every article (on the root domain), the service pages (about, how, help, FAQ), pricing and the
 * policies. `/guide` itself is a permanent redirect to the first tab (next.config.ts), so it is not
 * listed. Personal and in-progress screens never are (NOINDEX), nor are the 82 shared result pages (NOINDEX_FOLLOW), nor are 별자리 인연's /lucky,
 * /ranking (NOINDEX_FOLLOW) and the twelve /ranking/<sign> pages: thin to a crawler (their lists load in the browser, or
 * hold a few names), and no page links to them. sitemapEntriesFor splits them by host. The premium product
 * pages join with `premium` (STARLOG_PREMIUM=on, the sitemap route decides): never their samples or flow screens.
 */
export function sitemapEntries({ premium = false, now = Date.now() }: { premium?: boolean; now?: number } = {}): SitemapEntry[] {
  // Read at the request's time, so an article dated ahead (publishAt) joins on its day without a deploy.
  const articles = publishedArticles(ALL_GUIDE_ARTICLES, now);
  return [
    { path: "/", changeFrequency: "daily", priority: 1 },
    { path: "/tarot/new", changeFrequency: "monthly", priority: 0.9 },
    { path: "/saju/new", changeFrequency: "monthly", priority: 0.9 },
    { path: "/manseryeok", changeFrequency: "monthly", priority: 0.8 },
    { path: "/now", changeFrequency: "monthly", priority: 0.8 },
    ...(SITE.features.ownCards ? [{ path: MY_CARDS_PATH, changeFrequency: "monthly", priority: 0.8 } as const] : []),
    { path: "/today", changeFrequency: "daily", priority: 0.8 },
    // 나를 닮은 타로 카드: the form only; its 22 result pages are noindex (NOINDEX_FOLLOW), so not listed.
    { path: BIRTH_CARD_PATH, changeFrequency: "monthly", priority: 0.7 },
    // 카드 번호로 뜻 보기: the list only; its 78 pages are noindex (NOINDEX_FOLLOW), the guide's articles hold those cards at length.
    { path: CARD_PATH, changeFrequency: "yearly", priority: 0.6 },
    ...GUIDE_CATEGORIES.map(
      (category): SitemapEntry => ({
        path: guideIndexPath(category),
        // The tab pages are built ahead: their lastmod is the build's list (GUIDE_ARTICLES), not one an article opening today would move.
        lastModified: latest(GUIDE_ARTICLES.filter((article) => article.category === category).map(lastReviewed)),
        changeFrequency: "weekly",
        priority: 0.8,
      }),
    ),
    ...articles.map(
      (article): SitemapEntry => ({ path: `/guide/${article.slug}`, lastModified: lastReviewed(article), changeFrequency: "monthly", priority: 0.7 }),
    ),
    // 가이드 소개와 편집 원칙: who writes the guide and how (no lastModified: the page carries no date of its own).
    { path: GUIDE_ABOUT_PATH, changeFrequency: "monthly", priority: 0.5 },
    ...Object.values(INFO_PAGES).map((page): SitemapEntry => ({ path: page.path, lastModified: PAGE_UPDATED[page.path], changeFrequency: "monthly", priority: 0.6 })),
    // 2027년 나의 키워드: the form only; its 60 일주 result pages are noindex (NOINDEX_FOLLOW), so not listed.
    { path: KEYWORD_PATH, changeFrequency: "monthly", priority: 0.7 },
    // 올해의 사주 등급 and its rule page; the 40 shared cards (/saju/grade/<year>-<grade>) are noindex, so not listed.
    { path: "/saju/grade", changeFrequency: "monthly", priority: 0.7 },
    { path: "/saju/grade/how", changeFrequency: "monthly", priority: 0.5 },
    { path: "/pricing", lastModified: PAGE_UPDATED["/pricing"], changeFrequency: "monthly", priority: 0.5 },
    ...(premium ? PREMIUM_IDS.map((id): SitemapEntry => ({ path: premiumPath(id), changeFrequency: "monthly", priority: 0.5 })) : []),
    // 고민 진열 (spec 2026-11-26 worry catalog §5.6) while it is on: the list and each worry's page; the two premium worries
    // only with `premium`, like the product pages.
    ...(SITE.features.worries
      ? [
          { path: WORRIES_PATH, changeFrequency: "monthly", priority: 0.7 } satisfies SitemapEntry,
          ...visibleWorries(premium ? { "tarot-deep": { visible: true }, match: { visible: true } } : null).map(
            (worry): SitemapEntry => ({ path: worryPath(worry.id), changeFrequency: "monthly", priority: 0.6 }),
          ),
        ]
      : []),
    // No lastModified: the only date the policies carry is their 시행일, which can be ahead of today and is not when the text changed.
    ...["/refund", "/terms", "/privacy", "/account-deletion"].map((path): SitemapEntry => ({ path, changeFrequency: "yearly", priority: 0.2 })),
    // 문의: who runs the sites and where to write (no date of its own).
    { path: "/contact", changeFrequency: "yearly", priority: 0.3 },
  ];
}

const isServedBoth = (path: string): boolean => (GUIDE_HOST_PAGES as readonly string[]).includes(path);

/** Every indexable path across both hosts' sitemaps. */
export const SITEMAP_PATHS: readonly string[] = sitemapEntries().map((entry) => entry.path);

/** What the sitemap routes may pass for the English host: its published English guide URLs (lib/guideEn.ts), as paths. */
export type SitemapOptions = { premium?: boolean; now?: number; enGuides?: ReadonlyArray<Pick<SitemapEntry, "path" | "lastModified">> };

/**
 * The English host's sitemap (lib/i18n/enHost.ts): only English URLs, and none while English is not public (a preview
 * locale is noindex, so it lists nothing). The app's indexable pages that have an English page (lib/i18n/scope.ts, the
 * commerce pages only with their flag), at their bare paths there, without the Korean pages' dates (the English copy has
 * its own history), the guide's tabs and editorial page, then the English guides the route passes. Never a Korean guide.
 */
/** The guide's own pages that have an English page (the two tabs and the editorial page): kept in the English sitemap; the Korean articles are not. */
const EN_GUIDE_STATIC_PATHS: readonly string[] = [...GUIDE_CATEGORIES.map(guideIndexPath), GUIDE_ABOUT_PATH];

function englishSitemapEntries({ enGuides = [], ...options }: SitemapOptions): SitemapEntry[] {
  if (!publicLocales().includes("en")) return [];
  const pages = sitemapEntries(options)
    .filter((entry) => (!isGuidePath(entry.path) || EN_GUIDE_STATIC_PATHS.includes(entry.path)) && inScope("en", entry.path))
    .map(({ path, changeFrequency, priority }): SitemapEntry => ({ path, changeFrequency, priority }));
  return [...pages, ...enGuides.map((guide): SitemapEntry => ({ ...guide, changeFrequency: "monthly", priority: 0.7 }))];
}

/**
 * What one host's sitemap lists: the guide URLs on the root domain, every other page on the app host
 * (the app host's /guide URLs redirect to the root domain, so they are not listed there), and the English host's own.
 */
export function sitemapEntriesFor(host: SiteHost, options: SitemapOptions = {}): SitemapEntry[] {
  if (host === "en") return englishSitemapEntries(options);
  // GUIDE_HOST_PAGES are on both, each host's copy its own canonical.
  return sitemapEntries({ premium: options.premium, now: options.now }).filter((entry) => isServedBoth(entry.path) || isGuidePath(entry.path) === (host === "guide"));
}

/**
 * app/sitemap.xml/route.ts: one host's sitemap, as the sitemaps.org XML Next's own sitemap route
 * wrote (a `sitemap.ts` is handed no request, so a route reads the host and builds it).
 */
export function sitemapXml(host: SiteHost, options: SitemapOptions = {}): string {
  const loc = (path: string) =>
    host === "en" ? new URL(path, originOf("en")).toString() : host === "guide" && isServedBoth(path) ? new URL(path, SITE.guideUrl).toString() : absoluteUrl(path);
  const urls = sitemapEntriesFor(host, options).flatMap(({ path, lastModified, changeFrequency, priority }) => [
    "<url>",
    `<loc>${loc(path)}</loc>`,
    ...(lastModified ? [`<lastmod>${lastModified}</lastmod>`] : []),
    ...(changeFrequency ? [`<changefreq>${changeFrequency}</changefreq>`] : []),
    ...(priority === undefined ? [] : [`<priority>${priority}</priority>`]),
    "</url>",
  ]);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, "</urlset>", ""].join("\n");
}
