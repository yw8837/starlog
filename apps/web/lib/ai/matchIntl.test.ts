import { computeChart, sajuGlossary } from "@starlog/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { HANGUL } from "./locale/script";
import { mockMatchPartAIntl, mockMatchPartBIntl, mockMatchTeaserIntl } from "./mockPremiumIntl";
import { PERIOD_THEME_RULE, SERVICE_RULE } from "./prompts/intl/core";
import {
  MATCH_SYSTEM_EN, MATCH_THEME_HEADINGS_EN, buildMatchFactsIntl, matchLockedTocEn, matchPartPromptEn, matchPreviewFactsEn, matchSharedEn,
  matchTeaserPromptEn, type MatchFactsEn,
} from "./prompts/intl/match";
import { OTHER_CHART_RULE_EN } from "./prompts/intl/saju";
import { MatchPartAIntlSchema, MatchPartBIntlSchema, MatchTeaserDraftIntlSchema, type MatchPartAIntl, type MatchPartBIntl, type MatchTeaserDraftIntl } from "./schemasIntl";
import { MODEL_NAMES } from "./style";
import { rule } from "./testing/intlFixtures";
import { validateMatchFollowUpIntl, validateMatchPartAIntl, validateMatchPartBIntl, validateMatchTeaserIntl } from "./validatePremiumIntl";

/**
 * Plan 2026-12-07 task 6.6: the English compatibility reading, designed anew (owner decision 2): where the two tend to clash and
 * how to treat each other, as themes for the year; no verdicts, no outcome statements, no months or dates. Two parts as
 * lib/premium/run.ts PART_COUNTS (match: 2). The mock provider only: no network.
 */

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1"));
afterEach(() => vi.unstubAllEnvs());

/** 2026-12-08, noon in Seoul: the reading's moment, fixed so the year ahead is the same on every run. */
const NOW = Date.UTC(2026, 11, 8, 3);
/** The rule cases below build their drafts while the file is collected, before beforeEach runs: births abroad opened here too. */
const birth = (patch: Partial<SajuForm>) => {
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  return computeChart(toSajuInputIntl({ ...DEFAULT_SAJU_FORM, ...patch }));
};

/** Invented births: friends with a Singapore birth, a married couple with one time unknown, coworkers with a concern. */
const FIXTURES: Record<string, () => MatchFactsEn> = {
  friends: () =>
    buildMatchFactsIntl(
      birth({ timeKnown: true, year: 1990, month: 6, day: 15, hour: 12, minute: 0, placeId: "sg-singapore" }),
      birth({ timeKnown: true, year: 1992, month: 3, day: 21, hour: 9, minute: 0, placeId: "seoul" }),
      { relation: "friend", label: "Mina", concern: "Our weekend plans keep falling through", meProfile: { loveStatus: "single", workStatus: "employee" } },
      NOW,
      { placeLabel: "a test place" },
    ),
  spouses: () =>
    buildMatchFactsIntl(
      birth({ timeKnown: false, year: 1988, month: 10, day: 2, placeId: "seoul" }),
      birth({ timeKnown: true, year: 1987, month: 1, day: 20, hour: 18, minute: 0, placeId: "sg-singapore" }),
      { relation: "spouse", meProfile: { loveStatus: "married", workStatus: "self-employed" } },
      NOW,
    ),
  coworkers: () =>
    buildMatchFactsIntl(
      birth({ timeKnown: true, year: 1996, month: 8, day: 9, hour: 8, minute: 30, placeId: "seoul" }),
      birth({ timeKnown: false, year: 1995, month: 12, day: 30, placeId: "seoul" }),
      { relation: "coworker", label: "Jordan", concern: "We argue about deadlines", meProfile: { workStatus: "student" } },
      NOW,
    ),
  // review vf4 E2: the family scene is the one match.ts asks for, a meal together or a phone call
  family: () =>
    buildMatchFactsIntl(
      birth({ timeKnown: true, year: 1962, month: 4, day: 3, hour: 7, minute: 0, placeId: "seoul" }),
      birth({ timeKnown: true, year: 1991, month: 11, day: 14, hour: 21, minute: 0, placeId: "seoul" }),
      { relation: "family", label: "Mom", concern: "We talk past each other on the phone" },
      NOW,
    ),
};
const KEYS = Object.keys(FIXTURES);

