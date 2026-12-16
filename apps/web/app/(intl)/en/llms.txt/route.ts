import { ALL_GUIDE_ARTICLES_EN, guideArticlePathEn, publishedArticlesEn } from "@/lib/guideEn";
import { enHost } from "@/lib/i18n/enHost";
import { llmsTxtEn } from "@/lib/llms.en";

export const dynamic = "force-static";

/**
 * The English host's /llms.txt (lib/hostRoutes.ts enHostRewrites sends it here; lib/llms.en.ts writes it). A 404 in every
 * build without the English host, so /en/llms.txt answers as before the switch existed (the English 404's address); on
 * starlog /en/llms.txt goes to the English host's /llms.txt (enHostRedirects).
 */
export function GET() {
  if (!enHost()) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  // The English guides out when the file is built (it is static, like the Korean /llms.txt): lib/guideEn.ts.
  const guides = publishedArticlesEn(ALL_GUIDE_ARTICLES_EN).map((article) => ({ path: guideArticlePathEn(article), title: article.title, description: article.description }));
  return new Response(llmsTxtEn({ guides }), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
