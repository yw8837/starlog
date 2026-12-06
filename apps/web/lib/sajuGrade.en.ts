import {
  BRANCHES, STEMS, adjacentPairs, branchElement, elementCountsOf, ganzhiOfYear, sajuGlossary, stemElement, type GradeChart, type GradeLetter, type PillarKey,
  type SajuElement,
} from "@starlog/core";
import { formatMessage, type MessageValues } from "./i18n/format";
import messages from "./i18n/messages/en/grade.json";
import { ELEMENTS } from "./sajuBalance";
import type { BoundaryFacts, CompareFacts, NextBrightFacts, PercentileFacts } from "./sajuGrade";

/**
 * 올해의 사주 등급 in English (plan 2026-12-02 5.4): the facts of lib/sajuGrade.ts worded from messages/en/grade.json (drafts
 * until the owner's review). Its own module, so the Korean screens never load it. Like the Korean, it never shows a score.
 */

const t = (source: string, values: MessageValues = {}) => formatMessage(source, values, "en");
const list = new Intl.ListFormat("en", { type: "conjunction" });
const words: Readonly<Record<string, string>> = messages.numberWords;

export const GRADE_NICKNAME_EN: Readonly<Record<GradeLetter, string>> = messages.GRADE_NICKNAME;
const LINE: Readonly<Record<GradeLetter, string>> = messages.LINE;
/** The card's line under the grade; it names no year, so a chip's other year reads the same. */
export const gradeLineEn = (grade: GradeLetter): string => LINE[grade];
export const GRADE_FIXED_LINE_EN = messages.GRADE_FIXED_LINE;
export const GRADE_CONSENT_EN = messages.GRADE_CONSENT;
export const GRADE_NOTICE_EN = messages.GRADE_NOTICE;

/** The 간지 in the Revised Romanization, as the 2027 keyword pages spell them (lib/keyword2027.ts). */
const STEM_ROMAN = ["Gap", "Eul", "Byeong", "Jeong", "Mu", "Gi", "Gyeong", "Sin", "Im", "Gye"] as const;
const BRANCH_ROMAN = ["ja", "chuk", "in", "myo", "jin", "sa", "o", "mi", "sin", "yu", "sul", "hae"] as const;
const roman = (gz: string) =>
  `${STEM_ROMAN[STEMS.indexOf(gz[0] as (typeof STEMS)[number])]}-${BRANCH_ROMAN[BRANCHES.indexOf(gz[1] as (typeof BRANCHES)[number])]}`;
const HANJA: Readonly<Record<SajuElement, string>> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
/** "Water (水)", as the translators' glossary writes 물(수) */
const label = (e: SajuElement) => `${sajuGlossary("en").elements[e]} (${HANJA[e]})`;

/** "2026 Byeong-o year (丙午)" */
export function yearNameEn(year: number): string {
  const gz = ganzhiOfYear(year);
  return t(messages.yearName, { year: String(year), name: roman(gz), ganzhi: gz });
}

export function nextBrightLineEn(facts: NextBrightFacts): string {
  const m = messages.nextBrightLine;
  if (facts.kind === "named") return t(m.named, { next: yearNameEn(facts.next.year) });
  if (facts.kind === "pastChips") {
    const next = yearNameEn(facts.next.year);
    return facts.noneInChips ? t(m.noneInChips, { next }) : t(m.noneAfter, { next, from: String(facts.year + 1), lastChip: String(facts.lastChip) });
  }
  const why = facts.only ? t(m.why, { count: words[facts.glyphs] ?? String(facts.glyphs), element: label(facts.only) }) : "";
  return t(m.never, { why, grades: list.format(facts.grades) });
}

export function compareLineEn(facts: CompareFacts): string {
  const m = messages.compareLine;
  const head = t(m.head, { friend: facts.friend, mine: facts.mine });
  if (facts.kind === "same") return t(m.same, { head });
  if (facts.kind === "higher" || !facts.then) return head;
  const { year, grade } = facts.then;
  return t(grade === facts.friend ? m.thenSame : m.thenAbove, { head, year: String(year), grade });
}

// ---- observations: the Korean balanceLine, flowLine and yearLine, worded ----

export function balanceLineEn(counts: Readonly<Record<SajuElement, number>>): string {
  const m = messages.balanceLine;
  const empty = ELEMENTS.filter((e) => counts[e] === 0);
  if (empty.length) {
    const shown = 5 - empty.length;
    return t(m.empty, { shown: words[shown]!, shownCount: shown, missing: list.format(empty.map(label)), missingCount: empty.length });
  }
  const most = Math.max(...ELEMENTS.map((e) => counts[e]));
  const top = ELEMENTS.filter((e) => counts[e] === most);
  return t(m.full, { top: list.format(top.map(label)), topCount: top.length, count: words[most]! });
}

export function flowLineEn(saengs: number, total: number): string {
  const m = messages.flowLine;
  return t(saengs === 0 ? m.none : saengs === total ? m.all : m.some, { saengs, total });
}

type Meets = "empty" | "most" | "some";

export function yearLineEn(counts: Readonly<Record<SajuElement, number>>, year: number): string {
  const m = messages.yearLine;
  const gz = ganzhiOfYear(year);
  const most = Math.max(...ELEMENTS.map((e) => counts[e]));
  const meets = (e: SajuElement): Meets => (counts[e] === 0 ? "empty" : counts[e] === most ? "most" : "some");
  const stem = stemElement(gz[0]!);
  const branch = branchElement(gz[1]!);
  const name = yearNameEn(year);
  if (stem === branch) return t(m.same, { year: name, element: label(stem), meets: messages.MEETS_END[meets(stem)] });
  if (meets(stem) === meets(branch)) return t(m.both, { year: name, elements: list.format([label(stem), label(branch)]), meets: messages.MEETS_END[meets(stem)] });
  return t(m.mixed, { year: name, stem: label(stem), stemMeets: messages.MEETS_AND[meets(stem)], branch: label(branch), branchMeets: messages.MEETS_END[meets(branch)] });
}

/** The balance, flow and this-year lines for `year`, in that order, as gradeObservations. */
export function gradeObservationsEn(chart: GradeChart, year: number): [string, string, string] {
  const counts = elementCountsOf(chart);
  const pairs = adjacentPairs(chart);
  return [balanceLineEn(counts), flowLineEn(pairs.filter((p) => p.link === "상생").length, pairs.length), yearLineEn(counts, year)];
}

// ---- the top % (only on the how-it-works part) and the boundary notice ----

export function percentileTextEn(facts: PercentileFacts): string {
  const m = messages.gradePercentile;
  const head = t(facts.hourKnown ? m.headKnown : m.headUnknown, { population: facts.population });
  const counted = facts.hourKnown ? m.countedKnown : m.countedUnknown;
  return facts.grade === "C" ? t(m.band, { head, counted }) : t(m.top, { head, counted, topPercent: facts.topPercent });
}

const PILLAR: Readonly<Record<PillarKey, string>> = messages.boundaryNotice.pillar;

export function boundaryMessageEn(facts: BoundaryFacts): string {
  const m = messages.boundaryNotice;
  const becomes = list.format(facts.becomes.map(({ pillar, gz }) => t(m.becomes, { pillar: PILLAR[pillar], name: roman(gz), ganzhi: gz })));
  const { year, grade } = facts.theirs;
  return t(m.message, { turns: PILLAR[facts.turns], becomes, year: yearNameEn(year), grade, nickname: GRADE_NICKNAME_EN[grade] });
}
