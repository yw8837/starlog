import "server-only";
import type { SajuChart } from "@starlog/core";
import type { NewYearPartAIntl, NewYearPartBIntl } from "../../schemasIntl";
import type { NewYearFactsIntl } from "../../validatePremiumIntl";
import { NEWYEAR_REFERENCE_MS, buildNewYearFacts } from "../newyear";
import { INTL_CORE } from "./core";
import { FOLLOW_UP_FORMAT_EN } from "./followup";
import { LENGTHS, wordBand, wordTarget, words } from "./lengths";
import {
  SAJU_RULES_EN, buildSajuFactsIntl, factsBlockEn, monthEn, monthYearEn, natalPlacedEn, pillarNameEn, tenGodEn, userContextBlockEn, type MonthEn,
  type SajuFactsEn, type SajuProfileIntl,
} from "./saju";

/**
 * The English 2027 reading (plan 2026-12-07 task 6.5), designed anew as a reflective reading (owner decision 2, design §6.2): the
 * year as a whole, then each month as one theme to watch and one thing to try, from the same computed facts the Korean reading uses
 * (prompts/newyear.ts buildNewYearFacts: the chart as of mid-2027, January's year pillar, the twelve month pillars, a 10-year Luck
 * Pillar change within 2027), worded in English. No events, no good or bad months, no dates, no lucky section. Three parts, as
 * lib/premium/run.ts PART_COUNTS ("newyear-2027": 3). Korean prompts/newyear.ts is not touched.
 */

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** A month of 2027, read by the month pillar that opens in it (the 15th, noon in Seoul, as the Korean reading reads it). */
export interface NewYearMonthEn extends Omit<MonthEn, "when"> {
  month: number;
  monthName: string;
  /** the year's pillar in force that month: 2026's in January, 2027's from the Start of Spring */
  yearPillar: string;
}

export interface YearFactsEn {
  year: 2027;
  january: { gz: string; name: string; stemTenGod: string; branchTenGod: string; note: string };
  months: NewYearMonthEn[];
  luckChange: string | null;
}

/** Everything the 2027 reading is built from: the chart's English facts as of mid-2027, the year's facts, and what the checks read. */
export interface NewYearFactsEn {
  saju: SajuFactsEn;
  year: YearFactsEn;
  check: NewYearFactsIntl;
}

export function buildNewYearFactsIntl(chart: SajuChart, profile?: SajuProfileIntl, opts: { placeLabel?: string } = {}): NewYearFactsEn {
  const saju = buildSajuFactsIntl(chart, NEWYEAR_REFERENCE_MS, profile, { ...opts, monthly: false });
  const ko = buildNewYearFacts(chart);
  const natal = natalPlacedEn(chart);
  const months: NewYearMonthEn[] = ko.year.months.map((m) => ({
    month: m.month,
    monthName: MONTH_NAMES[m.month - 1]!,
    yearPillar: pillarNameEn(m.yearGz),
    ...monthEn(m, natal),
  }));

  const jan = ko.year.january;
  const january = {
    gz: jan.gz,
    name: pillarNameEn(jan.gz),
    stemTenGod: tenGodEn(jan.stemTenGod),
    branchTenGod: tenGodEn(jan.branchMainTenGod),
    note: `Until the Start of Spring (立春), the year's pillar is still the ${pillarNameEn(jan.gz)} year of 2026, so January belongs to it.`,
  };

  const cycles = saju.ko.luck?.cycles ?? [];
  const change = cycles.find((c) => c.from !== null && c.from >= "2027-01" && c.from <= "2027-12");
  const before = change ? cycles[cycles.indexOf(change) - 1] : undefined;
  const luckChange = change?.from
    ? `Around ${monthYearEn(change.from)}, the chart moves${before ? ` from the 10-year Luck Pillar ${pillarNameEn(before.gz)}` : ""} into ${pillarNameEn(change.gz)}.`
    : null;

  const limitGlyphs = saju.check.allowed.limitGlyphs;
  const check: NewYearFactsIntl = {
    facts: { ...saju.check, allowed: { ...ko.allowed, ...(limitGlyphs ? { limitGlyphs } : {}) } },
    annual: { gz: saju.prompt.annual.gz, stemTenGod: saju.prompt.annual.stemTenGod, branchTenGod: saju.prompt.annual.branchTenGod },
    january: { gz: jan.gz },
    months: months.map((m) => ({ gz: m.gz, stemTenGod: m.stemTenGod, branchTenGod: m.branchTenGod })),
    luck: { current: saju.ko.luck?.current?.gz ?? null, changeTo: change?.gz ?? null },
  };
  return { saju, year: { year: 2027, january, months, luckChange }, check };
}

