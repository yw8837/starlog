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
  it("leads with the hero card (landing-copy.md headline 2 + subhead 2): the one <h1>, the subline, the cat, and the big button to /en/now", () => {
    const { container } = render(<EnHome />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Pull one card. Read one line. No sign-up."]);
    const hero = screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement;
    expect(within(hero).getByText("78 cards, many played by cats and rabbits, plus the Korean Four Pillars (saju) in words anyone can follow.")).toBeTruthy();
    // the one primary action: the hero's button (the existing Button component) to the one-card page, scoped like every link
    const cta = within(hero).getByRole("link", { name: "Pull one card, free" });
    expect(cta.getAttribute("href")).toBe("/en/now");
    expect(container.querySelectorAll('a[href="/en/now"]').length).toBeGreaterThanOrEqual(1);
    const cat = within(hero).getByRole("img", { name: "Taronyang, the cat astrologer who reads the stars" });
    // the plush cut-out the Korean home's hook draws (components/characters/plush.tsx), no new art
    expect(cat.querySelector("image")?.getAttribute("href")).toMatch(/^\/characters\/cat-tarot-card\.v1-(?:300|600)\.webp$/);
  });

  it("puts the free line under the hero's button, never the word beta, no vendor or model name, no urgency", () => {
    const { container } = render(<EnHome />);
    const hero = screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement;
    const free = within(hero).getByText("Free, no sign-up, worked out by fixed rules.");
    // under the button: the hero's link to /en/now comes before the free line in the document
    const cta = within(hero).getByRole("link", { name: "Pull one card, free" });
    expect(cta.compareDocumentPosition(free) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.textContent).not.toMatch(/\bbeta\b|\b(?:GPT|OpenAI|Claude|Anthropic|Gemini)\b|\b(?:hurry|limited|countdown|only today)\b/i);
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

  it("shows the three other free features as cards (title, one line of value, button label), each linking to its scoped page, and no link to a card taken out of the scope", () => {
    const { container } = render(<EnHome />);
    const cards = [...within(rowList() as HTMLElement).getAllByRole("link")].map((a) => [a.querySelector("strong")?.textContent, a.getAttribute("href"), a.querySelector("[data-card-body]")?.textContent, a.querySelector("[data-card-go]")?.textContent]);
    expect(cards).toEqual([
      ["Your birth card", "/en/birth-card", "Your birth date leads to one of the 22 Major Arcana. It only takes addition.", "Find my birth card"],
      ["Your Four Pillars (Saju)", "/en/saju/new", "Your chart from the date, time and place you were born.", "See my Four Pillars chart"],
      ["This year's grade card", "/en/saju/grade", "A grade worked out by fixed rules: how evenly this year fills the five elements in your chart.", "Find my grade"],
    ]);
    expectScopedLinks(container);
    cleanup();
    scope.less = ["/saju/new", "/saju/grade"];
    const { container: fewer } = render(<EnHome />);
    for (const path of scope.less) expect(fewer.querySelector(`a[href="/en${path}"]`), path).toBeNull();
    expect([...within(rowList() as HTMLElement).getAllByRole("link")].map((a) => a.getAttribute("href"))).toEqual(["/en/birth-card"]);
  });

  it("takes the hero's button out with /now, and keeps the cards", () => {
    scope.less = ["/now"];
    const { container } = render(<EnHome />);
    expect(container.querySelector('a[href="/en/now"]')).toBeNull();
    expect([...within(rowList() as HTMLElement).getAllByRole("link")].map((a) => a.getAttribute("href"))).toEqual(["/en/birth-card", "/en/saju/new", "/en/saju/grade"]);
  });

  it("has no card for /now (it is the hero's button): the cards list holds the three features only", () => {
    scope.more = ROWS;
    render(<EnHome />);
    expect([...within(rowList() as HTMLElement).getAllByRole("link")].map((a) => a.getAttribute("href"))).toEqual(["/en/birth-card", "/en/saju/new", "/en/saju/grade"]);
  });

  it("has no Hangul outside the parts marked Korean, no price, and only links in the English scope, today and with every row", () => {
    for (const more of [[], ROWS]) {
      scope.more = more;
      const { container } = render(<EnHome />);
      expect(outsideKorean(container), more.join()).not.toMatch(HANGUL);
      expect(container.textContent, more.join()).not.toMatch(PRICE);
      // no lock while sales and the notify form are off (plan 2026-12-07 task 8.6)
      expect(container.querySelectorAll("[data-en-lock]"), more.join()).toHaveLength(0);
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("with the commerce pages on: one product row (each reading's name and dollar price, linking to its sample on /en/pricing), no lock, no buy button; the notify flag alone changes nothing (plan 2026-12-07 task 8.6, design 4)", () => {
    const names = ["Tarot reading", "Four Pillars (Saju) reading", "Deep tarot (10-card Celtic Cross)", "Compatibility: how you two work together", "Your 2027: themes to watch", "2027 + Compatibility set"];
    const prices = ["$3.99", "$9.99", "$7.99", "$9.99", "$12.99", "$19.99"];
    const ids = ["tarot", "saju", "tarot-deep", "match", "newyear-2027", "set-2027"];
    for (const [notify, sales] of [["", ""], ["1", ""], ["", "1"], ["1", "1"]] as const) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
      vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", notify);
      vi.stubEnv("NEXT_PUBLIC_EN_SALES", sales);
      const label = `notify=${notify} sales=${sales}`;
      const { container } = render(<EnHome />);
      const row = screen.getByRole("list", { name: "Readings and prices" });
      // the free line stays with the free rows: it comes before the paid row, which is a block of its own after it, under a
      // visible heading of its own (review S4)
      const free = screen.getByText("Free, no sign-up, worked out by fixed rules.");
      const block = row.closest("section")!;
      expect(block.contains(free), label).toBe(false);
      expect(free.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING, label).toBeTruthy();
      // the free line sits in the hero card now, above the cards and the paid block (which stays a section of its own)
      expect(free.closest("section"), label).toBe(screen.getByRole("heading", { level: 1 }).closest("section"));
      const heading = within(block).getByRole("heading", { level: 2 });
      expect(heading.textContent, label).toBe("Readings and prices");
      expect(block.firstElementChild, label).toBe(heading);
      expect(screen.getByRole("region", { name: "Readings and prices" }), label).toBe(block);
      const links = within(row).getAllByRole("link");
      expect(links.map((a) => a.getAttribute("href")), label).toEqual(ids.map((id) => `/en/pricing#sample-${id}`));
      expect(links.map((a) => a.textContent), label).toEqual(names.map((name, i) => `${name} · ${prices[i]}`));
      expect(container.querySelectorAll("[data-en-lock]"), label).toHaveLength(0);
      expect(screen.getByRole("main").querySelectorAll("form"), label).toHaveLength(0);
      expect(within(row).queryAllByRole("button"), label).toEqual([]);
      expect(within(screen.getByRole("main")).queryAllByRole("button").map((b) => b.textContent ?? "").filter((t) => /\b(?:buy|purchase|checkout|pay|get the full)\b/i.test(t)), label).toEqual([]);
      expect([...container.querySelectorAll("a[href]")].filter((a) => /pay|checkout|order/i.test(a.getAttribute("href") ?? "")), label).toEqual([]);
      expect(row.textContent, label).not.toMatch(/\b(?:countdown|timer|hurry|limited|left|discount|deal|save|was|score)\b|%/i);
      expect(outsideKorean(container), label).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();
    }
    // the notify form alone, without the commerce pages: today's home, no row, no lock, no price
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_SALES", "");
    const { container } = render(<EnHome />);
    expect(screen.queryByRole("list", { name: "Readings and prices" })).toBeNull();
    expect(container.querySelectorAll("[data-en-lock]")).toHaveLength(0);
    expect(container.textContent).not.toMatch(PRICE);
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
    fireEvent.click(screen.getByLabelText("Taronyang, the cat astrologer who reads the stars"));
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
