import { readFileSync } from "node:fs";
import { GRADE_LETTERS, adjacentPairs, computeChart, elementCountsOf, gradeChartOf, type GradeChart, type SajuElement } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { boundaryFacts, compareFacts, gradeForYear, nextBrightFacts, percentileFacts, type BoundaryFacts } from "./sajuGrade";
import {
  GRADE_CONSENT_EN, GRADE_FIXED_LINE_EN, GRADE_NICKNAME_EN, GRADE_NOTICE_EN, balanceLineEn, boundaryMessageEn, compareLineEn, flowLineEn, gradeLineEn,
  gradeObservationsEn, nextBrightLineEn, percentileTextEn, yearLineEn, yearNameEn,
} from "./sajuGrade.en";

const chart = (stems: string, branches: string): GradeChart => ({ stems: [...stems], branches: [...branches] });
// the charts of sajuGrade.test.ts, whose Korean lines are pinned there
const A = chart("甲丁己辛", "子卯巳未");
const B = chart("丙甲丙", "午午寅");
const C = chart("庚己戊丁", "申丑子巳");
const EARTH = chart("戊己戊己", "辰未辰未");
const seoul = { name: "서울", longitude: 126.978 };
const unknownHour = (year: number, month: number, day: number) =>
  gradeChartOf(computeChart({ calendar: "solar", year, month, day, time: null, gender: "female", place: seoul }));
/** B C B B B B C C B B from 2026, the next S·A 2040 */
const FAR = unknownHour(1983, 1, 10);
/** A in 2026, then B C C C B B C C C, the next S·A 2037 */
const BRIGHT_THEN_FAR = unknownHour(1975, 3, 10);
const ELEMENTS: readonly SajuElement[] = ["목", "화", "토", "금", "수"];

/** Hangul syllables and jamo: none may reach an English page (hanja may). */
const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
/** enCopy.test.ts and noPoints.test.tsx (POINTS_INTL), and the grade's own rule: no score, no promise. */
const BANNED = /stardust|moonlight|\bpoints?\b|\bcredits?\b|\bbalance\b|\bscores?\b|\bguarantee[ds]?\b|\bwill definitely\b|\bdestin(?:y|ed)\b|\bfated?\b|\bbeta\b/i;
/** a placeholder left unfilled, or a value that was not there */
const UNFILLED = /[{}]|undefined|null|NaN/;

const problems = (line: string) => [HANGUL, BANNED, UNFILLED].filter((re) => re.test(line)).map((re) => `${line} → ${re}`);

