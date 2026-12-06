// @vitest-environment jsdom
import { computeChart, sajuGlossary, type SajuAnyNoteFact, type SajuChart, type SajuWarningFact } from "@starlog/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import glossary from "@content/i18n/glossary.json";
import { INTL_PLACES, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { formatMessage, type MessageValues } from "@/lib/i18n/format";
import enChart from "@/lib/i18n/messages/en/chart.json";
import { lookup } from "@/lib/i18n/shape";
import { KO_CHART_TEXT } from "@/lib/saju/chartText";
import { makeEnChartText, type ChartMessageKey } from "@/lib/saju/chartText.en";
import { groupShares } from "@/lib/sajuBalance";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { ChartPanel } from "./ChartPanel";
import { chartFor, type ChartResult } from "./useSajuChart";

/**
 * The chart in English (plan 2026-12-02 Stage 5.2): every word from messages/en/chart.json and @starlog/core's English saju
 * terms, warnings and notes worded from the engine's facts (`warningFacts`, `allNoteFacts`), the birthplace from the saved
 * form's id (never `chart.input.place.name`, which can be Korean), and no Hangul anywhere outside hanja.
 */
const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const NOW = new Date("2026-12-06T03:00:00Z");

const t = (key: ChartMessageKey, values?: MessageValues): string => {
  const source = lookup(enChart, key);
  if (source === undefined) throw new Error(`no English message "${key}"`);
  return formatMessage(source, values, "en");
};
const labelOf = (placeId: string) => INTL_PLACES.find((place) => place.id === placeId)!.label;
const textFor = (form: SajuForm) => makeEnChartText(t, { placeLabel: labelOf(form.placeId) });

const form = (patch: Partial<SajuForm>): SajuForm => ({ ...DEFAULT_SAJU_FORM, ...patch });
const known = (patch: Partial<SajuForm>) => form({ timeKnown: true, ...patch });
const chartOf = (f: SajuForm): SajuChart => computeChart(toSajuInputIntl(f));
const intl = (f: SajuForm): ChartResult => ({ chart: chartOf(f) });

const SINGAPORE = known({ year: 1990, month: 6, day: 15, hour: 12, minute: 0, placeId: "sg-singapore" });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Every Hangul run in the panel's markup (text and attributes), with what is around it. */
function hangulIn(container: HTMLElement): string[] {
  return [...container.innerHTML.matchAll(/.{0,30}[가-힣ᄀ-ᇿ㄰-㆏]+.{0,30}/g)].map((m) => m[0]);
}

describe("ChartPanel in English", () => {
  it("a Singapore chart: no Hangul in the panel, in the 10-year and the yearly view", () => {
    const { container } = render(<ChartPanel result={intl(SINGAPORE)} text={textFor(SINGAPORE)} />);
    expect(hangulIn(container)).toEqual([]);
    expect(screen.getByRole("heading", { name: "Four Pillars" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Five Elements and Ten Gods" })).toBeTruthy();
    const luck = screen.getByRole("region", { name: "Luck Pillars, 10-year and yearly" });
    expect(within(luck).getByRole("list", { name: "10-year Luck Pillars" })).toBeTruthy();
    fireEvent.click(within(luck).getByRole("button", { name: "Yearly" }));
    expect(within(luck).getByRole("list", { name: "Yearly pillars" }).textContent).toContain("2026");
    expect(hangulIn(container)).toEqual([]);
  });

  it("names the birthplace from the form's id, never the chart's place name, and leaves the Korean-only chips out", () => {
    const seoul = known({ year: 1995, month: 6, day: 1, hour: 14, minute: 30 });
    const chart = chartOf(seoul);
    expect(chart.input.place.name).toBe("서울");
    const { container } = render(<ChartPanel result={{ chart }} text={textFor(seoul)} />);
    expect(hangulIn(container)).toEqual([]);
    expect(container.textContent).toContain("Based on Seoul");
    expect(container.textContent).toContain("your birthplace (Seoul, 126.978° E)");
    expect(container.textContent).not.toContain("이 명식에 붙는 이름");
    cleanup();
    const nameless = render(<ChartPanel result={{ chart }} text={makeEnChartText(t)} />).container;
    expect(hangulIn(nameless)).toEqual([]);
    expect(nameless.textContent).toContain("your birthplace (126.978° E)");
    expect(nameless.textContent).not.toContain("Based on");
  });

  it("the table: Ten Gods by their English names, each glyph's reading, the Day Master and Day Pillar", () => {
    const chart = chartOf(SINGAPORE);
    render(<ChartPanel result={{ chart }} text={textFor(SINGAPORE)} />);
    const table = screen.getByRole("table", { name: /Four Pillars chart/ });
    const en = sajuGlossary("en");
    const { day, month } = chart.pillars;
    expect(table.textContent).toContain("Day Master · you");
    expect(table.textContent).toContain(en.tenGods[month.stemGod as keyof typeof en.tenGods]);
    expect(table.textContent).toContain(en.stems[day.stem]);
    expect(table.textContent).toContain(en.branches[day.branch]);
    expect(document.body.textContent).toContain(`Day Pillar${day.stem}${day.branch}${en.stems[day.stem]} ${en.branches[day.branch]}`);
  });

  it("could not be computed: the reason in English and the way back to the English form", () => {
    const failed = chartFor(known({ year: 1987, month: 5, day: 10, hour: 2, minute: 30 }));
    expect("error" in failed).toBe(true);
    const { container } = render(<ChartPanel result={failed} text={makeEnChartText(t)} />);
    expect(hangulIn(container)).toEqual([]);
    expect(screen.getByRole("alert").textContent).toContain("On some days the clocks skipped ahead");
    expect(screen.getByRole("link", { name: "Check your details" }).getAttribute("href")).toBe("/en/saju/new");
  });
});

// ---- every warning and note, from the engine's facts ----

const WARNING_CODES = {
  PRE_1908: 0, AMBIGUOUS_CIVIL_TIME: 0, DST_BOUNDARY: 0, TERM_BOUNDARY: 0, PILLAR_AMBIGUOUS: 0, DAY_PILLAR_WINDOW: 0,
  JASI_DAY_PILLAR: 0, HOUR_BOUNDARY: 0, DAY_BOUNDARY: 0, LEAP_MONTH_UNKNOWN: 0,
} satisfies Record<SajuWarningFact["code"], 0>;
const NOTE_CODES = {
  DST_SHIFT: 0, ERA_STANDARD: 0, CLOCK_SHIFT: 0, TIME_UNKNOWN: 0, DAY_PILLAR_BY_DATE: 0, LEAP_MONTH_ONLY: 0,
} satisfies Record<SajuAnyNoteFact["code"], 0>;

const seoulAt = (date: string, time: string | null, placeId = "seoul"): SajuForm => {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const [hour, minute] = time ? (time.split(":").map(Number) as [number, number]) : [null, null];
  return form({ year, month, day, timeKnown: time !== null, hour, minute, placeId });
};
const lunar = (year: number, month: number, day: number, time: string | null): SajuForm => ({
  ...seoulAt(`${year}-${month}-${day}`, time), calendar: "lunar", leapMonthUnknown: true,
});

/** Real charts that raise every warning code and note kind (the inputs of packages/core/tests' fact tests). */
const REAL: ReadonlyArray<readonly [string, SajuForm]> = [
  ["PRE_1908", seoulAt("1905-05-05", "12:00")],
  ["AMBIGUOUS_CIVIL_TIME, summer time", seoulAt("1988-10-09", "02:30")],
  ["AMBIGUOUS_CIVIL_TIME, standard time", seoulAt("1954-03-20", "23:45")],
  ["DST_BOUNDARY at an end", seoulAt("1955-09-09", "00:30")],
  ["DST_BOUNDARY at a start, KASI's summer time from 23:00", seoulAt("1948-05-31", "23:45")],
  ["DST_BOUNDARY at a start, not yet summer time by KASI", seoulAt("1951-05-06", "12:00")],
  ["TERM_BOUNDARY at 입춘", seoulAt("2024-02-04", "17:26")],
  ["PILLAR_AMBIGUOUS and DAY_PILLAR_WINDOW", seoulAt("2024-02-04", null)],
  ["HOUR_BOUNDARY", seoulAt("1995-03-15", "07:30", "gyeongbuk")],
  ["JASI_DAY_PILLAR near 23:00", seoulAt("1995-03-15", "23:30", "gyeongbuk")],
  ["JASI_DAY_PILLAR near midnight", seoulAt("2000-05-15", "00:28")],
  ["DAY_BOUNDARY", seoulAt("2000-05-15", "00:37")],
  ["DST_SHIFT and CLOCK_SHIFT to the day before", seoulAt("1988-05-10", "01:30")],
  ["ERA_STANDARD", seoulAt("1955-06-01", "12:00")],
  ["LEAP_MONTH_UNKNOWN", lunar(2023, 2, 15, "12:00")],
  ["LEAP_MONTH_UNKNOWN in the next solar year", lunar(2033, 11, 20, null)],
  ["LEAP_MONTH_ONLY, time unknown", lunar(1952, 5, 30, null)],
  ["LEAP_MONTH_ONLY, time known", lunar(1952, 5, 30, "12:00")],
  ["Singapore, time unknown on 입춘", { ...seoulAt("2024-02-04", null), placeId: "sg-singapore" }],
  ["Singapore, the clock turned back in 1945", { ...seoulAt("1945-09-11", "23:00"), placeId: "sg-singapore" }],
  ["Kuching, summer time in 1938", { ...seoulAt("1938-10-01", "15:00"), placeId: "my-kuching" }],
];

/** Branches no corpus chart above reaches, as facts on a real chart (one per warning, `warnings[i]` for `warningFacts[i]`). */
const base = () => chartOf(seoulAt("1995-06-01", "14:30"));
const withFacts = (warningFacts: SajuWarningFact[], allNoteFacts?: SajuAnyNoteFact[]): SajuChart => ({
  ...base(),
  warnings: warningFacts.map((f) => ({ code: f.code, message: "" })),
  warningFacts,
  ...(allNoteFacts ? { notes: allNoteFacts.map(() => ""), allNoteFacts } : {}),
});
const BUILT: ReadonlyArray<readonly [string, SajuChart]> = [
  ["TERM_BOUNDARY at a month term, a window in seconds", withFacts([{ code: "TERM_BOUNDARY", termIndex: 4, month: 3, day: 5, localTime: "11:22", windowSeconds: 90 }])],
  ["DAY_PILLAR_WINDOW the next day", withFacts([{ code: "DAY_PILLAR_WINDOW", dayOffset: 1, from: "23:33", to: "23:59", dayPillar: "甲子" }])],
  [
    "HOUR_BOUNDARY before 23:00, the next day's Day Pillar too",
    withFacts([{ code: "HOUR_BOUNDARY", correctedLocalTime: "22:58", boundaryHour: 23, minutes: 2, side: "before", pillars: { day: ["乙丑"], hour: ["丙子"] }, nextDayPillar: "乙丑" }]),
  ],
  ["JASI_DAY_PILLAR with both edges, under a minute", withFacts([{ code: "JASI_DAY_PILLAR", correctedLocalTime: "23:00", nextDayPillar: "乙丑", hourBoundary: { minutes: 0, pillars: { hour: ["乙亥"] } }, midnight: { minutes: 0, pillars: { day: ["乙丑"] } } }])],
  [
    "notes: DST of 20 minutes, LAT and FIXED_127_5 clocks, later and the next day, two day windows",
    withFacts([], [
      { code: "DST_SHIFT", minutes: 20 },
      { code: "CLOCK_SHIFT", clock: "LAT", minutes: 3, approximate: false, correctedLocalTime: "00:02", dayOffset: 1 },
      { code: "CLOCK_SHIFT", clock: "FIXED_127_5", minutes: -1, approximate: false, correctedLocalTime: "11:59", dayOffset: 0 },
      { code: "DAY_PILLAR_BY_DATE", windows: [{ dayOffset: -1, from: "00:00", to: "00:32" }, { dayOffset: 1, from: "23:33", to: "23:59" }] },
    ]),
  ],
];

describe("warnings and notes in English, from the facts", () => {
  const text = makeEnChartText(t, { placeLabel: "Seoul" });
  const cases = (): Array<[string, SajuChart]> => [...REAL.map(([name, f]): [string, SajuChart] => [name, chartOf(f)]), ...BUILT.map(([n, c]): [string, SajuChart] => [n, c])];

  it("the fixtures raise every warning code and note kind", () => {
    const warnings = new Set<string>();
    const notes = new Set<string>();
    for (const [, chart] of cases()) {
      chart.warningFacts!.forEach((f) => warnings.add(f.code));
      chart.allNoteFacts!.forEach((f) => notes.add(f.code));
    }
    expect([...warnings].sort()).toEqual(Object.keys(WARNING_CODES).sort());
    expect([...notes].sort()).toEqual(Object.keys(NOTE_CODES).sort());
  });

  it("one English sentence per warning, and the notes the Korean shows, each a finished sentence with no Hangul", () => {
    for (const [name, chart] of cases()) {
      const { applied, changes, rules } = text.criteria.groups(chart);
      const ko = KO_CHART_TEXT.criteria.groups(chart);
      expect(changes, name).toHaveLength(chart.warnings.length);
      expect(applied, name).toHaveLength(ko.applied.length);
      expect(rules, name).toHaveLength(ko.rules.length);
      for (const line of [...applied, ...changes, ...rules]) {
        expect(line, name).not.toMatch(HANGUL);
        expect(line, name).not.toMatch(/undefined|NaN|\{|\}/);
        expect(line, name).toMatch(/^[A-Z].*[.)]$/);
      }
      // the places each Ten Gods group lists are the ones it counts
      for (const g of groupShares(chart).items) expect(text.balance.places(g, chart), `${name} ${g.group}`).toHaveLength(g.count);
    }
  });

  it("words the facts' values", () => {
    const lines = (f: SajuForm) => {
      const g = text.criteria.groups(chartOf(f));
      return [...g.applied, ...g.changes].join("\n");
    };
    expect(lines(seoulAt("2024-02-04", "17:26"))).toContain("You were born within 2 minutes of a solar term change, Start of Spring (立春) on February 4 at 17:27, so the Year and Month Pillars can differ");
    expect(lines(seoulAt("1988-05-10", "01:30"))).toContain("Summer time was in effect, so 1 hour was taken off.");
    expect(lines(seoulAt("1988-05-10", "01:30"))).toContain("With the longitude correction, the time was moved about 32 minutes earlier (corrected time 23:57 the day before).");
    expect(lines(seoulAt("1955-06-01", "12:00"))).toContain("Worked out on the standard time of the period (UTC+8:30).");
    expect(lines(seoulAt("1988-10-09", "02:30"))).toContain("The earlier one, on summer time, was used.");
    expect(lines(seoulAt("1955-09-09", "00:30"))).toContain("Around the end of summer time in 1955, sources differ by an hour.");
    expect(lines(seoulAt("1955-09-09", "00:30"))).toMatch(/it's still summer time, so the moment is an hour earlier, and the Day Pillar would be 壬申 \(Yang Water Monkey\)\./);
    expect(lines(seoulAt("1948-05-31", "23:45"))).toContain("summer time starts at 23:00 that day, so in perpetual calendars that take the hour off by that table, the Hour Pillar would be 己亥 (Yin Earth Pig).");
    // with the time unknown, as in Korean: the missing hour, and the day-pillar windows as warnings only
    expect(lines(seoulAt("1990-01-01", null))).toMatch(
      /^Your birth hour isn't known, so the Hour Pillar is left empty and nothing that depends on it is read\.\nIf you were born between 00:00 and 00:32, the Day Pillar would be the previous day's, .. \((?:Yin|Yang) [A-Za-z ]+\)\.$/,
    );
    expect(lines(seoulAt("2024-02-04", null))).toContain("Depending on your birth hour, the Year Pillar is 癸卯 (Yin Water Rabbit) or 甲辰 (Yang Wood Dragon). From 17:27 on, it's 甲辰.");
    expect(lines(lunar(1952, 5, 30, null))).toContain("Lunar 1952, month 5, day 30 exists only in the leap month, so it was worked out as the leap month.");
    expect(lines(lunar(2033, 11, 20, null))).toMatch(/If it was the leap month, your solar birthday is January 10, 2034, and the /);
    const built = (i: number) => text.criteria.groups(BUILT[i]![1]).changes.join("\n");
    expect(built(0)).toContain("within 90 seconds of a solar term change, Awakening of Insects (驚蟄) on March 5 at 11:22, so the Month Pillar can differ");
    expect(built(1)).toBe("If you were born at 23:33 or later, the Day Pillar would be the next day's, 甲子 (Yang Wood Rat).");
    expect(built(2)).toContain("If you were born a few minutes later, the Day Pillar would be 乙丑 (Yin Wood Ox) and the Hour Pillar 丙子 (Yang Fire Rat). In perpetual calendars");
    expect(built(3)).toContain("It's also under a minute from 23:00");
    expect(text.criteria.groups(BUILT[4]![1]).applied).toEqual([
      "Summer time was in effect, so 20 minutes was taken off.",
      "With the longitude and equation-of-time correction, the time was moved 3 minutes later (corrected time 00:02 the next day).",
      "On the 127.5° E clock, the time was moved 1 minute earlier (corrected time 11:59).",
      "Your birth hour isn't known, so the Day Pillar follows the date. If you were born between 00:00 and 00:32, the Day Pillar may be the previous day's. If you were born at 23:33 or later, the Day Pillar may be the next day's.",
    ]);
  });

  it("the Ten Gods and the 12 stages in plain words with the term, as the glossary has them", () => {
    const en = sajuGlossary("en");
    for (const [god, entry] of Object.entries(glossary.tenGods)) {
      expect(text.tenGodPlain(god)).toBe(entry.en);
      expect(text.tenGod(god)).toBe(en.tenGods[god as keyof typeof en.tenGods]);
      expect(entry.en).toContain(`(${text.tenGod(god)}, `);
    }
    for (const [stage, entry] of Object.entries(glossary.stages)) {
      expect(text.stagePlain(stage)).toBe(entry.en);
      expect(entry.en).toContain(`(${en.stages[stage as keyof typeof en.stages]}, `);
    }
    expect(text.stagePlain("사")).toBe("Rest phase (Death, 死)");
  });

  it("renders each of them in the panel with no Hangul", () => {
    for (const [name, chart] of cases()) {
      const { container } = render(<ChartPanel result={{ chart }} text={text} />);
      expect(hangulIn(container), name).toEqual([]);
      cleanup();
    }
  });
});
