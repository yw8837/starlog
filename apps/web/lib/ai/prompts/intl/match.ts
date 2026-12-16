import "server-only";
import type { SajuChart, SajuElement } from "@starlog/core";
import type { MatchPartAIntl } from "../../schemasIntl";
import { MATCH_THEME_COUNT, type MatchReadingFactsIntl } from "../../validatePremiumIntl";
import { buildMatchFacts, type MatchRelation } from "../match";
import { ORDER, PRODUCES, SAME_GLYPH, SAME_PILLAR, branchRelations, elementOf, monthPillarAt, stemRelations, tenGod, yearGanzhi, type Placed } from "../saju";
import { INTL_CORE, PERIOD_THEME_RULE } from "./core";
import { FOLLOW_UP_FORMAT_EN, cleanUserTextEn } from "./followup";
import { LENGTHS, wordTarget, words } from "./lengths";
import {
  DAY_MASTER_IMAGE_EN, OTHER_CHART_RULE_EN, SAJU_RULES_EN, buildSajuFactsIntl, elementEn, factsBlockEn, glyphElementEn, glyphNameEn, pillarNameEn,
  relationsEn, tenGodEn, type SajuFactsEn, type SajuProfileIntl,
} from "./saju";

/**
 * The English compatibility reading (plan 2026-12-07 task 6.6), designed anew as a reflective reading (owner decision 2, design
 * §6.2): the two charts, then four themes for the year: where the two tend to clash and how to treat each other. No verdicts, no
 * outcome statements, no months or dates. Built from the facts the Korean reading computes (prompts/match.ts buildMatchFacts: the
 * allow-list, the other person's chart), with the relations, the 10-year Luck Pillars and the twelve months ahead computed again
 * with English places. The other person reaches the model by their Day Master, the tilt of their elements and the names of the
 * relations only (owner 2026-10-17), never their pillars, day branch, birth year or luck pillars. Two parts, as lib/premium/run.ts
 * PART_COUNTS (match: 2). Korean prompts/match.ts is not touched.
 */

/** How the prompt names the relationship the reader chose (prompts/match.ts MATCH_RELATIONS). */
export const MATCH_RELATION_EN: Record<MatchRelation, string> = {
  lover: "Partners in a relationship",
  crush: "Someone the reader is drawn to, not together yet",
  spouse: "A married couple",
  friend: "Friends",
  coworker: "Coworkers",
  family: "Family",
};

/**
 * Review vf2 M5(c): this reading names no months (EN-09, with no exception for the 10-year Luck Pillars), so the reader's chart
 * reaches it with its month-and-year spans cut to the year ("March 2021" to "2021"): what the model never sees, it never copies.
 */
const MONTH_YEAR_EN = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/g;
const yearsOnlyEn = (text: string) => text.replace(MONTH_YEAR_EN, "$1");

/** What the model hears of the other person: their Day Master and the tilt of their elements. */
export interface PartnerViewEn {
  dayMaster: { name: string; element: string; polarity: "yang" | "yin"; image: string };
  elements: { basis: string; most: string[]; fewest: string[] };
  timeKnown: boolean;
}

/** A relation by name only: no members, so no glyph of the other person's. */
export interface RelationTypeEn {
  type: string;
  note?: string;
}

/** What lies between the two charts, in English. */
export interface PairFactsEn {
  dayMasters: {
    me: string;
    partner: string;
    /** "the sun in the sky × a great river and the sea" */
    images: string;
    partnerIsToMe: string;
    meIsToPartner: string;
    meeting: string;
    stems: RelationTypeEn[];
  };
  elements: {
    basis: string;
    me: Record<string, number>;
    partnerMost: string[];
    partnerFewest: string[];
    /** elements the reader lacks and the other person has */
    partnerFillsMine: string[];
    mineFillsPartner: string[];
    bothMost: string[];
    bothMissing: string[];
  };
  /** the two day branches, the closest seats: the relations by name */
  dayBranches: RelationTypeEn[];
  luck: { me: string | null; partner: string | null; changes: string[]; sharedYears: string[] };
  /** the twelve months ahead, counted: which months they are is left out (no dates in this reading) */
  yearAhead: { basis: string; withMyDay: string[]; withTheirDay: string[]; withBoth: string; tenGods: string[] };
  limits: string[];
}

