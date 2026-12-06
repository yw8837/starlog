// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { ChartPanel } from "./ChartPanel";
import { chartFor, type ChartResult } from "./useSajuChart";

/**
 * The Korean ChartPanel byte for byte (plan 2026-12-02 Stage 5.2, golden first): recorded against the code before the
 * panel and its children took a `text`, and never re-recorded. Each fixture twice: as the browser shows it (effects run,
 * so 대운과 세운 is there, on a fixed clock) and as the server renders it (`renderToString`, whose `<!-- -->` marks where
 * one text node ends and the next begins, so a literal split into two expressions shows). `gradeCard` is left out: the
 * mini grade card reads lib/sajuGrade.ts, which has a golden of its own (lib/__goldens__/sajuGrade.ko.json).
 */
const NOW = new Date("2026-12-06T03:00:00Z");
const form = (patch: Partial<SajuForm>): SajuForm => ({ ...DEFAULT_SAJU_FORM, ...patch });
const known = (patch: Partial<SajuForm>) => form({ timeKnown: true, ...patch });

const CHARTS: ReadonlyArray<readonly [string, SajuForm]> = [
  ["time known, 대운 forward (乙 year, female)", known({ year: 1995, month: 6, day: 1, hour: 14, minute: 30 })],
  ["time known, 대운 backward (乙 year, male)", known({ year: 1995, month: 6, day: 1, hour: 14, minute: 30, gender: "male" })],
  ["time unknown (the sample input)", DEFAULT_SAJU_FORM],
  ["time unknown on 입춘: year and month not certain, no 대운", form({ year: 2024, month: 2, day: 4 })],
  ["warning HOUR_BOUNDARY (경북 07:30)", known({ year: 1995, month: 3, day: 15, hour: 7, minute: 30, placeId: "gyeongbuk" })],
  ["summer time, the clock moved to the day before, warning JASI_DAY_PILLAR (1988-05-10 01:30)",known({ year: 1988, month: 5, day: 10, hour: 1, minute: 30 })],
  ["warning TERM_BOUNDARY (입춘 2024-02-04 17:26)", known({ year: 2024, month: 2, day: 4, hour: 17, minute: 26 })],
  ["lunar 윤달 모름 on a day only the 윤달 has, time unknown (1952 5/30)", form({ calendar: "lunar", year: 1952, month: 5, day: 30, leapMonthUnknown: true })],
  ["warning LEAP_MONTH_UNKNOWN (lunar 2023 2/15 12:00, 윤달 모름)", known({ calendar: "lunar", year: 2023, month: 2, day: 15, hour: 12, minute: 0, leapMonthUnknown: true })],
];

const chartOf = (patch: SajuForm) => {
  const result = chartFor(patch);
  if (!("chart" in result)) throw new Error(result.error.message);
  return result.chart;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the Korean ChartPanel (golden)", () => {
  it("has fixtures that are what their names say", () => {
    const facts = CHARTS.map(([name, f]) => {
      const c = chartOf(f);
      return [name, { forward: c.luck.forward, luck: c.luck.pillars.length > 0, hour: c.pillars.hour !== null, warnings: c.warnings.map((w) => w.code) }] as const;
    });
    expect(facts.map(([, f]) => [f.forward, f.luck, f.hour, f.warnings.join(" ")])).toEqual([
      [true, true, true, ""],
      [false, true, true, ""],
      [true, true, false, "DAY_PILLAR_WINDOW"],
      [null, false, false, "PILLAR_AMBIGUOUS PILLAR_AMBIGUOUS DAY_PILLAR_WINDOW"],
      [true, true, true, "HOUR_BOUNDARY"],
      [false, true, true, "JASI_DAY_PILLAR"],
      [true, true, true, "TERM_BOUNDARY HOUR_BOUNDARY"],
      [false, true, false, "DAY_PILLAR_WINDOW"],
      [true, true, true, "LEAP_MONTH_UNKNOWN"],
    ]);
  });

  it("is unchanged for every fixture, in the browser and from the server", async () => {
    const results: Array<[string, ChartResult | null]> = [
      ...CHARTS.map(([name, f]): [string, ChartResult | null] => [name, chartFor(f)]),
      ["could not be computed (1987-05-10 02:30, a skipped summer-time hour)", chartFor(known({ year: 1987, month: 5, day: 10, hour: 2, minute: 30 }))],
      ["not read yet (null)", null],
    ];
    expect("error" in results.at(-2)![1]!).toBe(true);
    const parts: string[] = [];
    for (const [name, result] of results) {
      const browser = render(<ChartPanel result={result} />).container.innerHTML;
      cleanup();
      parts.push(`<!-- ${name}: browser -->\n${browser}`, `<!-- ${name}: server -->\n${renderToString(<ChartPanel result={result} />)}`);
    }
    await expect(`${parts.join("\n")}\n`).toMatchFileSnapshot("./__goldens__/ChartPanel.ko.html");
  });
});
