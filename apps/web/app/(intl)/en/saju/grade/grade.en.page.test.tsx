// @vitest-environment jsdom
import { computeChart, gradeChartOf, type GradeChart } from "@starlog/core";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import type { Locale } from "@/lib/i18n/locales";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { compareFacts, currentGradeYear, gradeChips, gradeForYear, gradeSlug, gradeStaticSlugs, nextBrightFacts, parseGradeSlug, percentileFacts } from "@/lib/sajuGrade";
import { GRADE_FIXED_LINE_EN, GRADE_NICKNAME_EN, GRADE_NOTICE_EN, compareLineEn, gradeLineEn, gradeObservationsEn, nextBrightLineEn, percentileTextEn, yearNameEn } from "@/lib/sajuGrade.en";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnGradePage, { generateMetadata } from "./page";
import EnSharedGradePage, { dynamicParams, generateMetadata as sharedMetadata, generateStaticParams } from "./[slug]/page";

/**
 * /en/saju/grade and /en/saju/grade/<slug> (plan 2026-12-02 5.5): the Korean screens' card, computed in the browser from the
 * birth the English form saved (starlog.saju-profile, read with sanitizeSajuFormIntl), in English, with nothing paid and no
 * link outside the English scope.
 */

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/en/saju/grade",
}));
vi.mock("next/link", () => ({
  default: ({ href, prefetch: _prefetch, children, ...rest }: { href: string; prefetch?: boolean; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/**
 * The grade paths join the English scope with this task (lib/i18n/scope.ts EN_PATHS, added by the controller); /saju/new is
 * the English form's (5.1), in EN_PATHS too, on or off per test (`less` takes a path out).
 */
const scope = vi.hoisted(() => ({ more: [] as string[], less: [] as string[] }));
vi.mock("@/lib/i18n/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n/scope")>();
  const { localizeHref } = await import("@/lib/i18n/paths");
  const match = (entry: string, path: string) => {
    const want = entry.split("/");
    const got = path.split("/");
    return want.length === got.length && want.every((segment, i) => segment === got[i] || (segment.startsWith(":") && got[i] !== ""));
  };
  const added = (locale: Locale, path: string) => locale === "en" && scope.more.some((entry) => match(entry, path));
  const removed = (locale: Locale, path: string) => locale === "en" && scope.less.includes(path);
  return {
    ...actual,
    inScope: (locale: Locale, path: string) => !removed(locale, path) && (actual.inScope(locale, path) || added(locale, path)),
    hrefIn: (locale: Locale, href: string) => (added(locale, href.split(/[?#]/)[0] ?? "") ? localizeHref(locale, href) : actual.hrefIn(locale, href)),
  };
});

const GRADE_PATHS = ["/saju/grade", "/saju/grade/:slug", "/saju/grade/how"];

function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

let requests: string[] = [];
beforeEach(() => {
  scope.more = [...GRADE_PATHS, "/saju/new"];
  scope.less = [];
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  build(undefined, "en");
  requests = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), { headers: { "content-type": "image/png" } });
  });
  window.history.replaceState(null, "", "/en/saju/grade");
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (navigator as { share?: unknown }).share;
  delete (navigator as { canShare?: unknown }).canShare;
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
/** A price, a paid product or the premium rows in any form an English screen could show them. */
const PAID = /[₩$€£¥]|\b(?:KRW|SGD|MYR|USD)\b|\bprices?\b|\d\s*원|1,900|premium|unlock|\bpaid\b/i;

/** A birth in Singapore, saved as the English form saves it (SajuForm JSON under starlog.saju-profile). */
const SINGAPORE: SajuForm = { ...DEFAULT_SAJU_FORM, year: 1995, month: 6, day: 1, timeKnown: true, hour: 14, minute: 30, placeId: "sg-singapore" };
const save = (form: SajuForm) => localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(form));
const gradeChartFor = (form: SajuForm): GradeChart => gradeChartOf(computeChart(toSajuInputIntl(form)));
const EXAMPLE: SajuForm = { ...DEFAULT_SAJU_FORM, year: 1991, month: 5, day: 20 };

/** What an English screen shows outside the parts marked Korean (the 한국어 link and the footer's Korean business values). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const card = () => screen.getAllByRole("figure")[0]!;
const params = (slug: string) => ({ params: Promise.resolve({ slug }) }) as never;

describe("/en/saju/grade, the English grade card (plan 2026-12-02 5.5)", () => {
  it("without a saved birth: the example (20 May 1991, hour unknown) labelled Example, its lines in English, and the way to the English form", async () => {
    const { container } = render(<EnGradePage />);
    const year = currentGradeYear();
    const gc = gradeChartFor(EXAMPLE);
    const shown = gradeForYear(gc, year);
    await waitFor(() => expect(card().textContent).toContain("Example"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("This year's Four Pillars (Saju) grade");
    expect(card().textContent).toContain(`${yearNameEn(year)} · This year's Four Pillars grade`);
    expect(card().textContent).toContain(GRADE_NICKNAME_EN[shown.grade]);
    expect(card().textContent).toContain(gradeLineEn(shown.grade));
    expect(card().textContent).toContain("starlog.yeolmaeapps.kr");
    expect(screen.getByText("This example is worked out for a birth on 20 May 1991 (birth hour unknown).")).toBeTruthy();
    expect(screen.getByText(GRADE_FIXED_LINE_EN)).toBeTruthy();
    for (const line of gradeObservationsEn(gc, year)) expect(screen.getByText(line)).toBeTruthy();
    expect(screen.getByText(nextBrightLineEn(nextBrightFacts(gc, year, year + 9)))).toBeTruthy();
    expect(within(document.getElementById("find")!).getByRole("link", { name: /Find my grade/ }).getAttribute("href")).toBe("/en/saju/new?next=grade");
    // the example is nobody's: no share
    expect(screen.queryByRole("region", { name: "Share my grade" })).toBeNull();
    expect(screen.getByText(GRADE_NOTICE_EN)).toBeTruthy();
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expect(container.textContent).not.toMatch(PAID);
    expectScopedLinks(container);
    expect(requests).toEqual([]);
  });

  it("leaves the way to the form out while /saju/new is not an English page", async () => {
    scope.more = [...GRADE_PATHS];
    scope.less = ["/saju/new"];
    const { container } = render(<EnGradePage />);
    await waitFor(() => expect(card().textContent).toContain("Example"));
    expect(screen.queryByRole("link", { name: /Find my grade/ })).toBeNull();
    expectScopedLinks(container);
  });

  it("with a birth in Singapore saved by the English form: that birth's card, ten chips, share, and nothing about the birth in a request or the address", async () => {
    save(SINGAPORE);
    const { container } = render(<EnGradePage />);
    const year = currentGradeYear();
    const gc = gradeChartFor(SINGAPORE);
    const own = gradeForYear(gc, year);
    await waitFor(() => expect(card().textContent).toContain(GRADE_NICKNAME_EN[own.grade]));
    expect(card().textContent).not.toContain("Example");
    expect(document.getElementById("find")).toBeNull();
    const chips = within(screen.getByRole("group", { name: "Grades for 10 years" })).getAllByRole("button");
    expect(chips.map((chip) => chip.getAttribute("aria-label"))).toEqual(gradeChips(gc, year).map((chip) => `${chip.year}: grade ${chip.grade}`));
    expect(chips[0]!.getAttribute("aria-pressed")).toBe("true");
    for (const line of gradeObservationsEn(gc, year)) expect(screen.getByText(line)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Share my grade" })).toBeTruthy();
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expect(container.textContent).not.toMatch(PAID);
    expectScopedLinks(container);
    expect(requests).toEqual([]);
    expect(window.location.href).not.toContain("1995");
  });

  it("with sales or the notify form on: exactly one lock below the card (the Four Pillars reading, priced, one way on), still no Hangul; a friend's card has none (plan 2026-12-07 task 8.6)", async () => {
    for (const [pages, notify, sales] of [["1", "", "1"], ["1", "1", ""], ["", "1", ""]] as const) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", pages);
      vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", notify);
      vi.stubEnv("NEXT_PUBLIC_EN_SALES", sales);
      const label = `pages=${pages} notify=${notify} sales=${sales}`;
      window.history.replaceState(null, "", "/en/saju/grade");
      const { container } = render(<EnGradePage />);
      await waitFor(() => expect(card().textContent).toContain("Example"));
      const locks = [...container.querySelectorAll("[data-en-lock]")];
      expect(locks.map((lock) => lock.getAttribute("data-en-lock")), label).toEqual(["saju"]);
      expect(locks[0]!.querySelector("h2")?.textContent, label).toBe("Why this grade: your full reading");
      expect(locks[0]!.textContent, label).toMatch(PAID);
      expect([locks[0]!.querySelectorAll("a[href^='/en/pay/checkout']").length, locks[0]!.querySelectorAll("form").length], label).toEqual(sales ? [1, 0] : [0, 1]);
      expect(outsideKorean(container), label).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();

      window.history.replaceState(null, "", "/en/saju/grade/2027-a");
      const shared = render(await EnSharedGradePage(params("2027-a")));
      expect(shared.container.querySelectorAll("[data-en-lock]"), label).toHaveLength(0);
      expect(shared.container.textContent, label).not.toMatch(PAID);
      cleanup();
    }
  });

  it("a chip shows that year's card and puts only ?y= in the address", async () => {
    save(SINGAPORE);
    render(<EnGradePage />);
    const year = currentGradeYear();
    const gc = gradeChartFor(SINGAPORE);
    const later = gradeForYear(gc, year + 3);
    await waitFor(() => expect(screen.getByRole("group", { name: "Grades for 10 years" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: `${year + 3}: grade ${later.grade}` }));
    await waitFor(() => expect(card().textContent).toContain(`${yearNameEn(year + 3)} · Four Pillars grade`));
    expect(card().textContent).toContain(GRADE_NICKNAME_EN[later.grade]);
    expect(window.location.search).toBe(`?y=${year + 3}`);
    for (const line of gradeObservationsEn(gc, year + 3)) expect(screen.getByText(line)).toBeTruthy();
  });

  it("opens on the year in ?y= when it is one of the ten chips", async () => {
    save(SINGAPORE);
    const year = currentGradeYear();
    window.history.replaceState(null, "", `/en/saju/grade?y=${year + 2}`);
    render(<EnGradePage />);
    await waitFor(() => expect(card().textContent).toContain(`${yearNameEn(year + 2)} · Four Pillars grade`));
  });

  it("shares the English card's address and words (no Kakao), and the English story picture, never the birth", async () => {
    save(SINGAPORE);
    const shared: ShareData[] = [];
    Object.assign(navigator, { share: vi.fn(async (data: ShareData) => void shared.push(data)), canShare: vi.fn(() => true) });
    render(<EnGradePage />);
    const year = currentGradeYear();
    const own = gradeForYear(gradeChartFor(SINGAPORE), year);
    const slug = gradeSlug(year, own.grade);
    const region = await screen.findByRole("region", { name: "Share my grade" });
    fireEvent.click(within(region).getByRole("button", { name: /^Share my grade/ }));
    await waitFor(() => expect(shared).toHaveLength(1));
    expect(shared[0]).toEqual({ title: "Starlog", text: `My Four Pillars grade this year: ${own.grade} · ${GRADE_NICKNAME_EN[own.grade]}. What's yours?`, url: `https://starlog.yeolmaeapps.kr/en/saju/grade/${slug}` });
    fireEvent.click(within(region).getByRole("button", { name: "Story image (9:16)" }));
    await waitFor(() => expect(shared).toHaveLength(2));
    expect(requests).toEqual([`/api/og/saju-grade/${slug}?lang=en&size=story`]);
    expect(shared[1]!.files?.[0]?.name).toBe(`starlog-saju-grade-${slug}-story-en.png`);
    expect(shared[1]!.url).toBe(`https://starlog.yeolmaeapps.kr/en/saju/grade/${slug}`);
    expect(within(region).getByText("Your name and birth date aren't included")).toBeTruthy();
    for (const data of shared) expect(JSON.stringify({ text: data.text, url: data.url })).not.toMatch(/1995|sg-singapore|HANGUL/);
  });

  it("copies the link where there is no share sheet, and shows it to copy by hand when the copy is refused", async () => {
    save(SINGAPORE);
    const writeText = vi.fn(async () => {
      throw new Error("denied");
    });
    Object.assign(navigator, { clipboard: { writeText } });
    render(<EnGradePage />);
    const region = await screen.findByRole("region", { name: "Share my grade" });
    fireEvent.click(within(region).getByRole("button", { name: /^Share my grade/ }));
    await waitFor(() => expect(within(region).getByText("Couldn't copy the link")).toBeTruthy());
    const field = within(region).getByLabelText("Press and hold the link to copy it") as HTMLInputElement;
    expect(field.value).toMatch(/^https:\/\/starlog\.yeolmaeapps\.kr\/en\/saju\/grade\/20\d\d-[sabc]$/);
  });

  it("how the grade is worked out: the rule, the rule's version, the top % (loaded when opened) and the link to the English rule page", async () => {
    save(SINGAPORE);
    render(<EnGradePage />);
    const year = currentGradeYear();
    const gc = gradeChartFor(SINGAPORE);
    const details = (await screen.findByText("How is the grade worked out?")).closest("details")!;
    expect(within(details).getByRole("link", { name: "See the full rules →" }).getAttribute("href")).toBe("/en/saju/grade/how");
    expect(details.textContent).toContain("Rule version starlog-grade-v1 · 2026-11-11.");
    details.open = true;
    fireEvent(details, new Event("toggle"));
    const text = percentileTextEn(await percentileFacts(gc, year));
    await waitFor(() => expect(details.textContent).toContain(text));
    expect(details.textContent).not.toMatch(HANGUL);
  });

  it("shows the example for a birth abroad when births abroad are off (the English form's sanitizer refuses it)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    // a raw value no earlier test saved: the store re-reads only when the saved text changes (the flag is fixed per build)
    save({ ...SINGAPORE, minute: 31 });
    render(<EnGradePage />);
    await waitFor(() => expect(card().textContent).toContain("Example"));
  });

  it("has English metadata and its own canonical; a 404 in a build that does not route English", async () => {
    expect(await generateMetadata()).toEqual({
      title: "This year's Four Pillars (Saju) grade · Free, no sign-in needed",
      description:
        "A grade card worked out by fixed rules: how evenly the energy coming in this year fills the five elements in your chart. Your birth details are worked out only on this device, and every rule is published. It's a calculation for fun.",
      alternates: { canonical: "/en/saju/grade" },
    });
    build(undefined, undefined);
    expect(() => EnGradePage()).toThrow(expect.objectContaining({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" }));
    expect(await generateMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});

describe("/en/saju/grade/<slug>, a shared card in English", () => {
  it("builds the same 40 cards ahead as the Korean page and renders the rest of 2026–2085 on demand", () => {
    expect(generateStaticParams()).toEqual(gradeStaticSlugs().map((slug) => ({ slug })));
    expect(dynamicParams).toBe(true);
  });

  it("shows the friend's card, the fixed line, the notice and the rules, all in English; without a saved birth, See my grade leads to the English form", async () => {
    window.history.replaceState(null, "", "/en/saju/grade/2027-a");
    const { container } = render(await EnSharedGradePage(params("2027-a")));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("A friend's Four Pillars grade");
    const friend = card();
    expect(friend.textContent).toContain("Friend's grade");
    expect(friend.textContent).toContain(`${yearNameEn(2027)} · `);
    expect(friend.textContent).toContain("Waxing Moon Sajuju");
    expect(friend.textContent).toContain(gradeLineEn("A"));
    expect(screen.getByText(GRADE_FIXED_LINE_EN)).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("link", { name: /See my grade/ }).getAttribute("href")).toBe("/en/saju/new"));
    expect(screen.getByRole("link", { name: "See the rules" }).getAttribute("href")).toBe("/en/saju/grade/how");
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe("/saju/grade/2027-a");
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expect(container.textContent).not.toMatch(PAID);
    expectScopedLinks(container);
  });

  it("with a saved birth: See my grade shows the compare line and my card for the same year, nothing sent", async () => {
    save(SINGAPORE);
    render(await EnSharedGradePage(params("2027-a")));
    const gc = gradeChartFor(SINGAPORE);
    const mine = gradeForYear(gc, 2027);
    fireEvent.click(await screen.findByRole("button", { name: /See my grade/ }));
    const region = await screen.findByRole("region", { name: "My grade" });
    expect(within(region).getByText(compareLineEn(compareFacts("A", gc, 2027)))).toBeTruthy();
    const myCard = within(region).getByRole("figure");
    expect(myCard.textContent).toContain("My grade");
    expect(myCard.textContent).toContain(GRADE_NICKNAME_EN[mine.grade]);
    expect(within(region).getByRole("link", { name: "See my grade in detail →" }).getAttribute("href")).toBe("/en/saju/grade?y=2027");
    expect(requests).toEqual([]);
    expectScopedLinks(document.body);
  });

  it("has the card's English title, description, canonical and link preview (?lang=en)", async () => {
    const card2027 = parseGradeSlug("2027-a")!;
    const meta = await sharedMetadata(params("2027-a"));
    expect(meta).toMatchObject({
      title: `This year's Four Pillars (Saju) grade · ${yearNameEn(2027)} A Waxing Moon Sajuju`,
      description: `A friend's ${yearNameEn(2027)} Four Pillars grade. You can see yours too, free and with no sign-in needed. It's a calculation for fun.`,
      alternates: { canonical: "/en/saju/grade/2027-a" },
      openGraph: { images: [{ url: "/api/og/saju-grade/2027-a?lang=en", width: 1200, height: 630, alt: `${yearNameEn(2027)} Four Pillars grade A · Waxing Moon Sajuju · Starlog` }] },
    });
    expect(card2027.grade).toBe("A");
    expect(JSON.stringify(meta)).not.toMatch(HANGUL);
  });

  it("is the English 404 for an address that is no card, and a 404 in a build that does not route English", async () => {
    await expect(EnSharedGradePage(params("2026-d"))).rejects.toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await sharedMetadata(params("2026-d"))).toMatchObject({ robots: { index: false, follow: false } });
    expect(JSON.stringify(await sharedMetadata(params("2026-d")))).not.toMatch(HANGUL);
    build(undefined, undefined);
    await expect(EnSharedGradePage(params("2027-a"))).rejects.toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await sharedMetadata(params("2027-a"))).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});
