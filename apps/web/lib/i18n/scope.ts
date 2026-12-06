import type { Locale } from "./locales";
import { localizeHref, splitLocale } from "./paths";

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

/** Whether `path` is the scope entry `entry`: segment by segment, a ":name" segment matching any one that is not empty. */
function matches(entry: string, path: string): boolean {
  const want = entry.split("/");
  const got = path.split("/");
  return want.length === got.length && want.every((segment, i) => segment === got[i] || (segment.startsWith(":") && got[i] !== ""));
}

/** Whether `path` (no locale prefix, no query) is a page of `locale`. Korean has every page; ja and zh-hant have no list yet. */
export function inScope(locale: Locale, path: string): boolean {
  return locale !== "en" || EN_PATHS.some((entry) => matches(entry, path));
}

/**
 * A link on a page in `locale`: Korean as it is, the others under their prefix (paths.ts localizeHref; the API, files,
 * hashes and other sites pass through). On an English page, a page path outside EN_PATHS throws in dev and tests, so a
 * hidden feature cannot get a link; production gives the prefixed path, which the English 404 answers.
 */
export function hrefIn(locale: Locale, href: string): string {
  const out = localizeHref(locale, href);
  if (locale !== "en" || process.env.NODE_ENV === "production") return out;
  const target = splitLocale(out.split(/[?#]/)[0] ?? "");
  if (target.locale === "en" && !inScope("en", target.path)) throw new Error(`"${href}" is not an English page (lib/i18n/scope.ts EN_PATHS)`);
  return out;
}
