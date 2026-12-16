import { originOf, siteOfRequest } from "@/lib/hosts";
import { robotsTxt } from "@/lib/robots";

// The Sitemap and llms.txt lines name the request's own host, so it is never prerendered at build time.
export const dynamic = "force-dynamic";

/**
 * robots.txt as a route (not app/robots.ts) so it can carry the Daum 웹마스터도구 ownership comment,
 * which Next's robots object cannot write, and read the request's host: the root domain and the app
 * host each point at their own sitemap, and so does the English host. Rules and crawler list: lib/robots.ts.
 */
export function GET(request: Request) {
  const site = siteOfRequest(request);
  // The English host (lib/i18n/enHost.ts) gets the same rules with its own Sitemap and llms.txt lines, and no Daum line:
  // that ownership code is the Korean sites'.
  return new Response(robotsTxt({ site: originOf(site), ...(site === "en" ? { daum: "" } : {}) }), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });
}
