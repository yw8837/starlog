// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/lib/i18n/locales";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import type { SajuForm } from "@/lib/sajuForm";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnSajuChartPage, { generateMetadata } from "./page";

/**
 * /saju/new, /saju/chart and /saju/grade join the English scope (lib/i18n/scope.ts EN_PATHS) with their pages (plan
 * 2026-12-02 5.1, 5.3 and 5.5). Until the controller adds them there, the test adds them here, as SajuForm.en.test.tsx does.
 */
const scope = vi.hoisted(() => ({ more: ["/saju/new", "/saju/chart", "/saju/grade"] as string[] }));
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

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

const fetchSpy = vi.fn();

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  build(undefined, "en");
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  cleanup();
  fetchSpy.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const save = (form: SajuForm) => localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(form));
const SINGAPORE: SajuForm = { calendar: "solar", year: 1990, month: 6, day: 15, isLeapMonth: false, timeKnown: true, hour: 12, minute: 0, gender: "female", placeId: "sg-singapore" };

/** What an English screen shows outside the parts marked Korean (the 한국어 link and the footer's Korean business values). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const main = () => screen.getByRole("main");
const hrefsIn = (root: HTMLElement) => [...root.querySelectorAll("a[href]")].map((link) => link.getAttribute("href"));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const inputLine = (container: HTMLElement) => container.querySelector("[data-input-line]")?.textContent;

function renderPage() {
  return render(<EnSajuChartPage />);
}

/** Every English page: nothing Korean outside the marked parts, every link in the scope, nothing asked of the server. */
function expectEnglishPage(container: HTMLElement) {
  expect(outsideKorean(container)).not.toMatch(HANGUL);
  expectScopedLinks(container);
  expect(fetchSpy).not.toHaveBeenCalled();
}

