import { SITE } from "../config";
import { enHost } from "./enHost";
import { splitLocale } from "./paths";
import { inScope } from "./scope";

/**
 * Whether a link may be on an English page, from its attributes (`exit`: it has data-locale-exit); the one rule of
 * lib/testing/enLinks.ts and e2e/en.spec.ts. Allowed: an /en page in the scope, mailto:, and a Korean page of the scope
 * marked as the way out: the 한국어 link (hreflang="ko" lang="ko") or a policy exit (hreflang="ko" and data-locale-exit,
 * review L3), as the English policies' links to their Korean originals (Stage 1.7).
 * The links are a page's own (internal) links. On the English host (lib/i18n/enHost.ts) an English page links an English
 * page by its bare path only: a full URL on the English host (what switchPath(…, "en") builds for the Korean pages' switch
 * to English) is never on an English page and is refused like any other site; the one full URL allowed is the marked way
 * out to a Korean page on starlog (components/i18n/LangSwitch.tsx's 한국어 link, switchPath(…, "ko")).
 * Not in scope.ts: tests that widen the scope mock that module's inScope, and this rule must see their mock.
 */
export function enLinkAllowed({ href, hreflang, lang, exit }: { href: string; hreflang: string | null; lang: string | null; exit: boolean }): boolean {
  if (href.startsWith("mailto:")) return true;
  const wayOut = hreflang === "ko" && (lang === "ko" || exit);
  // The English host (lib/i18n/enHost.ts): English pages at bare paths, the way out a full URL on starlog.
  if (enHost() && href.startsWith(`${SITE.url}/`)) return wayOut && inScope("en", href.slice(SITE.url.length).split(/[?#]/)[0] ?? "");
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  const { locale, path } = splitLocale(href.split(/[?#]/)[0] ?? "", enHost() !== null);
  return inScope("en", path) && (locale === "en" || (locale === "ko" && wayOut));
}
