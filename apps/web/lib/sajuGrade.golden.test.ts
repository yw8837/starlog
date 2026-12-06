import { createHash } from "node:crypto";
import { GRADE_LETTERS, GRADE_POPULATION, branchElement, computeChart, forEachGradeChart, stemElement, type GradeChart } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { boundaryNotice, compareLine, gradeChips, gradeForYear, gradeObservations, gradePercentile, nextBrightLine } from "./sajuGrade";

/**
 * The Korean grade copy byte for byte (plan 2026-12-02 5.4, golden first): recorded against lib/sajuGrade.ts before its facts
 * split, and never re-recorded. A seeded sample of the population the rule counts (500 charts with the hour, 500 without),
 * the 16 charts whose eight glyphs are all 토, each in three years, as GradeView shows them (chips from 2026, so the last
 * chip is 2035); and births a few minutes from a 시주 or 일주 turn for the boundary notice. Each chart-year is kept as five
 * short hashes (grade and chips, the observations, the next S·A lines, the four friend comparisons, the 상위 %) so the file
 * stays small; `sample` keeps the whole text of the first chart-year of each kind of line, and `boundary` every notice.
 */

const SEED = 20261206;
const YEARS = [2026, 2031, 2035] as const;
const LAST_CHIP = 2035;

/** mulberry32: the same numbers on every machine. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const copy = (c: GradeChart): GradeChart => ({ stems: [...c.stems], branches: [...c.branches] });
const keyOf = (c: GradeChart) => c.stems.map((s, i) => s + c.branches[i]).join(" ");
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex").slice(0, 8);

/** `count` distinct combinations of the population, in its own order. */
function sample(hourKnown: boolean, count: number, random: () => number): GradeChart[] {
  const size = hourKnown ? GRADE_POPULATION.hourKnown : GRADE_POPULATION.hourUnknown;
  const picked = new Set<number>();
  while (picked.size < count) picked.add(Math.floor(random() * size));
  const out: GradeChart[] = [];
  let i = 0;
  forEachGradeChart(hourKnown, (c) => {
    if (picked.has(i++)) out.push(copy(c));
  });
  return out;
}

function allEarth(): GradeChart[] {
  const out: GradeChart[] = [];
  forEachGradeChart(true, (c) => {
    if (c.stems.every((s) => stemElement(s) === "토") && c.branches.every((b) => branchElement(b) === "토")) out.push(copy(c));
  });
  return out;
}

/** Which kind of line each part is, to pick the readable sample. */
function kindOf(record: Awaited<ReturnType<typeof gradeRecord>>): string {
  const next = (line: string) =>
    line.startsWith("다음 S·A 해") ? "named" : line.startsWith("10년 칩 안에는") ? "none10" : line.startsWith("60가지") ? "never" : "noneAfter";
  const compare = (line: string) => (line.includes("같은 등급") ? "=" : line.includes("나도") ? "도" : line.includes("나는") ? "는" : "-");
  return [...record.next.map(next), record.compare.map(compare).join(""), record.percentile.text.includes("C 구간") ? "band" : "top"].join(" ");
}

async function gradeRecord(chart: GradeChart, year: number) {
  return {
    grade: { ...gradeForYear(chart, year), chips: gradeChips(chart, 2026).map((g) => g.grade).join("") },
    observations: gradeObservations(chart, year),
    next: [nextBrightLine(chart, year, LAST_CHIP), nextBrightLine(chart, year)],
    compare: GRADE_LETTERS.map((friend) => compareLine(friend, chart, year)),
    percentile: await gradePercentile(chart, year),
  };
}

const seoul = { name: "서울", longitude: 126.978 };
const pad = (n: number) => String(n).padStart(2, "0");

/** Births a few minutes from a 시진 boundary (odd hours) or from 00:00 on the corrected clock (Seoul is about 32 minutes behind KST). */
function boundaryBirths(random: () => number, count: number) {
  const fixed = [
    { year: 1995, month: 6, day: 1, hour: 13, minute: 30, gender: "female" as const },
    { year: 1995, month: 6, day: 1, hour: 0, minute: 36, gender: "female" as const },
    { year: 1995, month: 6, day: 1, hour: 15, minute: 34, gender: "female" as const },
  ];
  const drawn = Array.from({ length: count }, () => {
    const year = 1950 + Math.floor(random() * 61);
    const month = 1 + Math.floor(random() * 12);
    const day = 1 + Math.floor(random() * 28);
    const turn = [0, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23][Math.floor(random() * 13)]!;
    const minute = 32 + Math.floor(random() * 13) - 6;
    const gender = random() < 0.5 ? ("female" as const) : ("male" as const);
    return { year, month, day, hour: turn, minute, gender };
  });
  return [...fixed, ...drawn];
}

describe("the Korean grade copy (golden)", () => {
  it("is unchanged over the seeded sample, the 16 all-토 charts and the boundary births", async () => {
    const random = seeded(SEED);
    const known = sample(true, 500, random);
    const unknown = sample(false, 500, random);
    const earth = allEarth();
    expect([known.length, unknown.length, earth.length]).toEqual([500, 500, 16]);

    const hashes: string[] = [];
    const samples: string[] = [];
    const seen = new Set<string>();
    for (const [group, charts] of [["known", known], ["unknown", unknown], ["earth", earth]] as const) {
      for (const chart of charts) {
        for (const year of YEARS) {
          const record = await gradeRecord(chart, year);
          const key = `${group} ${keyOf(chart)} ${year}`;
          hashes.push(`  ${JSON.stringify(key)}: ${JSON.stringify(Object.values(record).map(hash).join(" "))}`);
          const kind = `${chart.stems.length} ${kindOf(record)}`;
          if (!seen.has(kind)) {
            seen.add(kind);
            samples.push(`  ${JSON.stringify(`${key} (${kind})`)}: ${JSON.stringify(record)}`);
          }
        }
      }
    }

    const boundary: string[] = [];
    for (const b of boundaryBirths(random, 200)) {
      const chart = computeChart({ calendar: "solar", year: b.year, month: b.month, day: b.day, time: { hour: b.hour, minute: b.minute }, gender: b.gender, place: seoul });
      for (const year of YEARS) {
        const notice = boundaryNotice(chart, year);
        const key = `${b.year}-${pad(b.month)}-${pad(b.day)} ${pad(b.hour)}:${pad(b.minute)} ${b.gender} ${year}`;
        boundary.push(`  ${JSON.stringify(key)}: ${JSON.stringify(notice && { ...notice, chart: keyOf(notice.chart) })}`);
      }
    }
    expect(boundary.filter((line) => !line.endsWith(": null")).length).toBeGreaterThan(20);

    const text = `{\n"sample": {\n${samples.join(",\n")}\n},\n"boundary": {\n${boundary.join(",\n")}\n},\n"hashes": {\n${hashes.join(",\n")}\n}\n}\n`;
    await expect(text).toMatchFileSnapshot("./__goldens__/sajuGrade.ko.json");
  }, 300_000);
});
