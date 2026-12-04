import { routedLocales } from "@/lib/i18n/locales";
import { localePath, splitLocale } from "@/lib/i18n/paths";

/**
 * `path` in the language of `returnTo` (the page a sign-in started from, query and all), for the auth routes' redirects to
 * a page of their own rather than back to `returnTo` (plan 2026-12-02 Stage 1.6, R6): under that locale's prefix when this
 * build routes it and it is not Korean, else `path` as it is, the Korean page as before. A state that is not this
 * browser's has no returnTo: Korean.
 */
export function inReturnLocale(returnTo: string | undefined, path: string): string {
  const { locale } = splitLocale((returnTo ?? "/").split("?")[0] ?? "/");
  return locale !== "ko" && routedLocales().includes(locale) ? localePath(locale, path) : path;
}