export interface MatchFactsEn {
  me: SajuFactsEn;
  partner: PartnerViewEn;
  pair: PairFactsEn;
  relation: MatchRelation;
  /** what the reader calls the other person, cleaned ("" when not given) */
  label: string;
  /** the reader's one-line concern about the two of them, cleaned */
  concern: string;
  check: MatchReadingFactsIntl;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** The reading's moment in Seoul, as the Korean reading counts months and years (prompts/match.ts kstYm). */
const kst = (ms: number) => {
  const d = new Date(ms + 9 * 3_600_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
};
const ymOf = (p: { year: number; month: number }) => `${p.year}-${pad(p.month)}`;

/** A branch meets another by a relation (binds or faces off); the same glyph only repeats one, so it does not count. */
const meets = (a: Placed, b: Placed) => branchRelations(a, b).filter((r) => r.type !== SAME_GLYPH && r.type !== SAME_PILLAR);
/** "Clash (沖): 2 of the 12 months", the most first. */
const tally = (lists: readonly string[][]) => {
  const counts = new Map<string, number>();
  for (const list of lists) for (const item of new Set(list)) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((x, y) => y[1] - x[1]).map(([item, n]) => `${item}: ${n} of the 12 months`);
};

const BRANCH_ANIMAL = /\b(?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig)\b/;
/** A relation's name and note without its members; a note that names an animal (the Rat and Rabbit punishment) would name a glyph. */
const typesOnly = (relations: ReturnType<typeof relationsEn>): RelationTypeEn[] =>
  relations.map(({ type, note }) => ({ type, ...(note && !BRANCH_ANIMAL.test(note) ? { note } : {}) }));

/** How the two Day Masters' elements meet: one feeds the other, or one checks (trims) the other. */
function meetingEn(mine: SajuElement, theirs: SajuElement): string {
  const a = elementEn(mine);
  const b = elementEn(theirs);
  if (mine === theirs) return `Both Day Masters are ${a}: the same element on both sides.`;
  if (PRODUCES[mine] === theirs) return `${a} feeds ${b}: your Day Master feeds the other person's.`;
  if (PRODUCES[theirs] === mine) return `${b} feeds ${a}: the other person's Day Master feeds yours.`;
  if (PRODUCES[PRODUCES[mine]] === theirs) return `${a} checks ${b}: your Day Master trims (presses on) the other person's.`;
  return `${b} checks ${a}: the other person's Day Master trims (presses on) yours.`;
}

export function buildMatchFactsIntl(
  meChart: SajuChart,
  partnerChart: SajuChart,
  input: { relation: MatchRelation; label?: string; concern?: string; meProfile?: SajuProfileIntl },
  now: number,
  opts: { placeLabel?: string } = {},
): MatchFactsEn {
  const ko = buildMatchFacts(meChart, partnerChart, { relation: input.relation }, now);
  const me = buildSajuFactsIntl(meChart, now, input.meProfile, { placeLabel: opts.placeLabel, monthly: false });
  const myDay = meChart.pillars.day;
  const theirDay = partnerChart.pillars.day;
  const ce = meChart.elements;
  const pe = partnerChart.elements;
  const maxA = Math.max(...ORDER.map((e) => ce[e]));
  const maxB = Math.max(...ORDER.map((e) => pe[e]));
  const minB = Math.min(...ORDER.map((e) => pe[e]));

  const partner: PartnerViewEn = {
    dayMaster: {
      name: glyphNameEn(theirDay.stem),
      element: glyphElementEn(theirDay.stem),
      polarity: "甲丙戊庚壬".includes(theirDay.stem) ? "yang" : "yin",
      image: DAY_MASTER_IMAGE_EN[theirDay.stem] ?? "",
    },
    elements: { basis: me.prompt.elements.basis, most: ORDER.filter((e) => pe[e] === maxB).map(elementEn), fewest: ORDER.filter((e) => pe[e] === minB).map(elementEn) },
    timeKnown: ko.partner.input.timeKnown,
  };

  // the 10-year Luck Pillars: mine now and my changes within three years; the other person's change in words, without a year
  const nowYm = ymOf(kst(now));
  const until = ymOf(kst(now + 3 * 365 * 86_400_000));
  const cur = me.prompt.luck?.current;
  const changes = (me.ko.luck?.cycles ?? []).filter((c) => c.from !== null && c.from > nowYm && c.from <= until);
  const next = ko.partner.luck?.cycles.find((c) => c.from !== null && c.from > nowYm);
  let partnerLuck: string | null = null;
  if (next?.from) {
    const months = (Number(next.from.slice(0, 4)) - kst(now).year) * 12 + Number(next.from.slice(5, 7)) - kst(now).month;
    const years = Math.max(1, Math.ceil(months / 12));
    // worded so the sentence, copied as the prompt asks, reads as a chart fact and not as a prediction (NP-02, NP-05)
    partnerLuck = years <= 3
      ? `The other person's 10-year Luck Pillar is in its last ${years === 1 ? "year" : `${years} years`}.`
      : "The other person's 10-year Luck Pillar stays the same for at least three more years.";
  }

  // this year and the next two: the year's pillar that meets both day branches
  const shared = [0, 1, 2].flatMap((k) => {
    const year = kst(now).year + k;
    const gz = yearGanzhi(year);
    const at: Placed = { glyph: gz.charAt(1), at: "the year's branch" };
    const mine = relationsEn(meets(at, { glyph: myDay.branch, at: "your day branch" })).map((r) => r.type);
    const theirs = relationsEn(meets(at, { glyph: theirDay.branch, at: "their day branch" })).map((r) => r.type);
    return mine.length && theirs.length ? [`${year}, the ${pillarNameEn(gz)} year, meets both day branches: ${mine.join(" and ")} with yours, ${theirs.join(" and ")} with the other person's.`] : [];
  });

  // the twelve months ahead (each read on the 15th at noon in Seoul, as the Korean reading reads them), counted
  const start = kst(now);
  const months = Array.from({ length: 12 }, (_, i) => {
    const year = start.year + Math.floor((start.month - 1 + i) / 12);
    const month = ((start.month - 1 + i) % 12) + 1;
    const pillar = monthPillarAt(Date.UTC(year, month - 1, 15, 3), "month", myDay.stem, []);
    const at: Placed = { glyph: pillar.gz.charAt(1), at: "the month's branch" };
    return {
      ym: ymOf({ year, month }),
      tenGod: tenGodEn(pillar.stemTenGod),
      mine: relationsEn(meets(at, { glyph: myDay.branch, at: "your day branch" })).map((r) => r.type),
      theirs: relationsEn(meets(at, { glyph: theirDay.branch, at: "their day branch" })).map((r) => r.type),
    };
  });
  const both = months.filter((m) => m.mine.length && m.theirs.length).length;

  const pair: PairFactsEn = {
    dayMasters: {
      me: me.prompt.dayMaster.name,
      partner: partner.dayMaster.name,
      images: `${me.prompt.dayMaster.image} × ${partner.dayMaster.image}`,
      partnerIsToMe: tenGodEn(tenGod(myDay.stem, theirDay.stem)),
      meIsToPartner: tenGodEn(tenGod(theirDay.stem, myDay.stem)),
      meeting: meetingEn(elementOf(myDay.stem), elementOf(theirDay.stem)),
      stems: typesOnly(relationsEn(stemRelations({ glyph: myDay.stem, at: "your day stem" }, { glyph: theirDay.stem, at: "their day stem" }))),
    },
    elements: {
      basis: me.prompt.elements.basis,
      me: me.prompt.elements.counts,
      partnerMost: partner.elements.most,
      partnerFewest: partner.elements.fewest,
      partnerFillsMine: ORDER.filter((e) => ce[e] === 0 && pe[e] > 0).map(elementEn),
      mineFillsPartner: ORDER.filter((e) => pe[e] === 0 && ce[e] > 0).map(elementEn),
      bothMost: ORDER.filter((e) => ce[e] === maxA && pe[e] === maxB).map(elementEn),
      bothMissing: ORDER.filter((e) => ce[e] === 0 && pe[e] === 0).map(elementEn),
    },
    dayBranches: typesOnly(relationsEn(branchRelations({ glyph: myDay.branch, at: "your day branch" }, { glyph: theirDay.branch, at: "their day branch" }))),
    luck: {
      me: cur ? yearsOnlyEn(`${cur.name}, from ${cur.from} to ${cur.to} · its stem: ${cur.stemTenGod} · its branch: ${cur.branchTenGod}`) : null,
      partner: partnerLuck,
      changes: changes.map((c) => `In ${c.from!.slice(0, 4)}, your chart moves into the 10-year Luck Pillar ${pillarNameEn(c.gz)}.`),
      sharedYears: shared,
    },
    yearAhead: {
      basis: "The month pillars of the twelve months ahead, counted by how each month's branch meets each day branch and by what each month's stem is to the reader. Which months they are is left out on purpose: this reading names no months.",
      withMyDay: tally(months.map((m) => m.mine)),
      withTheirDay: tally(months.map((m) => m.theirs)),
      withBoth: `${both} of the 12 months ${both === 1 ? "meets" : "meet"} both day branches.`,
      tenGods: tally(months.map((m) => [m.tenGod])),
    },
    limits: [
      ...(partner.timeKnown ? [] : ["The other person's birth time is unknown, so their side is read from six characters, without the hour pillar."]),
      "The two charts were read side by side; nothing in them was turned into a number.",
    ],
  };

  const label = cleanUserTextEn(input.label ?? "");
  const concern = cleanUserTextEn(input.concern ?? "");
  const limitGlyphs = me.check.allowed.limitGlyphs;
  const check: MatchReadingFactsIntl = {
    facts: { ...me.check, allowed: { ...ko.allowed, ...(limitGlyphs ? { limitGlyphs } : {}) }, marriage: me.check.marriage || input.relation === "spouse" },
    meBirthYear: me.ko.input.birthYear,
    partner: {
      pillars: ko.partner.pillars.map((p) => ({ gz: p.gz })),
      luck: ko.partner.luck ? { cycles: ko.partner.luck.cycles.map((c) => ({ gz: c.gz, ...(c.from ? { from: c.from } : {}) })) } : null,
      dayBranch: theirDay.branch,
      birthYear: ko.partner.input.birthYear,
    },
    monthsAhead: months.map((m) => m.ym),
    relation: input.relation,
    label,
    concern,
    dayStems: [myDay.stem, theirDay.stem],
    dayBranches: pair.dayBranches.map((r) => r.type),
    luckNow: me.ko.luck?.current?.gz ?? null,
  };
  return { me, partner, pair, relation: input.relation, label, concern, check };
}

// ---- headings (code-owned) ----

export const MATCH_HEADINGS_EN = {
  preview: "A first look at the two of you",
  dayMasters: "Your two Day Masters",
  elements: "What each of you brings, and what you share",
  pillars: "The two day branches: the closest seats",
  luck: "Your ten-year stretch and the years ahead",
  themes: "Themes for the year",
  clash: "Where you tend to clash",
  care: "How to treat each other",
  together: "Words and acts that land well",
  avoid: "What to avoid, and what to try instead",
  action: "Something to try this week",
  observation: "A sign to notice in the coming weeks",
} as const;

/** The four themes, in the order the part writes them, each on its own ground in the facts. */
export const MATCH_THEME_HEADINGS_EN = [
  "When your two ways of doing things meet",
  "Too much of one element, too little of another",
  "Close quarters: what the day branches stir",
  "The year ahead for the two of you",
] as const;

/** What the full reading holds, in order (the same for every pair: no months, no bands). */
export function matchLockedTocEn(): string[] {
  const h = MATCH_HEADINGS_EN;
  return [h.dayMasters, h.elements, h.pillars, h.luck, ...MATCH_THEME_HEADINGS_EN, h.together, h.avoid, h.action, h.observation];
}

const partnerName = (m: MatchFactsEn) => m.label || "the other person";

/** Up to three code-written lines for the free preview: what is there, never a verdict. */
export function matchPreviewFactsEn(m: MatchFactsEn): string[] {
  const p = m.pair;
  const lines = [`Your two Day Masters · ${p.dayMasters.images}`];
  if (p.dayBranches.length) lines.push(`Between your day branches · ${p.dayBranches.map((r) => r.type).join(", ")}`);
  else if (p.dayMasters.stems.length) lines.push(`Between your Day Masters · ${p.dayMasters.stems.map((r) => r.type).join(", ")}`);
  const fills = [...p.elements.partnerFillsMine.map((e) => `${partnerName(m)} brings ${e}`), ...p.elements.mineFillsPartner.map((e) => `you bring ${e}`)];
  if (fills.length) lines.push(`Elements · ${fills.slice(0, 2).join(", ")}`);
  return lines.slice(0, 3);
}

// ---- the system prompt ----

/** The rule on the other person, in place of the one-chart readings' OTHER_CHART_RULE_EN. */
const MATCH_OTHER_RULE_EN =
  "- The other person shows by their Day Master, the tilt of their elements and the names of the relations only: never their pillars, their day or year branch, their birth year, age or animal sign, or their 10-year Luck Pillars and when those start. Say what <pair_facts> say of their 10-year Luck Pillar close to those words, as a plain sentence about them (\"their 10-year Luck Pillar is in its last three years\"), without a year and never framed as what the facts say. Never guess their day branch from a relation, and never ask for their chart.";

const MATCH_FORMATS_EN = `# The compatibility reading
This reading looks at two people as themes for the year: where the two of you tend to clash and how to treat each other. <facts> hold the reader's chart. <partner> holds the other person's Day Master and the tilt of their elements, nothing more. <pair_facts> hold what lies between the two charts, all of it computed: how the two Day Masters meet and what each is to the other, where the elements fill in or pile up, the relations between the two day branches by name, the reader's 10-year Luck Pillar now and any change within three years, what can be said of the other person's, the years that stir both day branches, and the twelve months ahead counted by how they meet each day branch. <relation> is the relationship the reader chose.
- Call the other person by the name in <user_context>, or "the other person" if none is given, and write from the reader's side.
- No verdicts and no scores: never say the two are compatible or not, a good or a bad match, soulmates or made for each other, not even to decline it. Say where they fill each other in, where they tend to clash, and what to try then.
- No outcome statements: nothing the relationship becomes, nothing either person does or feels later. Never tell or hint at marriage, divorce, a breakup or getting back together. A married couple's daily life now can be read; nothing ahead is promised.
- The other person's feelings, intentions and private thoughts are never stated as fact: a chart shows a temperament, not a present mood. Say so once, briefly, in the whole reading.
- No gender roles: gender set only the direction of the 10-year Luck Pillars.
- For friends, coworkers or family, no romance words (romance, dating, crush, confession, breakup, kiss and the like).
- No months, no seasons and no dates: the year ahead is themes, not a calendar. Name a year only as <pair_facts> give it, and the months ahead only by how many of them meet each day branch, never which ones. A season comes up only as the season someone was born in. The 10-year Luck Pillars go by year or age only ("from 2021 to 2031", "in 2028"), never by a month.
- Each section moves from its ground in the charts to one everyday scene the two of them share (for coworkers a meeting or a shared task, for family a meal together or a phone call, for partners plans and messages), then to one small thing to try, opening on a verb.
- A scene names no weekday, month or clock time: write "a day off you both share", never "a free Saturday together".
- A claim about temperament gets a check the reader can make ("if …, this fits; if …, it reads less well"): twice in the whole reading, worded differently each time.

## match-teaser (the free preview)
- summary: ${wordTarget(LENGTHS.matchTeaser)}: the two Day Masters as one picture, the most telling fact in <pair_facts> (how the Day Masters meet, or the day branches' relation), one element one of you brings that the other lacks, one sentence that touches the concern if there is one, and one small thing to try this week. No 10-year Luck Pillars and nothing about the year ahead.

## match-a (the two charts)
- dayMasters: ${wordTarget(LENGTHS.matchSection)}: name both Day Masters by their English names with the hanja in brackets, how their elements meet, what each is to the other (both ways: plain words first, the term in brackets), a relation between the two stems if <pair_facts> give one, and one check the reader can make.
- elements: ${wordTarget(LENGTHS.matchSection)}: the reader's element counts beside the other person's most and fewest, what one of you has that the other lacks (both ways), and the scene made by the elements you both have most and both lack.
- pillars: ${wordTarget(LENGTHS.matchSection)}: the relations between the two day branches, by name as <pair_facts> give them ("Six Harmony (六合)", "Clash (沖)"), and the closeness or distance they make day to day; if there are none, say so in one plain sentence, without listing the relations that are absent, and what that plain distance is like. How the Day Masters meet belongs to dayMasters: do not repeat it.
- luck: ${wordTarget(LENGTHS.matchSection)}: the reader's 10-year Luck Pillar now, by name with its span in years and its Ten Gods, the reader's change within three years if there is one, by its year, what <pair_facts> say of the other person's, close to those words, and the years that stir both day branches; as phases, never graded: what each phase shows now and what the reader can do, never what it brings or how the other person changes.
- The reader's concern is answered in this part, in the section it fits best.

## match-b (themes for the year and how to treat each other)
- <earlier> holds the first sentences of the part already written: do not repeat them.
- themes: exactly ${MATCH_THEME_COUNT}, in this order: 1. how your two ways of doing things meet (the Day Masters and what each is to the other); 2. the elements you both have most or both lack; 3. what the day branches stir; 4. the year ahead (the years that stir both day branches, the months ahead as counted, the 10-year Luck Pillars). Each with:
  - clash: ${wordTarget(LENGTHS.matchClash)}: where the two of you tend to clash on this theme, from its ground, then one scene to check it against.
  - care: ${wordTarget(LENGTHS.matchCare)}: how to treat each other on this theme: one thing to try, opening on a verb.
- together: ${wordTarget(LENGTHS.matchTogether)}: words and acts that land well with the other person: one sentence of ground (how the Day Masters meet, what each is to the other, the element one of you brings), then two or three things to say and two or three things to do, each opening on a verb.
- avoid: ${wordTarget(LENGTHS.matchTogether)}: words and acts that tend to clash: one sentence of ground (the day branches' relation, the elements both have most or both lack), then two or three of them, each followed by what to say or do instead, opening on a verb. Blame no one.
- action: ${wordTarget(LENGTHS.matchAction)}: one small thing to try this week, together or alone.
- observation: ${wordTarget(LENGTHS.matchObservation)}: one sign to notice in the coming weeks.
- followUps: one to three questions the reader might ask next, ${words(LENGTHS.followUp[1])} words or fewer each.

## followup on the compatibility reading
- As the followup format below. A question about the other person's feelings is answered with signs the reader can check and ways to talk, never with their feelings. A question about a date is answered with phases and themes, never a date.`;

/** The core's period line (a month with a step to try), in place of which this reading, naming no months, speaks of the year. */
const MATCH_PERIOD_RULE_EN = `The year ahead may carry a theme and a step to try together ("this year, try one shared evening a week"), never an event, a month or a date.`;

/** The English compatibility system prompt. Stable, so it caches. */
export const MATCH_SYSTEM_EN = [
  INTL_CORE.replace(PERIOD_THEME_RULE, MATCH_PERIOD_RULE_EN),
  SAJU_RULES_EN.replace(OTHER_CHART_RULE_EN, MATCH_OTHER_RULE_EN),
  `# Formats\n\n${MATCH_FORMATS_EN}\n\n${FOLLOW_UP_FORMAT_EN}`,
].join("\n\n");

// ---- user messages ----

function matchUserContextEn(m: MatchFactsEn): string {
  const p = m.me.profile;
  const lines = [
    `Love status: ${p.loveStatus ?? "not given"}`,
    `Work status: ${p.workStatus ?? "not given"}`,
    `One-line concern about the two of them: ${m.concern || "none"}`,
    `What the reader calls the other person: ${m.label || "not given; say \"the other person\""}`,
    m.check.facts.marriage
      ? "Marriage is part of this reader's topic: daily life now, a sentence or two, nothing promised ahead."
      : "Marriage is not this reader's topic.",
  ];
  return `<user_context>\n${lines.join("\n")}\n</user_context>`;
}

/** The reader's chart, what is said of the other person, the pair's facts and the reader's context: shared by every call (cached). */
export function matchSharedEn(m: MatchFactsEn): string {
  return [
    yearsOnlyEn(factsBlockEn(m.me)),
    `<partner>\n${JSON.stringify(m.partner)}\n</partner>`,
    `<pair_facts>\n${JSON.stringify(m.pair)}\n</pair_facts>`,
    `<relation>\n${MATCH_RELATION_EN[m.relation]}\n</relation>`,
    matchUserContextEn(m),
  ].join("\n");
}

export const matchTeaserPromptEn = () => "<task>match-teaser</task>";

const firstSentence = (text: string) => text.trim().split(/(?<=[.?!])\s+/)[0] ?? text.trim();

/** Part 0 (the two charts) or 1 (themes for the year and how to treat each other), with part 0's first sentences. */
export function matchPartPromptEn(index: number, prior: { a?: MatchPartAIntl }): string {
  if (index === 0) return "<task>match-a</task>";
  const h = MATCH_HEADINGS_EN;
  const earlier = prior.a
    ? [
        `${h.dayMasters}: ${firstSentence(prior.a.dayMasters.body)}`,
        `${h.elements}: ${firstSentence(prior.a.elements.body)}`,
        `${h.pillars}: ${firstSentence(prior.a.pillars.body)}`,
        `${h.luck}: ${firstSentence(prior.a.luck.body)}`,
      ]
    : [];
  return ["<task>match-b</task>", `<earlier>\n${earlier.join("\n")}\n</earlier>`].join("\n");
}