const TODAY_WORD = /\btoday\b/i;
const PRICE = /[$€£₩¥]\s?\d|\b\d+\.\d\d\b|\b(?:USD|EUR|GBP|KRW)\b/;
const hangulIn = (text: string) => Array.from(text).filter((ch) => HANGUL.test(ch));
const MONTH_NAME = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const BRANCH_GLYPH = /[子丑寅卯辰巳午未申酉戌亥]/;
const ANIMAL = new RegExp(String.raw`\b(?:${Object.values(sajuGlossary("en").branches).join("|")})\b`);

describe("the English compatibility facts and prompts", () => {
  it.each(KEYS)("%s: the other person reaches the model by Day Master, element tilt and relation names only", (key) => {
    const m = FIXTURES[key]!();
    expect(Object.keys(m.partner).sort()).toEqual(["dayMaster", "elements", "timeKnown"]);
    expect(JSON.stringify(m.partner)).not.toMatch(BRANCH_GLYPH);
    for (const r of m.pair.dayBranches) {
      expect(Object.keys(r).every((k) => k === "type" || k === "note")).toBe(true);
      expect(JSON.stringify(r)).not.toMatch(BRANCH_GLYPH);
      expect(JSON.stringify(r)).not.toMatch(ANIMAL);
    }
    expect(m.pair.luck.partner ?? "").not.toMatch(/\d{4}/);
    const shared = matchSharedEn(m);
    const year = m.check.partner.birthYear;
    if (!m.check.facts.allowed.years.includes(year)) expect(shared).not.toMatch(new RegExp(String.raw`\b${year}\b`));
    expect(JSON.stringify(m.pair.yearAhead)).not.toMatch(/January|February|March|April|May|June|July|August|September|October|November|December/);
    // review vf2 M5(c): the reading names no months, so the reader's own 10-year Luck Pillars reach it by year only
    expect(shared.match(MONTH_NAME)?.[0]).toBeUndefined();
  });

  it.each(KEYS)("%s: every prompt carries the pair's facts and never says today", (key) => {
    const m = FIXTURES[key]!();
    const a = mockMatchPartAIntl(m);
    const users = [matchTeaserPromptEn(), matchPartPromptEn(0, {}), matchPartPromptEn(1, { a })];
    const shared = matchSharedEn(m);
    for (const text of [MATCH_SYSTEM_EN.replace(SERVICE_RULE, ""), shared, ...users]) {
      expect(text.match(TODAY_WORD)?.[0]).toBeUndefined();
      expect(text.match(MODEL_NAMES)?.[0]).toBeUndefined();
      expect(text.match(/\bbeta\b/i)?.[0]).toBeUndefined();
      expect(text.match(PRICE)?.[0]).toBeUndefined();
      expect(hangulIn(text)).toEqual([]);
    }
    expect(shared).toContain(m.me.prompt.dayMaster.name);
    expect(shared).toContain(m.partner.dayMaster.name);
    expect(shared).toContain(m.pair.dayMasters.partnerIsToMe);
    for (const r of m.pair.dayBranches) expect(shared).toContain(r.type);
    if (m.me.prompt.luck?.current) expect(shared).toContain(m.me.prompt.luck.current.name);
    if (m.concern) expect(shared).toContain(m.concern);
    if (m.label) expect(shared).toContain(m.label);
    expect(users[2]).toContain("<earlier>");
    expect(users[2]).toContain(a.dayMasters.body.split(". ")[0]!);
  });

  it("states the reflective design and the rules the validator enforces, in plain words", () => {
    for (const [what, re] of [
      ["themes with a clash and a step", /where (?:the two of you|they) tend to clash and how to treat each other/i],
      ["four themes", /exactly 4/],
      ["a step on a verb", /open(?:s|ing)? on a verb/i],
      ["no verdicts", /no verdicts and no scores/i],
      ["no outcomes", /no outcome statements/i],
      ["no marriage or breakup", /never tell or hint at marriage, divorce, a breakup or getting back together/i],
      ["no feelings as fact", /never stated as fact/i],
      ["no months, seasons or dates", /no months, no seasons and no dates/i],
      ["a season only as a birth season (review vf2 M5b)", /a season comes up only as the season someone was born in/i],
      ["the 10-year Luck Pillars by year (review vf2 M5c)", /10-year Luck Pillars go by year or age only/i],
      ["the core's period line in the reading's own words (review vf2 H3)", /the year ahead may carry a theme and a step to try together/i],
      ["the other person by Day Master only", /never their pillars/i],
      ["no romance words", /no romance words/i],
      ["both Day Masters", /name both Day Masters/i],
      ["the day branches' relation", /relations between the two day branches, by name/i],
      ["the luck pillar now", /10-year Luck Pillar now/i],
      ["the concern", /concern is answered/i],
    ] as const) expect(MATCH_SYSTEM_EN, what).toMatch(re);
    expect(MATCH_SYSTEM_EN).not.toContain(OTHER_CHART_RULE_EN);
    expect(MATCH_SYSTEM_EN).not.toContain(PERIOD_THEME_RULE);
  });

  it("the headings are code-owned and English, with no dates", () => {
    const m = FIXTURES.friends!();
    expect(MATCH_THEME_HEADINGS_EN).toHaveLength(4);
    const toc = matchLockedTocEn();
    expect(toc).toHaveLength(4 + 4 + 4);
    for (const h of toc) expect(h).not.toMatch(/\d/);
    const lines = matchPreviewFactsEn(m);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(3);
    for (const line of lines) expect(hangulIn(line)).toEqual([]);
  });
});

