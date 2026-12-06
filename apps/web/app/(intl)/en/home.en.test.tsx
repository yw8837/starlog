// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { Locale } from "@/lib/i18n/locales";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnHome from "./page";

/**
 * Paths a test adds to the English scope, as later stages will, or takes out of it (lib/i18n/scope.ts EN_PATHS: /, /login,
 * /me, /privacy, /terms, the birth card, /now, the Four Pillars form and chart and the grade card's pages today).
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

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

beforeEach(() => {
  scope.more = [];
  scope.less = [];
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
/** A price in any form an English screen could show one: a currency sign or code, "price", or a Korean 원 amount. */
const PRICE = /[₩$€£¥]|\b(?:KRW|SGD|MYR|USD)\b|\bprices?\b|\d\s*원/i;
const ROWS = ["/now", "/birth-card", "/saju/new", "/saju/grade"];

/** What an English screen shows outside the parts marked Korean (lang="ko" data-i18n-allow="ko", and the 한국어 link). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const rowList = () => screen.queryByRole("list", { name: "Start here" });

describe("the English home (plan 2026-12-02 Stage 1.5)", () => {
  it("leads with the site's name as its one <h1>, one line, and the cat (the Korean home's own character)", () => {
    render(<EnHome />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Starlog"]);
    expect(screen.getByText("Tarot and the Four Pillars, explained in plain words")).toBeTruthy();
    const cat = screen.getByRole("img", { name: "Taroro, the cat astrologer who reads the stars" });
    // the plush cut-out the Korean home's hook draws (components/characters/plush.tsx), no new art
    expect(cat.querySelector("image")?.getAttribute("href")).toMatch(/^\/characters\/cat-tarot-card\.v1-(?:300|600)\.webp$/);
  });

  it("says once that it is free, needs no sign-up and is worked out by fixed rules", () => {
    render(<EnHome />);
    expect(screen.getAllByText("Free, no sign-up, worked out by fixed rules.")).toHaveLength(1);
  });

  it("has the English tab bar (home active) and the English footer, both for this page", () => {
    render(<EnHome />);
    const header = screen.getByRole("banner");
    // the header's pill and the phone bar's tab (four tabs in the scope today: Home, One card, Birth card and Four Pillars)
    expect(within(header).getAllByRole("link", { name: "Home" }).map((a) => a.getAttribute("aria-current"))).toEqual(["page", "page"]);
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe("/");
  });

  it("reserves room at the bottom for the phone tab bar only when the tab bar draws one (two tabs or more in the scope)", () => {
    const shell = (container: HTMLElement) => (container.firstElementChild as HTMLElement).className.split(" ");
    // Home alone: no bar
    scope.less = ["/birth-card", "/now", "/saju/new"];
    expect(shell(render(<EnHome />).container)).toEqual(["page-shell"]);
    cleanup();
    // Home and one more tab: a bar
    scope.less = ["/birth-card", "/now"];
    expect(shell(render(<EnHome />).container)).toEqual(["page-shell", "with-tabbar"]);
    cleanup();
    // today: Home, One card, Birth card and Four Pillars
    scope.less = [];
    expect(shell(render(<EnHome />).container)).toEqual(["page-shell", "with-tabbar"]);
  });

  it("shows no row while none of their pages is in the English scope, and no link to them", () => {
    scope.less = ROWS;
    const { container } = render(<EnHome />);
    expect(rowList()).toBeNull();
    for (const path of ROWS) expect(container.querySelector(`a[href="/en${path}"]`), path).toBeNull();
  });

  it("shows all four rows today, the rows whose pages are in the English scope, and no link to a row taken out of it", () => {
    const { container } = render(<EnHome />);
    const rows = [...within(rowList() as HTMLElement).getAllByRole("link")].map((a) => [a.querySelector("strong")?.textContent, a.getAttribute("href")]);
    expect(rows).toEqual([
      ["One card for right now", "/en/now"],
      ["Your birth card", "/en/birth-card"],
      ["Your Four Pillars (Saju)", "/en/saju/new"],
      ["This year's grade card", "/en/saju/grade"],
    ]);
    expectScopedLinks(container);
    cleanup();
    scope.less = ["/saju/new", "/saju/grade"];
    const { container: fewer } = render(<EnHome />);
    for (const path of scope.less) expect(fewer.querySelector(`a[href="/en${path}"]`), path).toBeNull();
  });

  it("shows each row once its path joins the scope: the one-card hook, birth card, Four Pillars, grade card", () => {
    scope.more = ROWS;
    render(<EnHome />);
    const rows = [...within(rowList() as HTMLElement).getAllByRole("link")].map((a) => [a.querySelector("strong")?.textContent, a.getAttribute("href")]);
    expect(rows).toEqual([
      ["One card for right now", "/en/now"],
      ["Your birth card", "/en/birth-card"],
      // the feature's fixed English name (owner) in the row's title; the hero line above is prose and keeps "the Four Pillars"
      ["Your Four Pillars (Saju)", "/en/saju/new"],
      ["This year's grade card", "/en/saju/grade"],
    ]);
    cleanup();
    scope.more = [];
    scope.less = ["/now"];
    render(<EnHome />);
    expect([...within(rowList() as HTMLElement).getAllByRole("link")].map((a) => a.getAttribute("href"))).toEqual(["/en/birth-card", "/en/saju/new", "/en/saju/grade"]);
  });

  it("has no Hangul outside the parts marked Korean, no price, and only links in the English scope, today and with every row", () => {
    for (const more of [[], ROWS]) {
      scope.more = more;
      const { container } = render(<EnHome />);
      expect(outsideKorean(container), more.join()).not.toMatch(HANGUL);
      expect(container.textContent, more.join()).not.toMatch(PRICE);
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("says what a sign-in that came back here brought (/en?login=<flag>, review L1), in the sign-in's English lines", async () => {
    onTestFinished(() => window.history.replaceState(null, "", "/"));
    for (const [flag, line] of [
      ["cancel", "You cancelled signing in."],
      ["failed", "We couldn't sign you in. Please try again."],
      ["closed", "New accounts can't be made right now."],
      ["unavailable", "Signing in isn't available right now. Please try again in a moment."],
      ["busy", "Too many requests just now. Please try again in a minute."],
      ["in-app", "Google sign-in doesn't work in an app's built-in browser. Open this page in Safari or Chrome."],
    ] as const) {
      window.history.replaceState(null, "", `/en?login=${flag}`);
      const { container } = render(<EnHome />);
      await waitFor(() => expect(screen.getByRole("status").textContent, flag).toBe(line));
      expect(outsideKorean(container), flag).not.toMatch(HANGUL);
      cleanup();
    }
    for (const search of ["?login=ok", "?login=nonsense", "?next=%2Fen", ""]) {
      window.history.replaceState(null, "", `/en${search}`);
      render(<EnHome />);
      expect(screen.getByRole("status").textContent, search).toBe("");
      cleanup();
    }
  });

  it("shows no Hangul after a tap on the cat or on any button (a character's tap bubble is Korean: review M1)", () => {
    const { container } = render(<EnHome />);
    fireEvent.click(screen.getByLabelText("Taroro, the cat astrologer who reads the stars"));
    for (const button of screen.queryAllByRole("button")) fireEvent.click(button);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("is still a 404 in a build that does not route English", () => {
    build(undefined, undefined);
    let thrown: unknown;
    try {
      EnHome();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
  });
});
