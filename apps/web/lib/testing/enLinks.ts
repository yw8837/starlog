import { expect } from "vitest";
import { splitLocale } from "@/lib/i18n/paths";
import { inScope } from "@/lib/i18n/scope";

/**
 * The hrefs of `container`'s links that an English screen may not have (plan 2026-12-02 Stage 1.1). Allowed: an /en page
 * in the scope (lib/i18n/scope.ts EN_PATHS), mailto:, and a Korean page of the scope marked as the way out: the 한국어
 * link (hreflang="ko" lang="ko") or a policy exit (data-locale-exit).
 */
export function unscopedLinks(container: ParentNode): string[] {
  return [...container.querySelectorAll("a[href]")].flatMap((link) => {
    const href = link.getAttribute("href") ?? "";
    if (href.startsWith("mailto:")) return [];
    if (href.startsWith("/") && !href.startsWith("//")) {
      const { locale, path } = splitLocale(href.split(/[?#]/)[0] ?? "");
      const exit = link.matches('[hreflang="ko"][lang="ko"]') || link.hasAttribute("data-locale-exit");
      if (inScope("en", path) && (locale === "en" || (locale === "ko" && exit))) return [];
    }
    return [href];
  });
}

/** Every English page test calls this on what it rendered. */
export function expectScopedLinks(container: ParentNode): void {
  expect(unscopedLinks(container), "links outside the English scope (lib/i18n/scope.ts EN_PATHS)").toEqual([]);
}