describe("/en/saju/chart (plan 2026-12-02 5.3)", () => {
  it("a Singapore birth: the chart worked out in the browser, in English, with the input line and the way to the grade card", () => {
    save(SINGAPORE);
    const { container } = renderPage();
    expect(heading()).toBe("Your chart");
    expect(inputLine(container)).toBe("June 15, 1990 · 12:00 · Female · Singapore");
    expect(screen.getByRole("table", { name: /Four Pillars chart/ })).toBeTruthy();
    expect(main().textContent).toContain("Based on Singapore");
    expect(screen.getByRole("link", { name: /This year's grade card/ }).getAttribute("href")).toBe("/en/saju/grade");
    expect(screen.getByRole("link", { name: "Back to your birth details" }).getAttribute("href")).toBe("/en/saju/new");
    expect(screen.queryByText(/Example/)).toBeNull();
    expectEnglishPage(container);
  });

  it("nothing saved: the example chart, labelled Example and worked out for Seoul by its English name, and the way to the English form; no grade card", () => {
    const { container } = renderPage();
    expect(heading()).toBe("Example chart");
    expect(inputLine(container)).toBe("January 1, 1990 · Time unknown · Female · Seoul");
    expect(screen.getByRole("table", { name: /Four Pillars chart/ })).toBeTruthy();
    const own = screen.getByRole("region", { name: "What does your own chart look like?" });
    expect(within(own).getByRole("link", { name: "Enter my birth details" }).getAttribute("href")).toBe("/en/saju/new");
    expect(hrefsIn(main())).not.toContain("/en/saju/grade");
    expectEnglishPage(container);

    // The same with births abroad off: Seoul is in both builds.
    cleanup();
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    const off = renderPage();
    expect(heading()).toBe("Example chart");
    expect(screen.getByRole("table", { name: /Four Pillars chart/ })).toBeTruthy();
    expectEnglishPage(off.container);
  });

  it("time unknown: three pillars, the Hour column unknown, and nothing Korean", () => {
    save({ ...SINGAPORE, timeKnown: false, hour: null, minute: null });
    const { container } = renderPage();
    expect(heading()).toBe("Your chart");
    expect(inputLine(container)).toBe("June 15, 1990 · Time unknown · Female · Singapore");
    expect(screen.getByRole("table", { name: /Four Pillars chart/ }).textContent).toContain("Unknown");
    expect(screen.getByRole("link", { name: /This year's grade card/ })).toBeTruthy();
    expectEnglishPage(container);
  });

  it("links only to the English form, the grade card and the English footer's pages: no reading, topics, unlock, share or payment", () => {
    save(SINGAPORE);
    const { container } = renderPage();
    expect([...new Set(hrefsIn(main()))].sort()).toEqual(["/en/saju/grade", "/en/saju/new"]);
    // The only buttons: the 10-year and yearly switch of the luck pillars.
    expect(within(main()).queryAllByRole("button").map((button) => button.textContent)).toEqual(["10-year", "Yearly"]);
    // ("share" is the chart's own word: "Ten Gods share".)
    expect(main().textContent).not.toMatch(/unlock|full reading|topic|price|checkout|\$|log in|login|sign in/i);
    expectEnglishPage(container);
  });

  it("a lunar date the Korean form saved, at a Korean place the English form doesn't list: the date said as lunar, the place left out, never its Korean name", () => {
    save({ calendar: "lunar", year: 1990, month: 1, day: 1, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "male", placeId: "gyeonggi-gapyeong" });
    const { container } = renderPage();
    expect(heading()).toBe("Your chart");
    expect(inputLine(container)).toBe("Lunar 1990, month 1, day 1 · Time unknown · Male");
    expect(screen.getByRole("table", { name: /Four Pillars chart/ })).toBeTruthy();
    expect(main().textContent).not.toContain("Based on");
    expectEnglishPage(container);
  });

  it("a lunar leap month, and one not known to be leap or regular, are said so", () => {
    const lunar = { calendar: "lunar", year: 2023, month: 2, day: 15, timeKnown: true, hour: 12, minute: 0, gender: "female", placeId: "busan" } as const;
    save({ ...lunar, isLeapMonth: true });
    const { container } = renderPage();
    expect(inputLine(container)).toBe("Lunar 2023, month 2, day 15, leap month · 12:00 · Female · Busan");
    cleanup();
    save({ ...lunar, isLeapMonth: false, leapMonthUnknown: true });
    const unknown = renderPage();
    expect(inputLine(unknown.container)).toBe("Lunar 2023, month 2, day 15, leap or regular month not known · 12:00 · Female · Busan");
    expectEnglishPage(unknown.container);
  });

  it("could not be worked out: the reason in English and the way back to the English form, no grade card", () => {
    // 1987-05-10 02:30 in Seoul: the clocks skipped that hour for summer time.
    save({ calendar: "solar", year: 1987, month: 5, day: 10, isLeapMonth: false, timeKnown: true, hour: 2, minute: 30, gender: "female", placeId: "seoul" });
    const { container } = renderPage();
    expect(heading()).toBe("Your chart");
    expect(screen.getByRole("alert").textContent).toContain("On some days the clocks skipped ahead");
    expect(screen.getByRole("link", { name: "Check your details" }).getAttribute("href")).toBe("/en/saju/new");
    expect(hrefsIn(main())).not.toContain("/en/saju/grade");
    expectEnglishPage(container);
  });

  it("on the server, before the browser's profile is read: no chart, no example and no heading text, so nothing flashes", () => {
    save(SINGAPORE);
    const html = renderToString(<EnSajuChartPage />);
    expect(html).not.toContain("Four Pillars chart");
    expect(html).not.toContain("Example");
    expect(html).not.toContain("Your chart");
    expect(html).toContain('href="/en/saju/new"');
  });

  it("has English metadata and stays out of search, as the Korean chart does", async () => {
    expect(await generateMetadata()).toMatchObject({ title: "Your chart · Four Pillars (Saju)", robots: { index: false, follow: false } });
  });

  it("is a 404 in a build that does not route English", async () => {
    build(undefined, undefined);
    expect(() => EnSajuChartPage()).toThrow(expect.objectContaining({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" }));
    expect(await generateMetadata()).toMatchObject({ robots: { index: false } });
  });
});
