import { expect } from "vitest";
import { enLinkAllowed } from "@/lib/i18n/enLinkRule";

/**
 * The hrefs of `container`'s links that an English screen may not have (plan 2026-12-02 Stage 1.1). Allowed: an /en page
 * in the scope (lib/i18n/scope.ts EN_PATHS), mailto:, a Korean page of the scope marked as the way out: the 한국어
 * link (hreflang="ko" lang="ko") or a policy exit (data-locale-exit), and a Korean policy without an English page yet
 * (KO_POLICY_EXITS) marked hreflang="ko" and data-locale-exit (review M3), at its exact path: lib/i18n/enLinkRule.ts enLinkAllowed.
 */
export function unscopedLinks(container: ParentNode): string[] {
  return [...container.querySelectorAll("a[href]")].flatMap((link) => {
    const href = link.getAttribute("href") ?? "";
    const attributes = { href, hreflang: link.getAttribute("hreflang"), lang: link.getAttribute("lang"), exit: link.hasAttribute("data-locale-exit") };
    return enLinkAllowed(attributes) ? [] : [href];
  });
}

/** Every English page test calls this on what it rendered. */
export function expectScopedLinks(container: ParentNode): void {
  expect(unscopedLinks(container), "links outside the English scope (lib/i18n/scope.ts EN_PATHS)").toEqual([]);
}
