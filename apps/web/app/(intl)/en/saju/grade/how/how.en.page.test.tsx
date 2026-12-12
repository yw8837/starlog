// @vitest-environment jsdom
import { GRADE_LETTERS, GRADE_POPULATION, SAJU_GRADE_RULE } from "@starlog/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EN_HOTLINES_LABEL } from "@/lib/i18n/crisis";
import type { Locale } from "@/lib/i18n/locales";
import { GRADE_NICKNAME_EN, GRADE_NOTICE_EN, gradeLineEn, yearNameEn } from "@/lib/sajuGrade.en";
import { GRADE_MEASURED, type DayMasterElement } from "@/lib/sajuGradeMeasured";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnGradeHowPage, { generateMetadata } from "./page";

/**
 * /en/saju/grade/how (plan 2026-12-02 5.5): app/(ko)/saju/grade/how/page.tsx in English, its copy in
 * content/i18n/en/gradeHow.json (from the drafts of content/i18n/en/drafts/grade.json), every measured number read from
 * lib/sajuGradeMeasured.ts as the Korean page reads it, the sources as text (Wikisource is no English page of the scope) and
 * the English helplines (CrisisContactsEn).
 */

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/en/saju/grade/how",
}));
vi.mock("next/link", () => ({
  default: ({ href, prefetch: _prefetch, children, ...rest }: { href: string; prefetch?: boolean; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/** The grade paths join the English scope with this task (lib/i18n/scope.ts EN_PATHS, added by the controller). */
const GRADE_PATHS = ["/saju/grade", "/saju/grade/:slug", "/saju/grade/how"];
vi.mock("@/lib/i18n/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n/scope")>();
  const { localizeHref } = await import("@/lib/i18n/paths");
  const match = (entry: string, path: string) => {
    const want = entry.split("/");
    const got = path.split("/");
    return want.length === got.length && want.every((segment, i) => segment === got[i] || (segment.startsWith(":") && got[i] !== ""));
  };
  const added = (locale: Locale, path: string) => locale === "en" && GRADE_PATHS.some((entry) => match(entry, path));
  return {
    ...actual,
    inScope: (locale: Locale, path: string) => actual.inScope(locale, path) || added(locale, path),
    hrefIn: (locale: Locale, href: string) => (added(locale, href.split(/[?#]/)[0] ?? "") ? localizeHref(locale, href) : actual.hrefIn(locale, href)),
  };
});

function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const PAID = /[₩$€£¥]|\b(?:KRW|SGD|MYR|USD)\b|\bprices?\b|\d\s*원|1,900|premium|unlock|\bpaid\b/i;
const ELEMENTS: Readonly<Record<DayMasterElement, string>> = { 목: "Wood (木)", 화: "Fire (火)", 토: "Earth (土)", 금: "Metal (金)", 수: "Water (水)" };
const percent = (x: number) => `${x.toFixed(1)}%`;
const count = (n: number) => n.toLocaleString("en");

/** What the page shows outside the parts marked Korean (the 한국어 link and the footer's Korean business values). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.textContent ?? "";
}

describe("/en/saju/grade/how, the grade's rules in English (plan 2026-12-02 5.5)", () => {
  it("has the Korean page's sections in order, the rule version, and each grade's nickname and card line", () => {
    const { container } = render(<EnGradeHowPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("How your Four Pillars grade is calculated");
    expect(screen.getByRole("heading", { level: 1 }).closest("header")!.textContent).toContain(`version ${SAJU_GRADE_RULE.id}, ${SAJU_GRADE_RULE.date}`);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "What we look at",
      "Three parts, added in an 18 : 12 : 70 mix",
      "The exact formula",
      "What we leave out on purpose",
      "Possible Four Pillars (Saju) charts",
      "The measured distribution",
      "Sources",
      "Same input, same result",
    ]);
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    for (const g of GRADE_LETTERS) expect(items).toContain(`${g} · ${GRADE_NICKNAME_EN[g]}: ${gradeLineEn(g)}`);
    expect(screen.getByText(GRADE_NOTICE_EN)).toBeTruthy();
    const text = outsideKorean(container);
    expect(text).not.toMatch(HANGUL);
    expect(text).not.toMatch(PAID);
    // the drafts' two slips: the nicknames are the moon's, and the details on the card are called "How is the grade worked out?"
    expect(text).toContain("the moon nicknames");
    expect(text).not.toContain("month nicknames");
    expect(text).toContain('The top % in "How is the grade worked out?"');
  });

  it("stays free of anything paid with sales or the notify form on: the rules page is no lock spot (plan 2026-12-07 task 8.6, design 4: the lock sits on the grade card's page)", () => {
    for (const [pages, notify, sales] of [["1", "", "1"], ["1", "1", "1"], ["", "1", ""]] as const) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", pages);
      vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", notify);
      vi.stubEnv("NEXT_PUBLIC_EN_SALES", sales);
      const label = `pages=${pages} notify=${notify} sales=${sales}`;
      const { container } = render(<EnGradeHowPage />);
      expect(container.querySelectorAll("[data-en-lock], form"), label).toHaveLength(0);
      expect(outsideKorean(container), label).not.toMatch(PAID);
      cleanup();
    }
  });

  it("reads every measured number from lib/sajuGradeMeasured.ts and the population from @starlog/core", () => {
    const { container } = render(<EnGradeHowPage />);
    const { known, unknown } = GRADE_MEASURED;
    const text = container.textContent ?? "";
    expect(text).toContain(`If you know your birth hour: ${count(GRADE_POPULATION.hourKnown)} = 60 years × 12 months × 60 days × 13 hours.`);
    expect(text).toContain(`If you don't: ${count(GRADE_POPULATION.hourUnknown)} = 60 years × 12 months × 60 days.`);
    expect(text).toContain(`against all 60 yearly pillars (11 November 2026). That's ${count(known.size)} charts when the birth hour is known and ${count(unknown.size)} when it isn't.`);
    expect(text).toContain(`by at most ${known.maxGapFromTarget}% of all charts (${unknown.maxGapFromTarget}% without the birth hour)`);
    expect(text).toContain(`at least ${percent(known.someSTenYears)} of charts get an S at least once, and at most ${percent(known.noBrightTenYears)} never get an S or an A (${percent(unknown.someSTenYears)} and ${percent(unknown.noBrightTenYears)} without the birth hour)`);
    expect(text).toContain(`${percent(known.kinds[2])} of charts get three different grades and ${percent(known.kinds[3])} get all four`);
    expect(text).toContain(`(Wood · Fire · Earth · Metal · Water): ${known.meanS.map(percent).join(" · ")}`);
    expect(text).toContain(`The ${known.neverBright} charts whose eight characters are all Earth (土)`);

    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(6);
    const shown = [
      ...([2026, 2027, 2028] as const).map((year) => ({ year, population: known, label: `birth hour known, ${count(known.size)} charts` })),
      ...([2026, 2027, 2028] as const).map((year) => ({ year, population: unknown, label: `birth hour unknown, ${count(unknown.size)} charts` })),
    ];
    shown.forEach(({ year, population, label }, i) => {
      const table = tables[i]!;
      expect(table.querySelector("caption")!.textContent).toBe(`${yearNameEn(year)}: grade share by Day Master (${label})`);
      expect([...table.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual(["Day Master", ...GRADE_LETTERS]);
      const rows = [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((cell) => cell.textContent));
      expect(rows).toEqual((Object.keys(ELEMENTS) as DayMasterElement[]).map((e) => [ELEMENTS[e], ...population.years[year][e].map(percent)]));
    });
    // the hour-unknown tables stay folded, as on the Korean page
    expect(tables[3]!.closest("details")!.querySelector("summary")!.textContent).toBe(`Birth hour unknown (${count(unknown.size)} charts)`);
  });

  it("lists the sources as text with their marks, links only English pages of the scope, and ends with the English helplines", () => {
    const { container } = render(<EnGradeHowPage />);
    expect(screen.getAllByText("Checked against the original")).toHaveLength(4);
    expect(screen.getAllByText("Starlog's own rule")).toHaveLength(3);
    expect(screen.getAllByText("Source not confirmed")).toHaveLength(3);
    const sources = screen.getByRole("heading", { name: "Sources" }).closest("section")!;
    expect(sources.querySelectorAll("a")).toHaveLength(0);
    expect(sources.textContent).toContain("五行大義, vol. 2, ch. 5, 論配支幹");

    const helplines = screen.getByRole("list", { name: EN_HOTLINES_LABEL });
    for (const link of helplines.querySelectorAll("a")) expect(link.getAttribute("href") ?? "").toMatch(/^tel:\+?[\d-]+$|^https:\/\/findahelpline\.com\/$/);
    const rest = container.cloneNode(true) as HTMLElement;
    rest.querySelector(`[aria-label="${EN_HOTLINES_LABEL}"]`)!.parentElement!.remove();
    expectScopedLinks(rest);

    const main = within(container.querySelector("main")!);
    expect(main.getByRole("link", { name: /^See my grade/ }).getAttribute("href")).toBe("/en/saju/grade");
    expect(main.getByRole("link", { name: /Back to the grade card/ }).getAttribute("href")).toBe("/en/saju/grade");
    expect(container.querySelector('a[href*="evidence"]')).toBeNull();
  });

  it("has English metadata and its own canonical; a 404 in a build that does not route English", async () => {
    expect(await generateMetadata()).toEqual({
      title: "How the Four Pillars (Saju) grade is worked out · The rules and the measured distribution",
      description:
        "Every rule behind this year's Four Pillars grade. It looks only at the elements of the visible characters and the year's pillar, and leaves out the judgments that differ from school to school. The distribution measured over 561,600 possible charts and the sources are written out too.",
      alternates: { canonical: "/en/saju/grade/how" },
    });
    build(undefined, undefined);
    expect(() => EnGradeHowPage()).toThrow(expect.objectContaining({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" }));
    expect(await generateMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});
