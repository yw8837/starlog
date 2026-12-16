// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import type { Locale } from "@/lib/i18n/locales";
import en from "@/lib/i18n/messages/en/sajuForm.json";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnSajuForm } from "./EnSajuForm";
import { enSajuProfileStore } from "./enSajuProfile";
import EnSajuNewPage, { generateMetadata } from "./page";

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: nav.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/en/saju/new",
}));

/**
 * /saju/new and /saju/chart join the English scope (lib/i18n/scope.ts EN_PATHS) with their pages: this one in plan 5.1, the
 * chart in 5.3. Until the controller adds them there, the test adds them here, the way home.en.test.tsx widens the scope.
 */
const scope = vi.hoisted(() => ({ more: ["/saju/new", "/saju/chart"] as string[] }));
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

/** An engine refusal the test makes computeChart throw (null: the real engine), for codes a solar form cannot reach on its own. */
const refuse = vi.hoisted(() => ({ code: null as null | "UNSUPPORTED_PLACE" | "NONEXISTENT_CIVIL_TIME" | "OUT_OF_RANGE" | "INVALID_POLICY" }));
vi.mock("@starlog/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@starlog/core")>();
  return {
    ...actual,
    computeChart: (...args: Parameters<typeof actual.computeChart>) => {
      if (refuse.code) throw new actual.SajuError(refuse.code, "한국어 문장");
      return actual.computeChart(...args);
    },
  };
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

