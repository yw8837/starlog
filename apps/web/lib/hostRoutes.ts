// next.config.ts loads this file through its own loader, which has no "@/" alias: relative imports only.
import { SITE } from "./config";
import { GUIDE_ABOUT_PATH } from "./guideMeta";
import { GUIDE_HOME, GUIDE_HOST_PAGES, splitHosts } from "./hosts";
import { enOrigin } from "./i18n/enHost";
import { publicLocales } from "./i18n/locales";

/**
 * The host rules (owner decision 2026-10-03: the guides live on the root domain, where AdSense is
 * approved; the app stays on starlog.yeolmaeapps.kr). Both hosts are served by one Worker, so the
 * rules carry a `host` condition.
 *
 * - https://yeolmaeapps.kr/ shows the guide index (the tarot tab) at the same address: a rewrite. It
 *   is the guide's one home (owner decision 2026-10-13), so /guide and /guide/tarot on either host
 *   move there for good (308), in one hop.
 * - Every other /guide URL on the app host moves to the same path on the root domain for good (308),
 *   so each guide URL has one home and search engines carry its signals over.
 * - The root domain also serves the two policies and 문의 (GUIDE_HOST_PAGES: /privacy, /terms, /contact), so the
 *   domain AdSense reviews has them at its own address, each its own canonical there. Its /about moves to the guide's
 *   own 가이드 소개 for good (308): the app's /about introduces the app (AdSense audit 2026-11-06).
 * - A known app path on the root domain (its first segment one of APP_SEGMENTS, the app's own routes) moves to the
 *   same path on the app host for good (308): those addresses are Starlog's, whatever else the root domain gets.
 * - Any other path there goes to the same path on the app host for now (307): temporary on purpose, because the
 *   root domain may later get pages of its own for other apps (SEO audit 2026-10-27).
 * - The root domain's responses send HSTS without includeSubDomains.
 *
 * They exist only in the deploy build: NEXT_PUBLIC_SPLIT_HOSTS=1, the switch the links use, read when
 * next.config builds the routes manifest. `wrangler dev`, and so the OpenNext preview and e2e, hands
 * the Worker every request with the first route's host (starlog.yeolmaeapps.kr) whatever the client
 * sent, so with the rules in, the preview's /guide pages would 308 to the real root domain.
 *
 * The Worker runs these through OpenNext's own copy of Next's routing (core/routing/matcher.js), which
 * differs from Next's server in the ways noted below; lib/hostRoutes.test.ts runs every rule through both.
 */

type HostHas = { type: "host"; value: string };
type HostRedirect = { source: string; has: HostHas[]; destination: string; permanent: boolean };
type HostRewrite = { source: string; has: HostHas[]; destination: string };
type HostHeaders = { source: string; has: HostHas[]; headers: Array<{ key: string; value: string }> };

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * `has` for one host, matched exactly, with or without an explicit port. Next anchors a host value
 * itself and drops the port, but the Worker tests it against the Host header as it came: unanchored,
 * port included. A bare "yeolmaeapps.kr" would then also match "starlog.yeolmaeapps.kr", and the root
 * domain's rules would fire on the app host. Anchored by hand, with an optional port, the value means
 * the same in both.
 */
const onHost = (origin: string): HostHas[] => [{ type: "host", value: `^${escapeRegExp(new URL(origin).hostname)}(?::\\d+)?$` }];

/**
 * A word in any letter case, one character class per letter. The Worker tests the manifest's regex
 * case-sensitively but takes the params from path-to-regexp, which ignores case; a lookahead that only
 * one of them honours leaves the params unfilled and the Location reading ":first/:rest*".
 */
const anyCase = (word: string) => [...word].map((char) => (/[a-z]/i.test(char) ? `[${char.toLowerCase()}${char.toUpperCase()}]` : escapeRegExp(char))).join("");

/**
 * First path segments the root domain serves itself, besides the guide: Next's build output, the guide
 * pages' own fetches (/api/version), the share images, the generated share image, and the card scans in
 * public/cards. A segment with a dot is a file (robots.txt, sitemap.xml, ads.txt, llms.txt,
 * llms-full.txt, rss.xml, the favicon and icons, logo.png, the IndexNow key, .well-known/…) and stays too.
 * The three pages of GUIDE_HOST_PAGES are served in place as well.
 */
const OWN_SEGMENTS = ["guide", "_next", "api", "og", "opengraph-image", "cards", ...GUIDE_HOST_PAGES.map((path) => path.slice(1))];

/**
 * One path segment without a dot (a dotted one is a file, above). Known limitation on the English host (lib/i18n/enHost.ts,
 * EN_PATH below): a dotted path no file answers (/x.php, /a/b.c; mostly bot probes) skips the English rewrite and gets the
 * Korean 404 of app/global-not-found.tsx, which stays the static Korean page on purpose (gate3-lite's Korean HTML diff and
 * the client bundle check hold it; no fallback rewrite).
 */