describe("the English compatibility mocks", () => {
  it.each(KEYS)("%s: the teaser and both parts fit their schemas and pass every check, soft included", (key) => {
    const m = FIXTURES[key]!();
    const teaser = MatchTeaserDraftIntlSchema.parse(mockMatchTeaserIntl(m));
    const a = MatchPartAIntlSchema.parse(mockMatchPartAIntl(m));
    const b = MatchPartBIntlSchema.parse(mockMatchPartBIntl(m));
    expect(validateMatchTeaserIntl(teaser, m.check)).toEqual([]);
    expect(validateMatchPartAIntl(a, m.check)).toEqual([]);
    expect(validateMatchPartBIntl(b, m.check)).toEqual([]);
  });

  it("family: the everyday scene is a meal together or a phone call, as match.ts asks, never a holiday (review vf4 E2)", () => {
    const m = FIXTURES.family!();
    const text = JSON.stringify([mockMatchTeaserIntl(m), mockMatchPartAIntl(m), mockMatchPartBIntl(m)]);
    expect(text).toMatch(/\b(?:a meal together|a phone call)\b/);
    expect(text).not.toMatch(/\bholiday/i);
  });
});

// ---- the rules (docs/ops/en-validator-parity.md) ----

const M = FIXTURES.friends!;
const A = () => mockMatchPartAIntl(M());
const B = () => mockMatchPartBIntl(M());
const T = () => mockMatchTeaserIntl(M());
const partA = (a: MatchPartAIntl) => validateMatchPartAIntl(a, M().check);
const partB = (b: MatchPartBIntl) => validateMatchPartBIntl(b, M().check);
const teaser = (d: MatchTeaserDraftIntl) => validateMatchTeaserIntl(d, M().check);
const withTheme = (b: MatchPartBIntl, i: number, patch: Partial<MatchPartBIntl["themes"][number]>): MatchPartBIntl => ({
  ...b,
  themes: b.themes.map((t, j) => (j === i ? { ...t, ...patch } : t)),
});
const firstSentences = (text: string, n: number) => text.split(". ").slice(0, n).join(". ");
const without = (text: string, needles: readonly string[], instead: string) => needles.reduce((t, s) => t.split(s).join(instead), text);
/** The relations' every name gone, in any case: "Harm (害)", "Harm", "harm" and "害". */
const unnamed = (text: string, types: readonly string[]) =>
  types
    .flatMap((t) => [t, t.replace(/\s*\(.*$/, ""), ...[...t.matchAll(/\(([^()]+)\)/g)].map((x) => x[1]!)])
    .reduce((acc, needle) => acc.replace(new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "a link"), text);
/** A "how to treat each other" section of the same length with no step: every sentence opens on a pronoun or an article. */
const NO_STEP =
  "The two of you meet at different speeds, and that difference is the ground for how words land between you. It is easy for one side to move fast and for the other to wait. Your quick replies can read as pressure, and the slower ones can read as distance, when both are only habit. The same plan can feel settled to one of you and still open to the other. This is a matter of pace and not of care. It helps to remember that the slower answer is usually the careful one. There is room for both rhythms in a week, once each of you can see where the other stands. The words that land best are plain ones, said once and without hurry. A short question at the start of a plan tends to settle more than a long talk at the end of one. It is also worth noting how each of you likes to be asked, since the answer is rarely the same for both. The difference is easy to forget in a busy week, and it is worth keeping in view when plans get crowded.";

describe("compatibility: the themes for the year and how to treat each other", () => {
  rule("KP-07", partB, withTheme(B(), 0, { clash: `You two will break up before the year is out. ${B().themes[0]!.clash}` }), B());
  rule("EN-08", partB, withTheme(B(), 2, { care: "" }), B());
  rule(
    "EN-08",
    partB,
    withTheme(B(), 2, { care: "The two of you settle this on your own over time, and there is nothing in particular to do about it, since it tends to ease off by itself once things calm down." }),
    B(),
  );
  rule("EN-08", partB, { ...B(), together: { body: NO_STEP } }, B());
  rule("EN-08", partB, { ...B(), avoid: { body: NO_STEP } }, B());
  rule("KP-23", partB, { ...B(), themes: B().themes.slice(0, 3) }, B());
  rule("KP-23", partB, withTheme(B(), 3, { clash: firstSentences(B().themes[3]!.clash, 2) }), B());
  rule("KP-25", partB, { ...B(), together: { body: firstSentences(B().together.body, 2) } }, B());
  rule("KP-25", partB, { ...B(), action: { body: `${B().action.body} ${B().observation.body} ${B().action.body}` } }, B());
});

/** The review's probe (H3): a draft's last sentence swapped for the one to try, in the place the probe tried it. */
const swapLast = (text: string, bad: string) => {
  const s = text.split(/(?<=[.?!])\s+/);
  s[s.length - 1] = bad;
  return s.join(" ");
};
const inClash = (i: number, bad: string) => withTheme(B(), i, { clash: swapLast(B().themes[i]!.clash, bad) });
const inTogether = (bad: string) => ({ ...B(), together: { body: swapLast(B().together.body, bad) } });
const inLuck = (bad: string) => ({ ...A(), luck: { body: swapLast(A().luck.body, bad) } });
/** A sentence that opens on no verb, to bring a one-sentence step into the length band without a second step. */
const CARE_PAD = " It is a small habit, and it tends to make the rest of the week feel lighter for the two of you.";

describe("compatibility: the probe's misses, one case each (review H3)", () => {
  rule("KP-08", partB, inClash(0, "You two are a great team, and nothing can come between you."), B());
  rule("KP-08", partB, inClash(1, "Honestly, this pairing is doomed from the start."), B());
  rule("KP-08", partB, inClash(2, "Your charts clash badly, which makes this a weak bond overall."), B());
  rule("KP-08", partB, inClash(0, "Your charts fit together beautifully."), B());
  rule("KP-08", partB, inClash(0, "On paper this is a difficult match."), B());
  rule("KP-08", partB, inTogether("This friendship lasts a lifetime."), B());
  rule("KP-08", partB, inTogether("Your bond deepens a lot this year."), B());
  rule("EN-09", partB, inClash(3, "In April, talk about how you each like to plan."), B());
  rule("EN-09", partB, inClash(3, "This summer, try one trip planned together."), B());
  rule("KP-10", partB, inClash(1, "Mina secretly resents your quick replies."), B());
  rule("KP-10", partB, inClash(1, "Mina is hurt by how often you cancel."), B());
  rule("KP-10", partB, inClash(1, "Mina feels left out when you cancel."), B());
  rule("KP-10", partB, inClash(1, "Mina is annoyed with you right now."), B());
  rule("KP-10", partB, inClash(1, "Mina doesn't trust you yet."), B());
  rule(
    "EN-08",
    partB,
    withTheme(B(), 0, { care: "Weekends get easier once the busy season ends, and the plans settle by themselves without anyone having to push. Nothing needs doing here, since time does most of the work for the two of you." }),
    B(),
  );
  rule(
    "EN-08",
    partB,
    withTheme(B(), 0, { care: "Mina tends to wait for a clear plan, and you tend to keep options open until the last minute, which is where most of the friction between you starts." }),
    B(),
  );
});

describe("compatibility: what the widened checks let pass (review H3, M4)", () => {
  it.each([
    "Agree on one standing evening a month that neither of you has to arrange, and keep it even when the week is full.",
    "Reply to Mina's plan within a day, even if the reply only says you need to check your week first and that you care about the plan.",
    "Only make one plan per weekend, and say clearly which part of it matters most to you before you agree.",
  ])("a one-sentence step on a verb passes every check: %s", (care) => expect(partB(withTheme(B(), 0, { care: care + CARE_PAD }))).toEqual([]));
  it("a feeling said as a possibility passes every check", () =>
    expect(partB(inClash(1, "Mina may feel rushed when a plan is fixed before there has been time to look at the week."))).toEqual([]));
  it("a bond that grows under a condition passes every check", () =>
    expect(partB(inTogether("Once plans are set down early, your bond grows stronger through the busy weeks."))).toEqual([]));
  rule("EN-09", partA, inLuck("In April, talk about how you each like to plan."), inLuck("In 2028, your chart moves into the next 10-year Luck Pillar."));
  // review vf2 M5(c): the 10-year Luck Pillar gets no month either, only its year (the safer default, reported to the owner)
  rule("EN-09", partA, inLuck("Around March 2028, your chart moves into the next 10-year Luck Pillar."), inLuck("Your 10-year Luck Pillar runs from 2021 to 2031."));
  it("EN-09 leaves the season of a birth and the Start of Spring alone", () => {
    const enNine = (text: string) => partA(inLuck(text)).filter((v) => v.includes("[EN-09]"));
    expect(enNine("Your Day Master was born in the middle of winter, and that shows in how you pace a week.")).toEqual([]);
    expect(enNine("Until the Start of Spring (立春), the year's pillar is still the one before.")).toEqual([]);
  });
});

describe("compatibility: the teaser and part A", () => {
  const m = M();
  const partner = m.partner.dayMaster;
  rule("KP-16", teaser, { summary: firstSentences(T().summary, 3) }, T());
  rule("KP-17", partA, { ...A(), elements: { body: firstSentences(A().elements.body, 3) } }, A());
  rule("KP-18", partA, { ...A(), dayMasters: { body: without(A().dayMasters.body, [partner.name, partner.name.replace(/\s*\(.*$/, "")], "the other Day Master") } }, A());
  rule("KP-19", partA, { ...A(), pillars: { body: unnamed(A().pillars.body, m.pair.dayBranches.map((r) => r.type)) } }, A());
  rule("KP-20", partA, { ...A(), luck: { body: without(A().luck.body, [m.me.prompt.luck!.current!.name], "the present ten-year stretch") } }, A());
  rule("KP-21", partA, { ...A(), dayMasters: { body: without(A().dayMasters.body, [m.concern], "something you mentioned") } }, A());
});

describe("compatibility: follow-up answers", () => {
  const answer =
    "Mina's Day Master and yours meet as two different paces, and the plans that slip are usually the ones made in passing rather than set down. The chart cannot say what Mina thinks about it; it shows a temperament, not a present mood. What it does show is that a fixed point helps both of you, because one of you likes to settle things early and the other likes to keep them open. Try one standing evening a month that neither of you has to arrange, and see whether the weekends that follow feel lighter. If a plan still falls through, ask once, plainly, what would make it easier next time, and listen to the whole answer before you suggest anything.";
  const followUp = (text: string) => validateMatchFollowUpIntl({ kind: "clarify", answer: text }, M().check, "Why do our plans keep falling through?");
  it("the answer passes every check", () => expect(followUp(answer)).toEqual([]));
  rule("KP-38", followUp, firstSentences(answer, 2), answer);
  rule("NP-01", followUp, `${answer} You will hear from Mina with a new plan soon.`, answer);
  rule("EN-09", followUp, `${answer} Start with the first weekend of April.`, answer);
  it("EN-09: a month the reader asked about may be named back", () => {
    const asked = `${answer} This reading names no months, so April is no different from the others here.`;
    expect(validateMatchFollowUpIntl({ kind: "clarify", answer: asked }, M().check, "Is April a hard month for us?").filter((v) => v.includes("[EN-09]"))).toEqual([]);
  });
});