beforeEach(() => {
  refuse.code = null;
  localStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  build(undefined, "en");
});
afterEach(() => {
  cleanup();
  nav.push.mockClear();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function renderForm() {
  return render(
    <LocaleProvider locale="en" messages={{}}>
      <EnSajuForm copy={en} />
    </LocaleProvider>,
  );
}

const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
const choose = (label: string, value: string) => fireEvent.change(select(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const optionTexts = (label: string) => [...select(label).options].map((option) => option.textContent);

function pickDate(year: string, month: string, day: string) {
  choose("Year of birth", year);
  choose("Month of birth", month);
  choose("Day of birth", day);
}
const agree = () => fireEvent.click(screen.getByRole("checkbox", { name: en.consent }));
const submit = () => press("See my chart");
const saved = () => JSON.parse(localStorage.getItem(SAJU_PROFILE_KEY) ?? "null") as unknown;
const alerts = () => screen.queryAllByRole("alert").map((alert) => alert.textContent);

describe("the English Four Pillars form (plan 2026-12-02 5.1)", () => {
  it("shows month names while the values stay the month numbers", () => {
    renderForm();
    const options = [...select("Month of birth").options].slice(1);
    expect(options.map((o) => o.textContent)).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(options.map((o) => o.value)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  });

  it("asks a solar date, the time or I don't know, gender as two options neither picked, and country then city; nothing Korean, no lunar choice", () => {
    const { container } = renderForm();
    expect(screen.getByRole("group", { name: "Date of birth" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/lunar|음력/i);
    for (const [label, first] of [
      ["Year of birth", "Year"],
      ["Month of birth", "Month"],
      ["Day of birth", "Day"],
      ["Country of birth", "Country"],
      ["City of birth", "City"],
    ] as const) {
      expect(select(label).options[0]?.textContent, label).toBe(first);
      expect(select(label).value, label).toBe("");
    }
    const time = screen.getByRole("group", { name: "Do you know your time of birth?" });
    expect(within(time).getByRole("button", { name: "I don't know" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByLabelText("Hour of birth, 24-hour clock")).toBeNull();
    for (const name of ["Female", "Male"]) expect(screen.getByRole("button", { name }).getAttribute("aria-pressed"), name).toBe("false");
    expect(screen.getByText("Used only to set which way your 10-year Luck Pillars run.")).toBeTruthy();
    expect(optionTexts("Country of birth")).toEqual([
      "Country", "United States", "United Kingdom", "Canada", "Australia", "Singapore", "Malaysia", "Japan", "Taiwan", "Hong Kong", "South Korea",
    ]);
    // No city before a country.
    expect(optionTexts("City of birth")).toEqual(["City"]);
    expect(screen.getByText("Birthplace coordinates © OpenStreetMap contributors (openstreetmap.org/copyright)")).toBeTruthy();
    expect((screen.getByRole("checkbox", { name: en.consent }) as HTMLInputElement).checked).toBe(false);
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("saves a Singapore birth as sg-singapore under the Korean form's key, readable by the English reader, and pushes /en/saju/chart", () => {
    renderForm();
    pickDate("1990", "5", "15");
    press("Female");
    choose("Country of birth", "SG");
    // A country with one place has it picked.
    expect(select("City of birth").value).toBe("sg-singapore");
    agree();
    submit();
    const form = { calendar: "solar", year: 1990, month: 5, day: 15, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "sg-singapore" };
    expect(alerts()).toEqual([]);
    expect(saved()).toEqual(form);
    expect(enSajuProfileStore.read()).toEqual(form);
    expect(nav.push).toHaveBeenCalledExactlyOnceWith("/en/saju/chart", undefined);
  });

  it("does not go on without a gender: says so in English, saves nothing and moves focus to the first option", () => {
    renderForm();
    pickDate("1990", "5", "15");
    choose("Country of birth", "SG");
    agree();
    submit();
    expect(alerts()).toEqual(["Please pick female or male."]);
    expect(saved()).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Female" }));
  });

  it("names every empty field at once, top to bottom, and focuses the first", () => {
    const { container } = renderForm();
    submit();
    expect(alerts()).toEqual(["Please pick your date of birth.", "Please pick female or male.", "Please pick where you were born.", "Please tick the box above to agree first."]);
    expect(document.activeElement).toBe(select("Year of birth"));
    expect(saved()).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
    expect(container.innerHTML).not.toMatch(HANGUL);
    // A new pick clears the field messages; the consent message stays until the box is ticked.
    choose("Year of birth", "1990");
    expect(alerts()).toEqual(["Please tick the box above to agree first."]);
    agree();
    expect(alerts()).toEqual([]);
  });

  it("asks the hour and minute once the time is known, and saves them with a Malaysian city", () => {
    renderForm();
    pickDate("1975", "7", "1");
    press("Male");
    press("I know it");
    choose("Country of birth", "MY");
    expect(select("City of birth").value).toBe("");
    expect(optionTexts("City of birth")).toEqual(["City", "Kuala Lumpur", "George Town", "Johor Bahru", "Ipoh", "Kota Kinabalu", "Kuching"]);
    choose("City of birth", "my-kuala-lumpur");
    agree();
    submit();
    expect(alerts()).toEqual(["Please pick the hour and minute you were born."]);
    expect(document.activeElement).toBe(select("Hour of birth, 24-hour clock"));
    choose("Hour of birth, 24-hour clock", "8");
    choose("Minute of birth", "5");
    submit();
    expect(saved()).toEqual({ calendar: "solar", year: 1975, month: 7, day: 1, isLeapMonth: false, timeKnown: true, hour: 8, minute: 5, gender: "male", placeId: "my-kuala-lumpur" });
    expect(nav.push).toHaveBeenCalledExactlyOnceWith("/en/saju/chart", undefined);
  });

  it("notes the borrowed clock rules for a city read by another city's tz history, before 1967 (US) or 1975 (Canada), when the time is known (review 2026-12-17)", () => {
    renderForm();
    const note = () => screen.queryByRole("note")?.textContent ?? null;
    press("I know it");
    choose("Country of birth", "US");
    choose("City of birth", "us-houston");
    pickDate("1960", "7", "15");
    expect(note()).toBe("This chart reads Houston births by Chicago's clock rules. Before 1967, Houston's clocks may not always have followed Chicago's, so a summer birth can come out an hour off and change the hour pillar.");
    expect(note()).not.toMatch(HANGUL);
    pickDate("1967", "7", "15");
    expect(note()).toBeNull();
    pickDate("1960", "7", "15");
    choose("City of birth", "us-chicago");
    expect(note()).toBeNull();
    choose("Country of birth", "CA");
    choose("City of birth", "ca-calgary");
    expect(note()).toContain("Calgary births by Edmonton's clock rules. Before 1975,");
    press("I don't know");
    expect(note()).toBeNull();
    press("I know it");
    choose("Country of birth", "GB");
    choose("City of birth", "gb-manchester");
    expect(note()).toBeNull();
  });

  it("offers the US, the UK, Canada and Australia first, each with its cities, and saves a New York birth as us-new-york (2026-12-15)", () => {
    renderForm();
    expect(optionTexts("Country of birth").slice(0, 5)).toEqual(["Country", "United States", "United Kingdom", "Canada", "Australia"]);
    expect(optionTexts("Country of birth")).toContain("South Korea");
    for (const [country, cities] of [
      ["US", ["New York", "Los Angeles", "Chicago", "Houston", "Phoenix", "Seattle", "San Francisco", "Miami", "Denver", "Honolulu", "Anchorage"]],
      ["GB", ["London", "Manchester", "Birmingham", "Glasgow", "Edinburgh"]],
      ["CA", ["Toronto", "Vancouver", "Montreal", "Calgary", "Edmonton", "Ottawa", "Winnipeg", "Halifax", "St. John's", "Regina"]],
      ["AU", ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Darwin", "Hobart", "Canberra"]],
    ] as const) {
      choose("Country of birth", country);
      // Several cities: none is picked for the visitor.
      expect(select("City of birth").value, country).toBe("");
      expect(optionTexts("City of birth"), country).toEqual(["City", ...cities]);
    }
    pickDate("1990", "7", "4");
    press("Female");
    press("I know it");
    choose("Hour of birth, 24-hour clock", "14");
    choose("Minute of birth", "30");
    choose("Country of birth", "US");
    choose("City of birth", "us-new-york");
    agree();
    submit();
    expect(alerts()).toEqual([]);
    expect(saved()).toEqual({ calendar: "solar", year: 1990, month: 7, day: 4, isLeapMonth: false, timeKnown: true, hour: 14, minute: 30, gender: "female", placeId: "us-new-york" });
    expect(nav.push).toHaveBeenCalledExactlyOnceWith("/en/saju/chart", undefined);
  });

  it("refuses, in English, a New York time the spring-forward skipped (the real engine: 2021-03-14 02:30)", () => {
    renderForm();
    pickDate("2021", "3", "14");
    press("Male");
    press("I know it");
    choose("Hour of birth, 24-hour clock", "2");
    choose("Minute of birth", "30");
    choose("Country of birth", "US");
    choose("City of birth", "us-new-york");
    agree();
    submit();
    expect(alerts()).toEqual(["That time can't be used for a chart. On some days the clocks skipped ahead, so a time may never have existed. Please check your birth record."]);
    expect(saved()).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("offers South Korea only when births abroad are off (NEXT_PUBLIC_SAJU_ABROAD), and saves a Korean city as the Korean form does", () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    renderForm();
    expect(optionTexts("Country of birth")).toEqual(["Country", "South Korea"]);
    pickDate("1990", "1", "1");
    press("Female");
    choose("Country of birth", "KR");
    expect(optionTexts("City of birth").slice(0, 4)).toEqual(["City", "Seoul", "Busan", "Daegu"]);
    choose("City of birth", "seoul");
    agree();
    submit();
    expect(saved()).toMatchObject({ calendar: "solar", year: 1990, month: 1, day: 1, gender: "female", placeId: "seoul" });
    expect(nav.push).toHaveBeenCalledExactlyOnceWith("/en/saju/chart", undefined);
  });

  it("starts from a saved solar birth; a saved lunar date is left empty rather than shown as a solar one, and a place it does not list is left to pick", () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify({ calendar: "solar", year: 1988, month: 3, day: 4, isLeapMonth: false, timeKnown: true, hour: 10, minute: 30, gender: "male", placeId: "sg-singapore" }));
    renderForm();
    expect([select("Year of birth").value, select("Month of birth").value, select("Day of birth").value]).toEqual(["1988", "3", "4"]);
    expect([select("Hour of birth, 24-hour clock").value, select("Minute of birth").value]).toEqual(["10", "30"]);
    expect(screen.getByRole("button", { name: "Male" }).getAttribute("aria-pressed")).toBe("true");
    expect([select("Country of birth").value, select("City of birth").value]).toEqual(["SG", "sg-singapore"]);
    cleanup();

    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify({ calendar: "lunar", year: 1990, month: 1, day: 1, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "busan" }));
    renderForm();
    expect([select("Year of birth").value, select("Month of birth").value, select("Day of birth").value]).toEqual(["", "", ""]);
    expect(screen.getByRole("button", { name: "Female" }).getAttribute("aria-pressed")).toBe("true");
    expect([select("Country of birth").value, select("City of birth").value]).toEqual(["KR", "busan"]);
    cleanup();

    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify({ calendar: "solar", year: 1990, month: 1, day: 1, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "gyeonggi-gapyeong" }));
    renderForm();
    expect([select("Country of birth").value, select("City of birth").value]).toEqual(["", ""]);
  });

  it("refuses a date after today in Korea, in English", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-22T12:00:00+09:00"));
    renderForm();
    pickDate("2026", "12", "31");
    press("Female");
    choose("Country of birth", "SG");
    agree();
    submit();
    expect(alerts()).toEqual(["You can't pick a date after today."]);
    expect(saved()).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("words each engine refusal by its code, never by the engine's Korean sentence", () => {
    for (const [code, line] of [
      ["UNSUPPORTED_PLACE", "Charts can't be worked out for this birthplace yet."],
      ["NONEXISTENT_CIVIL_TIME", "That time can't be used for a chart. On some days the clocks skipped ahead, so a time may never have existed. Please check your birth record."],
      ["OUT_OF_RANGE", "Charts can be worked out for births from 1800 to 2100 only."],
      ["INVALID_POLICY", "The chart's rules couldn't be loaded. Please try again in a moment."],
    ] as const) {
      refuse.code = code;
      const { container } = renderForm();
      pickDate("1990", "5", "15");
      press("Female");
      choose("Country of birth", "SG");
      agree();
      submit();
      expect(alerts(), code).toEqual([line]);
      expect(container.innerHTML, code).not.toMatch(HANGUL);
      expect(saved(), code).toBeNull();
      expect(nav.push, code).not.toHaveBeenCalled();
      cleanup();
    }
  });
});

/** What an English screen shows outside the parts marked Korean (the 한국어 link and the footer's Korean business values). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

describe("/en/saju/new (plan 2026-12-02 5.1)", () => {
  it("shows the product's English name, the form and the footer, every link inside the English scope, and nothing Korean outside the parts marked Korean", () => {
    const { container } = render(<EnSajuNewPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Four Pillars (Saju)");
    expect(screen.getByRole("button", { name: "See my chart" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/en");
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("has English metadata with its canonical under /en", async () => {
    expect(await generateMetadata()).toMatchObject({ title: "Four Pillars (Saju) · Work out your birth chart", alternates: { canonical: "/en/saju/new" } });
  });

  it("is a 404 in a build that does not route English", async () => {
    build(undefined, undefined);
    expect(() => EnSajuNewPage()).toThrow(expect.objectContaining({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" }));
  });
});
