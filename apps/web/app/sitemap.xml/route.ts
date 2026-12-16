import { ALL_GUIDE_ARTICLES_EN, guideArticlePathEn, publishedArticlesEn } from "@/lib/guideEn";
import { lastReviewed } from "@/lib/guideMeta";
import { siteOfRequest } from "@/lib/hosts";
import { premiumMode } from "@/lib/premium/flags";
import { sitemapXml } from "@/lib/seo";

// Which sitemap it is depends on the request's host, so it is never prerendered at build time.
export const dynamic = "force-dynamic";

/**
 * /sitemap.xml as a route (not app/sitemap.ts, whose function is handed no request): the root domain
 * lists the guide's URLs, every other host (the app, localhost) the app's. Entries: lib/seo.ts. The premium product
 * pages are listed only while STARLOG_PREMIUM is on (read per request: a crawler is never the owner pass). The English host
 * (lib/i18n/enHost.ts) lists its English pages and the English guides out now (lib/guideEn.ts), none while English is a preview.
 */
export function GET(request: Request) {
  const site = siteOfRequest(request);
  const enGuides =
    site === "en" ? publishedArticlesEn(ALL_GUIDE_ARTICLES_EN).map((article) => ({ path: guideArticlePathEn(article), lastModified: lastReviewed(article) })) : [];
  return new Response(sitemapXml(site, { premium: premiumMode() === "on", enGuides }), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });
}