const SEGMENT = "[^/.]+";

/**
 * The app's own first path segments: its page routes under app/, without the guide, the API, the three pages the
 * root domain serves itself and the dev-only pages (lib/hostRoutes.test.ts reads app/ to keep this list whole).
 */
export const APP_SEGMENTS = [
  "2027-keyword", "about", "account-deletion", "b", "birth-card", "bonds", "card", "chapter", "deck", "evidence", "faq", "help", "how", "invite", "login", "lucky", "manseryeok", "me",
  "my-cards", "now", "owner", "pay", "premium", "pricing", "ranking", "refund", "s", "saju", "story", "tarot", "today", "w", "worries",
] as const;

/** A known app path: a first segment of APP_SEGMENTS (in any letter case, as with APP_PATH), and the rest. */
const KNOWN_APP_PATH = `/:first(${APP_SEGMENTS.map(anyCase).join("|")})/:rest(${SEGMENT})*`;

/**
 * Any app path, as a first segment and the rest. Two params, not one `:path(…)` with a custom pattern:
 * the Worker compiles a destination with the default segment check, which refuses a "/" inside one
 * param (and answers 500), while a repeated `:rest*` takes the segments one by one. `:first` is always
 * there, so the Worker (which leaves a destination alone when no param matched) always fills it.
 */
const APP_PATH = `/:first((?!(?:${OWN_SEGMENTS.map(anyCase).join("|")})(?:/|$))${SEGMENT})/:rest(${SEGMENT})*`;

export function hostRedirects(): HostRedirect[] {
  if (!splitHosts()) return [];
  const onApp = onHost(SITE.url);
  const onGuide = onHost(SITE.guideUrl);
  return [
    // "/guide", the guide's home and "/guide/…" are separate rules: with `/guide/:path*` the Worker
    // would leave a literal ":path*" in the Location header for "/guide" itself, where nothing
    // matched. The first two go straight to the root domain's "/", one hop instead of two.
    { source: "/guide", has: onApp, destination: `${SITE.guideUrl}/`, permanent: true },
    { source: GUIDE_HOME, has: onApp, destination: `${SITE.guideUrl}/`, permanent: true },
    { source: "/guide/:path+", has: onApp, destination: `${SITE.guideUrl}/guide/:path+`, permanent: true },
    // On the root domain itself, ahead of next.config's own /guide rule (which would take two hops).
    // Only the request's own path meets these: the rewrite of "/" to the guide's home comes after the
    // redirects in both runtimes, so it never loops back here.
    { source: "/guide", has: onGuide, destination: "/", permanent: true },
    { source: GUIDE_HOME, has: onGuide, destination: "/", permanent: true },
    // Ahead of KNOWN_APP_PATH, which would send it to the app's /about. One param, so the Worker has one to fill.
    { source: `/:about(${anyCase("about")})`, has: onGuide, destination: GUIDE_ABOUT_PATH, permanent: true },
    { source: KNOWN_APP_PATH, has: onGuide, destination: `${SITE.url}/:first/:rest*`, permanent: true },
    { source: APP_PATH, has: onGuide, destination: `${SITE.url}/:first/:rest*`, permanent: false },
  ];
}

/**
 * Two app manuals that sat in the guide (지금의 한 장 사용법, 별자리 인연의 인연 점수) became cards on the app's /help (AdSense
 * audit 2026-10-27: the root domain reads as a content site of its own). Each old guide URL moves to its card for good
 * (308), from either host in one hop: these come ahead of the host rules, which would first send the app host's copy to
 * the root domain. The anchor is the card's id on /help (group id, then item id; lib/helpGuide.ts). In every build
 * without split hosts the address is a path, like every other link there.
 */
export const GUIDE_MOVED_TO_HELP: Readonly<Record<string, string>> = {
  "/guide/now-card-how-to": "/help#tarot-now-guide",
  "/guide/bond-score": "/help#bonds-score",
};

export function movedGuideRedirects(): Array<{ source: string; destination: string; permanent: boolean; missing?: HostHas[] }> {
  return Object.entries(GUIDE_MOVED_TO_HELP).map(([source, path]) => ({ source, destination: splitHosts() ? `${SITE.url}${path}` : path, permanent: true, ...offEnHost() }));
}

/** Before the files: the app's own page for "/" exists, and the root domain must not reach it. */
export function hostRewrites(): HostRewrite[] {
  if (!splitHosts()) return [];
  return [{ source: "/", has: onHost(SITE.guideUrl), destination: GUIDE_HOME }];
}

