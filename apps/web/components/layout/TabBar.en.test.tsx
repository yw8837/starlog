// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { resetAccountForTests, setAccountForTests } from "@/lib/account/client";
import type { Locale } from "@/lib/i18n/locales";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnTabBar } from "./TabBar.en";

/**
 * Paths a test adds to the English scope, as later stages will, or takes out of it (lib/i18n/scope.ts EN_PATHS: among the
 * tabs, the home, One card (/now), the birth card and the Four Pillars form (/saju/new) today).
 */
const scope = vi.hoisted(() => ({ more: [] as string[], less: [] as string[] }));
vi.mock("@/lib/i18n/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n/scope")>();
  const { localizeHref } = await import("@/lib/i18n/paths");
  const added = (locale: Locale, path: string) => locale === "en" && scope.more.includes(path);
  const removed = (locale: Locale, path: string) => locale === "en" && scope.less.includes(path);
  return {
    ...actual,
    inScope: (locale: Locale, path: string) => !removed(locale, path) && (actual.inScope(locale, path) || added(locale, path)),
    hrefIn: (locale: Locale, href: string) => (added(locale, href.split(/[?#]/)[0] ?? "") ? localizeHref(locale, href) : actual.hrefIn(locale, href)),
  };
});

beforeEach(() => {
  scope.more = [];
  scope.less = [];
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const ALL = ["/now", "/birth-card", "/saju/new"];

// Two variants share the name; CSS shows the bottom bar below 1024px and the header pills above (TabBar.module.css).
const navs = () => screen.getAllByRole("navigation", { name: "Main menu" });
const links = (nav: HTMLElement) => [...nav.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);

/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

describe("the English tab bar (plan 2026-12-02 Stage 1.3)", () => {
  it("shows Home, One card, Birth card and Four Pillars (Saju) today (the tabs whose pages are in the scope), in the header and the bottom bar, and no tab for a path outside it", () => {
    render(<EnTabBar path="/" />);
    expect(navs()).toHaveLength(2);
    for (const nav of navs()) expect(links(nav)).toEqual([["Home", "/en"], ["One card", "/en/now"], ["Birth card", "/en/birth-card"], ["Four Pillars (Saju)", "/en/saju/new"]]);
    cleanup();
    scope.less = ["/saju/new"];
    render(<EnTabBar path="/" />);
    for (const nav of navs()) expect(links(nav)).toEqual([["Home", "/en"], ["One card", "/en/now"], ["Birth card", "/en/birth-card"]]);
    expect(screen.getByRole("link", { name: "Starlog home" }).getAttribute("href")).toBe("/en");
  });

  it("leaves out the phone bottom bar while fewer than two tabs are in the scope (a bar of Home alone leads nowhere); the desktop header stays", () => {
    // The bottom bar's tabs carry icons; the header's pills do not.
    const phoneBars = () => navs().filter((nav) => nav.querySelector("svg"));
    for (const [less, more, bars] of [
      [["/birth-card", "/now", "/saju/new"], [], 0],
      [["/birth-card", "/now"], [], 1],
      [[], [], 1],
      [[], ["/now"], 1],
      [[], ALL, 1],
    ] as const) {
      scope.less = [...less];
      scope.more = [...more];
      const label = `-${less.join()} +${more.join()}`;
      render(<EnTabBar path="/" />);
      expect(phoneBars(), label).toHaveLength(bars);
      expect(navs().filter((nav) => !nav.querySelector("svg")), label).toHaveLength(1);
      expect(screen.getByRole("link", { name: "Starlog home" })).toBeTruthy();
      cleanup();
    }
  });

  it("shows each tab once its path joins the scope: Home, One card, Birth card, Four Pillars (Saju), in the header and the bottom bar", () => {
    scope.more = ALL;
    render(<EnTabBar path="/" />);
    for (const nav of navs()) {
      expect(links(nav)).toEqual([
        ["Home", "/en"],
        ["One card", "/en/now"],
        ["Birth card", "/en/birth-card"],
        // the feature's fixed English name (owner): "Four Pillars (Saju)" where a label names it
        ["Four Pillars (Saju)", "/en/saju/new"],
      ]);
    }
  });

  it("leaves out a tab whose path is not in the scope, whichever it is", () => {
    scope.less = ["/now"];
    render(<EnTabBar path="/" />);
    for (const nav of navs()) expect(links(nav).map(([label]) => label)).toEqual(["Home", "Birth card", "Four Pillars (Saju)"]);
  });

  it("marks only the active tab as the current page, in both variants", () => {
    scope.more = ALL;
    render(<EnTabBar path="/" active="now" />);
    for (const nav of navs()) {
      const current = [...nav.querySelectorAll("a")].filter((a) => a.getAttribute("aria-current") === "page");
      expect(current.map((a) => a.textContent)).toEqual(["One card"]);
    }
  });

  it("has the 한국어 link to the same page in Korean in the desktop header, beside the tabs, not in the phone bar (plan 1.4)", () => {
    scope.more = ALL;
    const { container } = render(<EnTabBar path="/saju/new" active="saju" />);
    const korean = [...container.querySelectorAll('a[hreflang="ko"]')];
    expect(korean.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("lang")])).toEqual([["한국어", "/saju/new", "ko"]]);
    expect(korean[0]?.closest("nav")).toBeNull();
    expect(korean[0]?.parentElement).toBe(screen.getByRole("link", { name: "Starlog home" }).parentElement);
    expectScopedLinks(container);
  });

  it("has the account island in the desktop header, before the 한국어 link: Account for a signed-in visitor, to /en/me (plan 1.6)", () => {
    onTestFinished(resetAccountForTests);
    setAccountForTests({ payments: true, login: true, owner: false, user: { nickname: "별손님", gift: null, unused: [], opening: [], google: true } });
    const { container } = render(<EnTabBar path="/" active="home" />);
    const account = screen.getByRole("link", { name: "Account" });
    expect(account.getAttribute("href")).toBe("/en/me");
    expect(account.closest("nav")).toBeNull();
    expect(account.parentElement).toBe(screen.getByRole("link", { name: "Starlog home" }).parentElement);
    expect(account.nextElementSibling?.getAttribute("hreflang")).toBe("ko");
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
    cleanup();
    setAccountForTests({ payments: true, login: true, owner: false, user: null });
    render(<EnTabBar path="/" active="home" />);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/en/login?next=%2Fen");
  });

  it("desktop only: the header without the bottom bar", () => {
    scope.more = ALL;
    render(<EnTabBar path="/" active="home" only="desktop" />);
    expect(navs()).toHaveLength(1);
  });

  it("has no Hangul and only links in the English scope, today and with every tab", () => {
    for (const more of [[], ALL]) {
      scope.more = more;
      const { container } = render(<EnTabBar path="/" active="home" />);
      expect(outsideKorean(container), more.join()).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("stays a server component, like the Korean TabBar: no client JS of its own", () => {
    // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
    const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
    expect(readFileSync(join(web, "components/layout/TabBar.en.tsx"), "utf8")).not.toMatch(/^\s*["']use client["']/);
  });
});
