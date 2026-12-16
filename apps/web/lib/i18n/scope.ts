import { enCommercePages } from "../enFlags";
import { enHost } from "./enHost";
import type { Locale } from "./locales";
import { isLocalizable, localizeHref, splitLocale } from "./paths";

/**
 * The English pages, by their path without /en (plan 2026-12-02 Stage 1.1). Only pages that exist: each later task adds
 * its path together with its page (1.6 /login and /me, 1.7 /privacy and /terms, each later stage its own), and
 * scope.test.ts fails a path without a page.* under app/(intl)/en; any other /en/… is the English 404 of
 * app/(intl)/en/[...rest]. A ":name" segment is a page's [name] directory and matches any one segment (Stage 2.3: the
 * birth card's /birth-card/:card; an unknown card is that page's own English 404).
 */
export const EN_PATHS: readonly string[] = [
  "/",
  "/login",
  "/me",
  "/privacy",
  "/terms",
  "/birth-card",
  "/birth-card/:card",
  "/now",
  "/s/:id",
  "/saju/new",
  "/saju/chart",
  "/saju/grade",
  "/saju/grade/:slug",
  "/saju/grade/how",
];

/**
 * The English commerce pages (plan 2026-12-07 task 1.6, design 8), in the scope only in a build with
 * NEXT_PUBLIC_EN_COMMERCE_PAGES on (lib/enFlags.ts). A list of their own: e2e/en.spec.ts opens every EN_PATHS page on the
 * default build, where these are the English 404. The checkout and the two pages a payment comes back to joined with task 7.5;
 * the paid readings with task 8.7: the tarot flow (its three pages, the paid 3-card path of 8.2), the chapter a saju or premium
 * reading opens in (8.3, 8.4) and the three premium landings (8.5). The local test payment page (/pay/mock, task 7.3,
 * STARLOG_PAY=mock only) has no Korean page and is in no list.
 */
export const EN_COMMERCE_PATHS: readonly string[] = [
  "/pricing",
  "/refund",
  "/contact",
  "/pay/checkout",
  "/pay/success",
  "/pay/fail",
  "/tarot/new",
  "/tarot/draw",
  "/tarot/result",
  "/chapter/:id",
  "/premium/newyear-2027",
  "/premium/match",
  "/premium/deep-tarot",
];

/**
 * The English guide (plan 2026-12-15): the index (/guide redirects to the first tab on the Korean side, so the English
 * root page is its own), the two tabs, the editorial page and an article by slug. In the scope in every build, in a list of
 * their own: EN_PATHS stays as it is (e2e/en.spec.ts opens each of its pages, and a guide article has no fixed address).
 * app/(intl)/en/guide/[slug] answers a slug with no English article by the English 404.
 */
export const EN_GUIDE_PATHS: readonly string[] = ["/guide", "/guide/tarot", "/guide/saju", "/guide/about", "/guide/:slug"];

/**
 * English pages with no Korean page by design, in the scope in every build (plan 2026-12-07 task 1.3b): the launch-notify
 * unsubscribe link, which works whatever the flags (an address once given can always be taken off). Kept out of EN_PATHS
 * and EN_COMMERCE_PATHS, whose pages need a Korean one (components/i18n/LangSwitch.test.tsx, scope.test.ts); such a page
 * renders no 한국어 link. scope.test.ts fails one that gains a Korean page.
 */
export const EN_ONLY_PATHS: readonly string[] = ["/notify/unsubscribe"];

/**
 * English commerce pages with no Korean page by design, in the scope only with NEXT_PUBLIC_EN_COMMERCE_PAGES on, like
 * EN_COMMERCE_PATHS: /saju/reading, where the saju locks send a purchase back to have the reading written (task 8.7; the
 * Korean chart writes it on its own return). Kept out of EN_COMMERCE_PATHS, whose pages need a Korean one (scope.test.ts);
 * its footer's language switch goes to the Korean chart.
 */
export const EN_COMMERCE_ONLY_PATHS: readonly string[] = ["/saju/reading"];

/** Whether `path` is the scope entry `entry`: segment by segment, a ":name" segment matching any one that is not empty. */
function matches(entry: string, path: string): boolean {
  const want = entry.split("/");
  const got = path.split("/");
  return want.length === got.length && want.every((segment, i) => segment === got[i] || (segment.startsWith(":") && got[i] !== ""));
}

/**
 * Whether the English page at `path` has a Korean page at the same path (lib/i18n/enAlternates.ts, its hreflang pair):
 * EN_PATHS and EN_COMMERCE_PATHS, whose pages need one (scope.test.ts), but not a share page or a reading's chapter
 * (/s/:id, /chapter/:id: an English share's or reading's id is its own, never a Korean one's), not the guide (its articles and tabs are its own, the Korean guide is on the root
 * domain) and never EN_ONLY_PATHS or EN_COMMERCE_ONLY_PATHS (no Korean page by design).
 */
export function hasKoreanTwin(path: string): boolean {
  if (matches("/s/:id", path) || matches("/chapter/:id", path)) return false;
  return [...EN_PATHS, ...EN_COMMERCE_PATHS].some((entry) => matches(entry, path));
}

/** Whether `path` (no locale prefix, no query) is a page of `locale`. Korean has every page; ja and zh-hant have no list yet. */
export function inScope(locale: Locale, path: string): boolean {
  if (locale !== "en") return true;
  return (
    EN_PATHS.some((entry) => matches(entry, path)) ||
    EN_ONLY_PATHS.some((entry) => matches(entry, path)) ||
    EN_GUIDE_PATHS.some((entry) => matches(entry, path)) ||
    (enCommercePages() && [...EN_COMMERCE_PATHS, ...EN_COMMERCE_ONLY_PATHS].some((entry) => matches(entry, path)))
  );
}

/**
 * A link on a page in `locale`: Korean as it is, the others under their prefix (paths.ts localizeHref; the API, files,
 * hashes and other sites pass through). On an English page, a page path outside EN_PATHS throws in dev and tests, so a
 * hidden feature cannot get a link; production gives the prefixed path, which the English 404 answers.
 */
export function hrefIn(locale: Locale, href: string): string {
  const out = localizeHref(locale, href);
  if (locale !== "en" || process.env.NODE_ENV === "production") return out;
  // On the English host (lib/i18n/enHost.ts) an English page path has no prefix: a localizable link is an English page.
  const target = splitLocale(out.split(/[?#]/)[0] ?? "", enHost() !== null && isLocalizable(href));
  if (target.locale === "en" && !inScope("en", target.path)) throw new Error(`"${href}" is not an English page (lib/i18n/scope.ts EN_PATHS)`);
  return out;
}
