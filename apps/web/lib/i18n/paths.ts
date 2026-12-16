import { SITE } from "../config";
import { enHost, enOrigin, enPublicPath } from "./enHost";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "./locales";

const PREFIXED = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

/**
 * "/tarot/new" in `locale`: Korean as it is, the others under their prefix ("/" → "/en"). English on the English host
 * (lib/i18n/enHost.ts) has no prefix: that host serves only English, at bare paths.
 */
export function localePath(locale: Locale, path: string): string {
  if (!path.startsWith("/")) throw new Error(`localePath needs an absolute path, got "${path}"`);
  if (locale === DEFAULT_LOCALE) return path;
  if (locale === "en") return enPublicPath(path);
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/**
 * The locale of a browser pathname and the path without its prefix. `onEnglishHost`: the pathname is the English host's,
 * where every path is English (its own /en form included, which that host redirects to the bare path); only with the
 * English host on. Without it a bare path is Korean, as before.
 */
export function splitLocale(pathname: string, onEnglishHost = false): { locale: Locale; path: string } {
  if (onEnglishHost && enHost()) {
    if (pathname === "/en") return { locale: "en", path: "/" };
    return { locale: "en", path: pathname.startsWith("/en/") ? pathname.slice(3) : pathname || "/" };
  }
  for (const locale of PREFIXED) {
    if (pathname === `/${locale}`) return { locale, path: "/" };
    if (pathname.startsWith(`/${locale}/`)) return { locale, path: pathname.slice(locale.length + 1) };
  }
  return { locale: DEFAULT_LOCALE, path: pathname || "/" };
}

/** An internal page link that takes the locale prefix (not the API, not a file, not already prefixed). */
export function isLocalizable(href: string): boolean {
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  const path = href.split(/[?#]/)[0] ?? "";
  if (path.startsWith("/api/") || path.startsWith("/_next/")) return false;
  if ((path.split("/").at(-1) ?? "").includes(".")) return false;
  if (/^\/ko(?:\/|$)/.test(path)) return false;
  return splitLocale(path).locale === DEFAULT_LOCALE;
}

export function localizeHref(locale: Locale, href: string): string {
  if (locale === DEFAULT_LOCALE || !isLocalizable(href)) return href;
  const cut = href.search(/[?#]/);
  const path = cut < 0 ? href : href.slice(0, cut);
  const rest = cut < 0 ? "" : href.slice(cut);
  return localePath(locale, path) + rest;
}

/**
 * The same page in another locale (the language switch). Whether it exists there: availability.ts (Task 23). With the
 * English host on, Korean and English are on different hosts: the way to Korean is a full URL on starlog, the way to
 * English a full URL on the English host.
 */
export function switchPath(pathname: string, to: Locale): string {
  const path = localePath(to, splitLocale(pathname).path);
  const other = enHost() ? (to === DEFAULT_LOCALE ? SITE.url : to === "en" ? enOrigin() : null) : null;
  return other ? new URL(path, other).toString() : path;
}