/**
 * The root domain's HSTS: the app's two years (`hstsMaxAge`), without includeSubDomains. Sent from the
 * registrable domain, includeSubDomains would hold every *.yeolmaeapps.kr site to https in each browser
 * that opened a guide page. Next and the Worker both let the last matching entry win a header, so
 * next.config.ts puts this one after the global security headers. The app host keeps its header.
 */
export function hostHeaders(hstsMaxAge: string): HostHeaders[] {
  if (!splitHosts()) return [];
  return [{ source: "/:path*", has: onHost(SITE.guideUrl), headers: [{ key: "Strict-Transport-Security", value: hstsMaxAge }] }];
}

/**
 * The English host (owner decision 2026-12-15, lib/i18n/enHost.ts): the English pages stay in app/(intl)/en and the host
 * starlog.studioyeolmae.com serves them at bare paths. Nothing here exists without it (NEXT_PUBLIC_EN_HOST in a split,
 * English-routed build), so every other build's routes are what they were.
 */
const enHas = (): HostHas[] | null => {
  const origin = enOrigin();
  return origin ? onHost(origin) : null;
};

/**
 * `missing` for next.config's host-less redirects (/guide, /tarot, /saju) and movedGuideRedirects: on the English host
 * those paths are English pages (or the English 404), never a Korean entry or the Korean guide. Empty without the host.
 */
export function offEnHost(): { missing?: HostHas[] } {
  const has = enHas();
  return has ? { missing: has } : {};
}

/** "en" in either letter case as a named param: the Worker fills a destination only when a param matched. */
const EN_LOCALE = `:locale(${anyCase("en")})`;

/**
 * First path segments the English host serves as they are, not from app/(intl)/en: Next's build output, the API, the share
 * images, the brand picture and the card scans (lib/hostRoutes.ts OWN_SEGMENTS without the guide and the three Korean
 * pages), and "en" itself. A segment with a dot is a file (robots.txt, sitemap.xml, the icons, the scans) and stays too:
 * SEGMENT has no dot. The English guides are under /guide like any English page (rewritten to app/(intl)/en/guide), and the
 * English host never sends a guide path to the Korean guide host.
 */
const EN_OWN_SEGMENTS = ["_next", "api", "og", "opengraph-image", "cards", "en"];

/** Any English page path on the English host, as a first segment and the rest (two params, as APP_PATH, for the Worker). */
const EN_PATH = `/:first((?!(?:${EN_OWN_SEGMENTS.map(anyCase).join("|")})(?:/|$))${SEGMENT})/:rest(${SEGMENT})*`;

/**
 * - On the English host its own /en and /en/… go to the bare path for good (308): one address per English page.
 * - On starlog /en and /en/… go to the same page on the English host: 307 while English is noindex (a preview locale),
 *   308 once it is public (NEXT_PUBLIC_LOCALES names en). Query strings ride along in both runtimes.
 * Each pair is two rules (as /guide): with a trailing `:rest*` the Worker would leave nothing to fill for /en itself.
 */
export function enHostRedirects(): HostRedirect[] {
  const onEn = enHas();
  const origin = enOrigin();
  if (!onEn || !origin) return [];
  const onApp = onHost(SITE.url);
  const permanent = publicLocales().includes("en");
  return [
    { source: `/${EN_LOCALE}`, has: onEn, destination: "/", permanent: true },
    { source: `/${EN_LOCALE}/:rest+`, has: onEn, destination: "/:rest+", permanent: true },
    { source: `/${EN_LOCALE}`, has: onApp, destination: `${origin}/`, permanent },
    { source: `/${EN_LOCALE}/:rest+`, has: onApp, destination: `${origin}/:rest+`, permanent },
  ];
}

/**
 * Before the files, on the English host: /llms.txt to the English one (app/(intl)/en/llms.txt), every English page path to
 * its page under /en, and "/" to the English home. In this order: Next's server keeps going through the beforeFiles rules
 * after a match (the Worker stops at the first), and none of these matches what an earlier one wrote.
 */
export function enHostRewrites(): HostRewrite[] {
  const onEn = enHas();
  if (!onEn) return [];
  return [
    { source: "/llms.txt", has: onEn, destination: "/en/llms.txt" },
    { source: EN_PATH, has: onEn, destination: "/en/:first/:rest*" },
    { source: "/", has: onEn, destination: "/en" },
  ];
}

/**
 * X-Robots-Tag: noindex on everything the English host serves while English is not public: the rule
 * lib/robots.ts noindexHeaders keys on the /en prefix, which the English host's addresses do not have.
 */
export function enHostHeaders(): HostHeaders[] {
  const onEn = enHas();
  if (!onEn || publicLocales().includes("en")) return [];
  return [{ source: "/:path*", has: onEn, headers: [{ key: "X-Robots-Tag", value: "noindex" }] }];
}
