// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE, businessFields } from "@/lib/config";
import type { Locale } from "@/lib/i18n/locales";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnFooter } from "./Footer.en";

/** Paths a test adds to the English scope, as later tasks will (lib/i18n/scope.ts EN_PATHS: /, /login, /me, /privacy and /terms today). */
const scope = vi.hoisted(() => ({ more: [] as string[] }));
vi.mock("@/lib/i18n/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n/scope")>();
  const { localizeHref } = await import("@/lib/i18n/paths");
  const added = (locale: Locale, path: string) => locale === "en" && scope.more.includes(path);
  return {
    ...actual,
    inScope: (locale: Locale, path: string) => actual.inScope(locale, path) || added(locale, path),
    hrefIn: (locale: Locale, href: string) => (added(locale, href.split(/[?#]/)[0] ?? "") ? localizeHref(locale, href) : actual.hrefIn(locale, href)),
  };
});

beforeEach(() => {
  scope.more = [];
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const MAIL = `mailto:${SITE.business.email}`;
const siteLinks = () => [...within(screen.getByRole("navigation", { name: "About this site" })).getAllByRole("link")].map((a) => [a.textContent, a.getAttribute("href")]);

/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

describe("the English footer (plan 2026-12-02 Stage 1.3)", () => {
  it("is the page's contentinfo with the wordmark and the English tagline", () => {
    render(<EnFooter path="/" />);
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByRole("img", { name: "Starlog" })).toBeTruthy();
    expect(footer.textContent).toContain("Your story, told in tarot cards and the Four Pillars");
  });

  it("links the two policies, the account page and the contact email today: the policies are English pages since Stage 1.7", () => {
    render(<EnFooter path="/" />);
    expect(siteLinks()).toEqual([
      ["Privacy", "/en/privacy"],
      ["Terms", "/en/terms"],
      ["Account", "/en/me"],
      ["Contact us", MAIL],
    ]);
  });

  it("links the account page, /en/me, on every page: phones have no header (AccountLink), and the footer asks /api/me nothing", () => {
    render(<EnFooter path="/login" />);
    const account = screen.getByRole("link", { name: "Account" });
    expect(account.getAttribute("href")).toBe("/en/me");
    const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
    // No account island (components/i18n/AccountLink.tsx, lib/account/client.ts useAccount) and no fetch of its own.
    expect(readFileSync(join(web, "components/layout/Footer.en.tsx"), "utf8")).not.toMatch(/from\s+["'][^"']*(?:\/AccountLink|\/account\/client)["']|\bfetch\(/);
  });

  it("links Privacy and Terms once they join the scope, the privacy policy set apart as on the Korean footer", () => {
    scope.more = ["/privacy", "/terms"];
    render(<EnFooter path="/" />);
    expect(siteLinks()).toEqual([
      ["Privacy", "/en/privacy"],
      ["Terms", "/en/terms"],
      ["Account", "/en/me"],
      ["Contact us", MAIL],
    ]);
    expect(screen.getByRole("link", { name: "Privacy" }).querySelector("strong")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Terms" }).querySelector("strong")).toBeNull();
  });

  it("links Pricing, Refunds and Contact after the policies only in a build with NEXT_PUBLIC_EN_COMMERCE_PAGES on (plan 2026-12-07 task 1.6)", () => {
    for (const value of ["", "0"]) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", value);
      render(<EnFooter path="/" />);
      expect(siteLinks(), value).toEqual([
        ["Privacy", "/en/privacy"],
        ["Terms", "/en/terms"],
        ["Account", "/en/me"],
        ["Contact us", MAIL],
      ]);
      cleanup();
    }
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    const { container } = render(<EnFooter path="/" />);
    expect(siteLinks()).toEqual([
      ["Privacy", "/en/privacy"],
      ["Terms", "/en/terms"],
      ["Pricing", "/en/pricing"],
      ["Refunds", "/en/refund"],
      ["Contact", "/en/contact"],
      ["Account", "/en/me"],
      ["Contact us", MAIL],
    ]);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("has the 한국어 link to the same page in Korean, in a language row of its own under the tagline (plan 1.4)", () => {
    render(<EnFooter path="/" />);
    const row = screen.getByRole("navigation", { name: "Language" });
    expect([...row.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("hreflang"), a.getAttribute("lang")])).toEqual([["한국어", "/", "ko", "ko"]]);
    expectScopedLinks(screen.getByRole("contentinfo"));
  });

  it("keeps the business block's Korean values under English labels, allowed as Korean, as the Korean footer lists them", () => {
    render(<EnFooter path="/" />);
    const block = screen.getByRole("list", { name: "Business information" });
    const rows = [...block.querySelectorAll("li")];
    expect(rows.map((row) => row.querySelector('[data-i18n-allow="ko"]')?.textContent)).toEqual(businessFields().map(([, value]) => value));
    expect(rows.map((row) => row.firstElementChild?.textContent)).toEqual([
      "Business name",
      "Representative",
      "Business registration no.",
      "Mail-order business registration no.",
      "Business address",
      "Email",
      "Phone",
      "Hosting provider",
    ]);
  });

  it('marks lang="ko" only on a value that holds Hangul: the name, the representative, the mail-order no. and the address today', () => {
    const langs = () => [...screen.getByRole("list", { name: "Business information" }).querySelectorAll("[data-i18n-allow]")].map((value) => value.getAttribute("lang"));
    render(<EnFooter path="/" />);
    expect(langs()).toEqual(["ko", "ko", null, "ko", "ko", null, null, null]);
    cleanup();
    // decided on the value, not by field: swap which fields hold Hangul
    const today = { ...SITE.business };
    Object.assign(SITE.business, { name: "Yeolmae Studio", hosting: "클라우드플레어" });
    try {
      render(<EnFooter path="/" />);
      expect(langs()).toEqual([null, "ko", null, "ko", "ko", null, null, "ko"]);
    } finally {
      Object.assign(SITE.business, today);
    }
  });

  it("has no Hangul outside the parts marked Korean, and only links in the English scope", () => {
    for (const more of [[], ["/privacy", "/terms"]]) {
      scope.more = more;
      const { container } = render(<EnFooter path="/" />);
      expect(outsideKorean(container), more.join()).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("stays a server component, like the Korean Footer: no client JS of its own", () => {
    // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
    const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
    expect(readFileSync(join(web, "components/layout/Footer.en.tsx"), "utf8")).not.toMatch(/^\s*["']use client["']/);
  });
});
