import { splitLocale } from "./paths";
import { KO_POLICY_EXITS, inScope } from "./scope";

/**
 * Whether a link may be on an English page, from its attributes (`exit`: it has data-locale-exit); the one rule of
 * lib/testing/enLinks.ts and e2e/en.spec.ts. Allowed: an /en page in the scope, mailto:, a Korean page of the scope marked
 * as the way out (the 한국어 link, hreflang="ko" lang="ko", or a policy exit), and a Korean policy without an English page
 * yet (KO_POLICY_EXITS) marked hreflang="ko" and data-locale-exit (review M3), at its exact path.
 * Not in scope.ts: tests that widen the scope mock that module's inScope, and this rule must see their mock.
 */
export function enLinkAllowed({ href, hreflang, lang, exit }: { href: string; hreflang: string | null; lang: string | null; exit: boolean }): boolean {
  if (href.startsWith("mailto:")) return true;
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  const { locale, path } = splitLocale(href.split(/[?#]/)[0] ?? "");
  const wayOut = (hreflang === "ko" && lang === "ko") || exit;
  if (inScope("en", path) && (locale === "en" || (locale === "ko" && wayOut))) return true;
  // The policy's exact path: with a query or a hash (none linked today) it is named, not let through.
  return locale === "ko" && href === path && KO_POLICY_EXITS.includes(path) && hreflang === "ko" && exit;
}
