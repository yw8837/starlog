import { enHost, localeOfRequest } from "@/lib/i18n/enHost";
import { routedLocales } from "@/lib/i18n/locales";
import { localePath, splitLocale } from "@/lib/i18n/paths";

/**
 * `path` in the language of `returnTo` (the page a sign-in started from, query and all), for the auth routes' redirects to
 * a page of their own rather than back to `returnTo` (plan 2026-12-02 Stage 1.6, R6): under that locale's prefix when this
 * build routes it and it is not Korean, else `path` as it is, the Korean page as before. A state that is not this
 * browser's has no returnTo: Korean. A `request` to the English host (lib/i18n/enHost.ts) is English whatever returnTo
 * says, and its English pages have bare paths: `path` as it is. Another host of such a build keeps the /en form for an
 * English returnTo, which starlog's own redirect sends on to the English host (lib/hostRoutes.ts enHostRedirects).
 */
export function inReturnLocale(returnTo: string | undefined, path: string, request?: Pick<Request, "url">): string {
  if (request && localeOfRequest(request) === "en") return path;
  const { locale } = splitLocale((returnTo ?? "/").split("?")[0] ?? "/");
  if (locale === "en" && enHost()) return path === "/" ? "/en" : `/en${path}`;
  return locale !== "ko" && routedLocales().includes(locale) ? localePath(locale, path) : path;
}
