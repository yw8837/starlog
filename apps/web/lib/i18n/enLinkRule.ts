import { splitLocale } from "./paths";
import { inScope } from "./scope";

/**
 * Whether a link may be on an English page, from its attributes (`exit`: it has data-locale-exit); the one rule of
 * lib/testing/enLinks.ts and e2e/en.spec.ts. Allowed: an /en page in the scope, mailto:, and a Korean page of the scope
 * marked as the way out: the 한국어 link (hreflang="ko" lang="ko") or a policy exit (hreflang="ko" and data-locale-exit,
 * review L3), as the English policies' links to their Korean originals (Stage 1.7).
 * Not in scope.ts: tests that widen the scope mock that module's inScope, and this rule must see their mock.
 */
export function enLinkAllowed({ href, hreflang, lang, exit }: { href: string; hreflang: string | null; lang: string | null; exit: boolean }): boolean {
  if (href.startsWith("mailto:")) return true;
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  const { locale, path } = splitLocale(href.split(/[?#]/)[0] ?? "");
  const wayOut = hreflang === "ko" && (lang === "ko" || exit);
  return inScope("en", path) && (locale === "en" || (locale === "ko" && wayOut));
}