describe("the grade's English copy (plan 2026-12-02 5.4)", () => {
  it("names the four grades without moonlight, and has the card lines and notices", () => {
    expect(GRADE_NICKNAME_EN).toEqual({ S: "Full Moon Sajuju", A: "Waxing Moon Sajuju", B: "Crescent Moon Sajuju", C: "Moonbeam-Gathering Sajuju" });
    expect(GRADE_LETTERS.map(gradeLineEn)).toEqual([
      "A year when the energy coming in fills the gaps in your chart evenly.",
      "A year that fills most of your gaps. A little fine-tuning keeps things running evenly.",
      "A year that mixes gaps getting filled with spots that overlap. A good time to build up one step at a time.",
      "A year whose energy overlaps with what you already have plenty of. A time to start gathering what's missing.",
    ]);
    expect(GRADE_FIXED_LINE_EN).toMatch(/^A grade doesn't say whether a person or a chart is good or bad\./);
    expect(GRADE_NOTICE_EN).toMatch(/^This is a calculation for fun\./);
    expect(GRADE_CONSENT_EN).toBe("I agree to let my birth details be used to calculate my grade");
    const all = [...Object.values(GRADE_NICKNAME_EN), ...GRADE_LETTERS.map(gradeLineEn), GRADE_FIXED_LINE_EN, GRADE_NOTICE_EN, GRADE_CONSENT_EN];
    expect(all.flatMap(problems)).toEqual([]);
  });

  it("names a year by its number, its 간지 in the Revised Romanization and its hanja", () => {
    expect(yearNameEn(2026)).toBe("2026 Byeong-o year (丙午)");
    expect(yearNameEn(2028)).toBe("2028 Mu-sin year (戊申)");
    expect(yearNameEn(2040)).toBe("2040 Gyeong-sin year (庚申)");
    expect(yearNameEn(2031)).toBe("2031 Sin-hae year (辛亥)");
  });

  it("words every kind of next S·A line", () => {
    expect(nextBrightLineEn(nextBrightFacts(B, 2026))).toBe("Next S or A year: 2028 Mu-sin year (戊申)");
    expect(nextBrightLineEn(nextBrightFacts(FAR, 2026, 2035))).toBe(
      "Within the 10-year chips there's no S or A. By the rules, the next one is 2040 Gyeong-sin year (庚申). A grade isn't good or bad.",
    );
    expect(nextBrightLineEn(nextBrightFacts(BRIGHT_THEN_FAR, 2026, 2035))).toBe(
      "In the chips for 2027–2035 there's no S or A. By the rules, the next one is 2037 Jeong-sa year (丁巳). A grade isn't good or bad.",
    );
    expect(nextBrightLineEn(nextBrightFacts(EARTH, 2026))).toBe(
      "Across all 60 years, this chart has no year that comes out S or A. All eight characters are Earth (土), and this comes from the rule that sets the evenness share to 0. Over those 60 years, the grade only comes out as B and C.",
    );
    // the facts allow a chart that never gets one without sharing an element, and a single grade: worded too
    expect(nextBrightLineEn({ kind: "never", grades: ["C"], only: null, glyphs: 6 })).toBe(
      "Across all 60 years, this chart has no year that comes out S or A. Over those 60 years, the grade only comes out as C.",
    );
    expect(nextBrightLineEn({ kind: "never", grades: ["A", "B", "C"], only: "수", glyphs: 6 })).toBe(
      "Across all 60 years, this chart has no year that comes out S or A. All six characters are Water (水), and this comes from the rule that sets the evenness share to 0. Over those 60 years, the grade only comes out as A, B, and C.",
    );
  });

  it("compares a friend's grade with mine: the same, mine higher, mine reaching theirs, mine passing it, never reaching", () => {
    expect(compareLineEn(compareFacts("C", B, 2026))).toBe("Friend C · You C: same grade");
    expect(compareLineEn(compareFacts("B", B, 2028))).toBe("Friend B · You A");
    expect(compareLineEn(compareFacts("A", B, 2026))).toBe("Friend A · You C: in 2028, you're A too");
    expect(compareLineEn(compareFacts("S", B, 2026))).toBe("Friend S · You C");
    const passing = [A, B, C, FAR, BRIGHT_THEN_FAR].flatMap((g) =>
      Array.from({ length: 59 }, (_, i) => 2026 + i)
        .filter((y) => gradeForYear(g, y).grade === "C" && ["S", "A"].includes(gradeForYear(g, y + 1).grade))
        .map((y) => [g, y] as const),
    );
    expect(passing.length).toBeGreaterThan(0);
    for (const [g, y] of passing) expect(compareLineEn(compareFacts("B", g, y))).toBe(`Friend B · You C: in ${y + 1}, you're ${gradeForYear(g, y + 1).grade}`);
  });

  it("words the three observations of chart B in 2026, C in 2028 and 2034, A in 2026 and the all-토 chart", () => {
    expect(gradeObservationsEn(B, 2026)).toEqual([
      "Of the five elements, two show up. Earth (土), Metal (金), and Water (水) are missing.",
      "5 of the 7 pairs of neighboring characters feed each other (generating cycle, 相生).",
      "In the 2026 Byeong-o year (丙午), two characters of Fire (火) energy come in, overlapping with what you already have most of.",
    ]);
    expect(gradeObservationsEn(C, 2028)).toEqual([
      "Of the five elements, four show up. Wood (木) is missing.",
      "3 of the 10 pairs of neighboring characters feed each other (generating cycle, 相生).",
      "In the 2028 Mu-sin year (戊申), the Earth (土) energy comes in overlapping with what you already have most of, with the Metal (金) energy adding to a slot you already have.",
    ]);
    expect(gradeObservationsEn(C, 2034)[2]).toBe("In the 2034 Gap-in year (甲寅), two characters of Wood (木) energy come in, filling a slot that was empty.");
    expect(gradeObservationsEn(A, 2026)).toEqual([
      "All five elements show up. Wood (木), Fire (火), and Earth (土) appear most, as two characters each.",
      "All 10 pairs of neighboring characters feed each other (generating cycle, 相生).",
      "In the 2026 Byeong-o year (丙午), two characters of Fire (火) energy come in, overlapping with what you already have most of.",
    ]);
    expect(gradeObservationsEn(EARTH, 2026).slice(0, 2)).toEqual([
      "Of the five elements, one shows up. Wood (木), Fire (火), Metal (金), and Water (水) are missing.",
      "Of the 10 pairs of neighboring characters, none feed each other (generating cycle, 相生).",
    ]);
  });

  it("words the other observation branches: one top element, one 상생 pair, both glyphs meeting alike", () => {
    expect(balanceLineEn({ 목: 3, 화: 2, 토: 1, 금: 1, 수: 1 })).toBe("All five elements show up. Wood (木) appears most, as three characters.");
    expect(flowLineEn(1, 7)).toBe("In 1 of the 7 pairs of neighboring characters, the two feed each other (generating cycle, 相生).");
    expect(yearLineEn({ 목: 4, 화: 4, 토: 0, 금: 0, 수: 0 }, 2028)).toBe(
      "In the 2028 Mu-sin year (戊申), the Earth (土) and Metal (金) energies both come in, filling a slot that was empty.",
    );
    expect(yearLineEn({ 목: 1, 화: 1, 토: 3, 금: 1, 수: 2 }, 2028)).toBe(
      "In the 2028 Mu-sin year (戊申), the Earth (土) energy comes in overlapping with what you already have most of, with the Metal (金) energy adding to a slot you already have.",
    );
    expect(yearLineEn({ 목: 0, 화: 2, 토: 2, 금: 2, 수: 2 }, 2034)).toBe("In the 2034 Gap-in year (甲寅), two characters of Wood (木) energy come in, filling a slot that was empty.");
  });

  it("gives the top % with the tie rule for S·A·B, and only the band for C", async () => {
    const c = await percentileFacts(C, 2026);
    expect(c.grade).toBe("B");
    expect(percentileTextEn(c)).toBe(
      `Out of 561,600 possible chart combinations: top ${c.topPercent}% · a ranking that counts each of 60 years × 12 months × 60 days × 13 hours (Starlog counts the 11 p.m. hour toward the next day's stem) with equal weight. Equal values share the same grade. These aren't population statistics.`,
    );
    const b = await percentileFacts(B, 2026);
    expect(b.grade).toBe("C");
    expect(percentileTextEn(b)).toBe(
      "Out of 43,200 chart combinations with an unknown birth hour: C band (roughly the bottom 30%) · a band that counts each of 60 years × 12 months × 60 days with equal weight. These aren't population statistics.",
    );
    expect(percentileTextEn({ ...b, hourKnown: false, grade: "S", topPercent: 4 })).toBe(
      "Out of 43,200 chart combinations with an unknown birth hour: top 4% · a ranking that counts each of 60 years × 12 months × 60 days with equal weight. Equal values share the same grade. These aren't population statistics.",
    );
    expect(percentileTextEn({ ...c, grade: "C" })).toMatch(/^Out of 561,600 possible chart combinations: C band \(roughly the bottom 30%\) · /);
  });

  it("words the boundary notice for a 시주 turn, a 일주 turn, and two pillars at once", () => {
    const at = (hour: number, minute: number) =>
      computeChart({ calendar: "solar", year: 1995, month: 6, day: 1, time: { hour, minute }, gender: "female", place: seoul });
    expect(boundaryMessageEn(boundaryFacts(at(13, 30), 2026)!)).toBe(
      "Your birth time is only a few minutes from when the hour pillar changes. If those few minutes make the hour pillar Gi-mi (己未), your grade for the 2026 Byeong-o year (丙午) would be B (Crescent Moon Sajuju).",
    );
    expect(boundaryMessageEn(boundaryFacts(at(0, 36), 2026)!)).toBe(
      "Your birth time is only a few minutes from when the day pillar changes. If those few minutes make the day pillar Im-sul (壬戌), your grade for the 2026 Byeong-o year (丙午) would be B (Crescent Moon Sajuju).",
    );
    const two: BoundaryFacts = {
      turns: "day",
      pillars: { day: "壬戌", hour: "庚子" },
      becomes: [{ pillar: "day", gz: "壬戌" }, { pillar: "hour", gz: "庚子" }],
      chart: A,
      theirs: gradeForYear(A, 2020),
    };
    expect(boundaryMessageEn(two)).toBe(
      "Your birth time is only a few minutes from when the day pillar changes. If those few minutes make the day pillar Im-sul (壬戌) and the hour pillar Gyeong-ja (庚子), your grade for the 2020 Gyeong-ja year (庚子) would be S (Full Moon Sajuju).",
    );
  });

  it("never says Hangul, a banned word or an unfilled placeholder: every observation (all splits of 6 and 8 glyphs × 60 세운), every flow count", () => {
    const splits = (n: number): Record<SajuElement, number>[] => {
      const out: Record<SajuElement, number>[] = [];
      const go = (i: number, left: number, acc: number[]) => {
        if (i === 4) return void out.push(Object.fromEntries(ELEMENTS.map((e, k) => [e, k < 4 ? acc[k]! : left])) as Record<SajuElement, number>);
        for (let c = 0; c <= left; c++) go(i + 1, left - c, [...acc, c]);
      };
      go(0, n, []);
      return out;
    };
    const lines = new Set<string>();
    for (const n of [6, 8]) {
      for (const counts of splits(n)) {
        lines.add(balanceLineEn(counts));
        for (let year = 2026; year < 2086; year++) lines.add(yearLineEn(counts, year));
      }
    }
    for (const total of [7, 10]) for (let k = 0; k <= total; k++) lines.add(flowLineEn(k, total));
    expect(lines.size).toBeGreaterThan(100);
    expect([...lines].flatMap(problems)).toEqual([]);
  });

  it("and the same for every line of the sample charts over 60 years, the 16 all-토 charts and the boundary births", async () => {
    const lines: string[] = [];
    for (const g of [A, B, C, EARTH, FAR, BRIGHT_THEN_FAR]) {
      for (let year = 2026; year < 2086; year++) {
        lines.push(yearNameEn(year), ...gradeObservationsEn(g, year));
        lines.push(nextBrightLineEn(nextBrightFacts(g, year)), nextBrightLineEn(nextBrightFacts(g, year, 2035)));
        for (const friend of GRADE_LETTERS) lines.push(compareLineEn(compareFacts(friend, g, year)));
        lines.push(percentileTextEn(await percentileFacts(g, year)));
      }
    }
    for (const [hour, minute] of [[13, 30], [0, 36], [23, 30], [22, 58], [1, 30], [3, 34]] as const) {
      const sc = computeChart({ calendar: "solar", year: 1995, month: 6, day: 1, time: { hour, minute }, gender: "female", place: seoul });
      for (let year = 2026; year < 2036; year++) {
        const facts = boundaryFacts(sc, year);
        if (facts) lines.push(boundaryMessageEn(facts));
      }
    }
    expect(lines.length).toBeGreaterThan(3000);
    expect(lines.flatMap(problems)).toEqual([]);
    // the observations read the chart the way the Korean ones do: the same counts and pairs
    expect(adjacentPairs(C).length).toBe(10);
    expect(elementCountsOf(EARTH).토).toBe(8);
  });

  it("keeps messages/en/grade.json free of Hangul and the banned words, every value non-empty", () => {
    const json: unknown = JSON.parse(readFileSync(new URL("./i18n/messages/en/grade.json", import.meta.url), "utf8"));
    const values = (node: unknown): string[] =>
      typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(values) : [];
    const strings = values(json);
    expect(strings.length).toBeGreaterThan(30);
    for (const value of strings) {
      expect(value.trim(), value).not.toBe("");
      expect(value, value).not.toMatch(HANGUL);
      expect(value, value).not.toMatch(BANNED);
    }
  });
});