// ---- headings (code-owned) ----

export const NEWYEAR_HEADINGS_EN = {
  preview: "A first look at your 2027",
  overview: "The Yin Fire Goat (丁未) year and your chart",
  luck: "Your 10 years and where 2027 sits in them",
  areas: "Four parts of your life",
  work: "Work",
  money: "Money",
  relations: "The people close to you",
  health: "Body and daily rhythm",
  theme: "A theme to watch",
  step: "Something to try",
  closing: "How to carry the year",
  observation: "A sign to check first",
} as const;

/** "January: the Yin Metal Ox (辛丑) month, before the Start of Spring (立春), still the Yang Fire Horse (丙午) year". No dates. */
export function monthHeadingEn(m: NewYearMonthEn, january: YearFactsEn["january"]): string {
  if (m.month === 1) return `January: the ${m.name} month, before the Start of Spring (立春), still the ${january.name} year`;
  if (m.month === 2) return `February: the ${m.name} month, from the Start of Spring (立春), the ${m.yearPillar} year`;
  return `${m.monthName}: the ${m.name} month, from ${m.opensAt}`;
}

export function newyearLockedTocEn(n: NewYearFactsEn): string[] {
  const h = NEWYEAR_HEADINGS_EN;
  return [h.overview, h.luck, h.work, h.money, h.relations, h.health, ...n.year.months.map((m) => monthHeadingEn(m, n.year.january)), h.closing, h.observation];
}

/** The preview's fact lines: the 2027 pillar, how it meets the chart, a 10-year Luck Pillar change. */
export function newyearPreviewFactsEn(n: NewYearFactsEn): string[] {
  const a = n.saju.prompt.annual;
  const types = [...new Set(a.relationsToNatal.map((r) => r.type))].filter((t) => t !== "Same glyph" && t !== "Same pillar");
  return [
    `The 2027 pillar · ${a.name} · its stem: ${a.stemTenGod} · its branch: ${a.branchTenGod}`,
    types.length ? `With your chart · ${types.join(", ")}` : "With your chart · no glyphs that bind or face off",
    n.year.luckChange ? `10-year Luck Pillar · ${n.year.luckChange}` : "10-year Luck Pillar · no change within 2027",
  ];
}

// ---- the system prompt ----

const [titleLo, titleHi] = wordBand(LENGTHS.newyearTitle, 0);

const NEWYEAR_FORMATS_EN = `# The 2027 reading
This reading looks at 2027 as themes to watch and things to try. <facts> hold the chart as of mid-2027: the 2027 pillar and the 10-year Luck Pillar 2027 sits in. <year_facts> hold January's year pillar (2026's, until the Start of Spring), the twelve month pillars with their Ten Gods and how each meets the chart, and a 10-year Luck Pillar change within 2027 if there is one. All of it is computed.
- Each month gets one theme to watch and one thing to try. The theme stands on the month's own pillar in <year_facts>: name the month's pillar or one of its Ten Gods, then what it puts in focus, then a scene from the reader's life to check it against. The step is one small thing the reader does that month, opening on a verb ("Pick …", "Set aside …"), and no two months open their step on the same verb.
- A month, a season or the year is never an event: nothing a month brings, holds or has in store, nothing that will happen to the reader or to anyone else. Say what the pillar puts in focus and what is worth trying.
- No good, bad, lucky or dangerous months, and no grades of any period. Say what a month is good for: "a month to …".
- No calendar dates, days of the week or times of day, not even the solar-term days: months and phases only. Each month's heading already names the month, so its theme names it by its pillar.
- January: say once, in January's theme, that until the Start of Spring (立春) the year's pillar is still the one <year_facts> give for January.
- Health: sleep, meals, moving the body and rest; never organs, illnesses or symptoms.
- Money: flow, habits and what to check; never investing, buying, loans, amounts or sums to expect.
- No lucky numbers, colors, directions or the lottery, and nothing that claims to bring luck.
- The reader's love and work status and their concern shape the scenes and steps; the concern is answered first, in the overview.
- A scene names no weekday, month or clock time: write "a free afternoon", never "a Saturday afternoon" or "at 7 pm". The 10-year Luck Pillar's years may be given as its start and end month and year.

## newyear-teaser (the free preview)
- title: a theme for the year, ${titleLo} to ${titleHi} words.
- summary: ${wordTarget(LENGTHS.newyearTeaser)}: what the 2027 pillar is to the reader's Day Master (its Ten God in plain words, the term in brackets), how it meets the chart if <facts> give a relation, a 10-year Luck Pillar change within 2027 if there is one, one sentence that touches <user_context> if it is given, and one small thing to try in January. Name the 2027 pillar by its English name with the hanja in brackets. No month-by-month reading.

## newyear-a (the year as a whole)
- title: as the teaser's.
- overview: ${wordTarget(LENGTHS.newyearOverview)}: name the 2027 pillar and one of its Ten Gods, how it meets the chart, and the theme it sets for the year; answer the reader's concern first if there is one; end on a question the reader can ask themselves.
- luck: ${wordTarget(LENGTHS.newyearLuck)}: name the 10-year Luck Pillar 2027 sits in, with its span and its Ten Gods, and how the 2027 pillar meets it, as what the phase shows now and what the reader can do, never what it brings. If the chart moves into a new 10-year Luck Pillar within 2027, say so, with the month and year in words, and how the two differ. If the birth time is unknown, say in one sentence that the start of the 10-year Luck Pillars can shift by some months.
- areas.work, areas.money, areas.relations, areas.health: ${wordTarget(LENGTHS.newyearArea)} each: a theme to watch for the year in that part of life, one scene from the reader's situation, and one small thing to try; a different scene in each.

## newyear-b (January to June)
- <earlier> holds the first sentences of the part already written: do not repeat them.
- firstHalf: exactly 6 months, January to June in order, each with:
  - theme: ${wordTarget(LENGTHS.newyearMonthTheme)}: name the month's pillar or one of its Ten Gods, what it puts in focus, how it meets the chart if <year_facts> give a relation, and a scene from the reader's life to check it against.
  - step: ${wordTarget(LENGTHS.newyearMonthStep)}: one thing to try that month, opening on a verb, and why it fits the theme.

## newyear-c (July to December and the close)
- <earlier> holds the first sentences of the parts already written: do not repeat them.
- secondHalf: exactly 6 months, July to December in order, by the same rules.
- closing: ${wordTarget(LENGTHS.newyearClosing)}: how to carry the year: the year's thread across the months, what one month starts and the next tests; single out no month and grade none.
- observation: ${wordTarget(LENGTHS.newyearObservation)}: one sign to check in January, or now if January has passed, as something to notice.
- followUps: one to three questions the reader might ask next, ${words(LENGTHS.followUp[1])} words or fewer each.`;

/** The English 2027 system prompt. Stable, so it caches. */
export const NEWYEAR_SYSTEM_EN = [INTL_CORE, SAJU_RULES_EN, `# Formats\n\n${NEWYEAR_FORMATS_EN}\n\n${FOLLOW_UP_FORMAT_EN}`].join("\n\n");

// ---- user messages ----

/** The chart, the year's facts and the reader's context: shared by the preview and all three parts (cached). */
export function newyearSharedEn(n: NewYearFactsEn): string {
  return [factsBlockEn(n.saju), `<year_facts>\n${JSON.stringify(n.year)}\n</year_facts>`, userContextBlockEn(n.saju)].join("\n");
}

export const newyearTeaserPromptEn = () => "<task>newyear-teaser</task>";

const firstSentence = (text: string) => text.trim().split(/(?<=[.?!])\s+/)[0] ?? text.trim();

/** Part 0 (the year), 1 (January to June) or 2 (July to December and the close), with the earlier parts' first sentences. */
export function newyearPartPromptEn(index: number, prior: { a?: NewYearPartAIntl; b?: NewYearPartBIntl }): string {
  if (index === 0) return "<task>newyear-a</task>";
  const h = NEWYEAR_HEADINGS_EN;
  const earlier: string[] = [];
  if (prior.a) {
    earlier.push(`${h.overview}: ${firstSentence(prior.a.overview.body)}`, `${h.luck}: ${firstSentence(prior.a.luck.body)}`);
    for (const k of ["work", "money", "relations", "health"] as const) earlier.push(`${h[k]}: ${firstSentence(prior.a.areas[k].body)}`);
  }
  if (prior.b) prior.b.firstHalf.forEach((m, i) => earlier.push(`${MONTH_NAMES[i]}: ${firstSentence(m.theme)}`));
  return [`<task>${index === 1 ? "newyear-b" : "newyear-c"}</task>`, `<earlier>\n${earlier.join("\n")}\n</earlier>`].join("\n");
}
