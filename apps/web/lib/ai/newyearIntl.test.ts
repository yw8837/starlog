import { computeChart } from "@starlog/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { HANGUL } from "./locale/script";
import { mockNewYearPartAIntl, mockNewYearPartBIntl, mockNewYearPartCIntl, mockNewYearTeaserIntl } from "./mockPremiumIntl";
import { SERVICE_RULE } from "./prompts/intl/core";
import {
  NEWYEAR_SYSTEM_EN, buildNewYearFactsIntl, monthHeadingEn, newyearLockedTocEn, newyearPartPromptEn, newyearSharedEn, newyearTeaserPromptEn,
  type NewYearFactsEn,
} from "./prompts/intl/newyear";
import type { SajuProfileIntl } from "./prompts/intl/saju";
import { NewYearPartAIntlSchema, NewYearPartBIntlSchema, NewYearPartCIntlSchema, NewYearTeaserDraftIntlSchema, type NewYearPartBIntl } from "./schemasIntl";
import { MODEL_NAMES } from "./style";
import { rule } from "./testing/intlFixtures";
import { isStepEn, validateNewYearPartAIntl, validateNewYearPartBIntl, validateNewYearPartCIntl, validateNewYearTeaserIntl } from "./validatePremiumIntl";

/**
 * Plan 2026-12-07 task 6.5: the English 2027 reading, designed anew (owner decision 2): each month one theme to watch and one thing
 * to try, from the computed month pillars; no events, no good or bad months, no dates. Three parts as lib/premium/run.ts PART_COUNTS
 * ("newyear-2027": 3). The mock provider only: no network.
 */

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1"));
afterEach(() => vi.unstubAllEnvs());

const form = (patch: Partial<SajuForm>): SajuForm => ({ ...DEFAULT_SAJU_FORM, ...patch });
/** The rule cases below build their drafts while the file is collected, before beforeEach runs: births abroad opened here too. */
const factsFor = (f: SajuForm, profile?: SajuProfileIntl) => {
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  return buildNewYearFactsIntl(computeChart(toSajuInputIntl(f)), profile, { placeLabel: "a test place" });
};

/** Invented births: Singapore with a time, Seoul without one, and one whose 10-year Luck Pillar turns in 2027. */
const FIXTURES: Record<string, () => NewYearFactsEn> = {
  singapore: () => factsFor(form({ timeKnown: true, year: 1990, month: 6, day: 15, hour: 12, minute: 0, placeId: "sg-singapore" }), { loveStatus: "single", workStatus: "employee", concern: "I want to stop overworking" }),
  noTime: () => factsFor(form({ timeKnown: false, year: 1994, month: 11, day: 3, placeId: "seoul" }), { loveStatus: "married", workStatus: "self-employed" }),
  luckChange: () => factsFor(form({ timeKnown: true, year: 1996, month: 8, day: 9, hour: 8, minute: 30, placeId: "seoul" }), { workStatus: "student" }),
};

const TODAY_WORD = /\btoday\b/i;
const PRICE = /[$€£₩¥]\s?\d|\b\d+\.\d\d\b|\b(?:USD|EUR|GBP|KRW)\b/;
const hangulIn = (text: string) => Array.from(text).filter((ch) => HANGUL.test(ch));

describe("the English new-year facts and prompts", () => {
  it("the luck-change birth turns its 10-year Luck Pillar in 2027, the others do not", () => {
    expect(FIXTURES.luckChange!().year.luckChange).toMatch(/2027/);
    expect(FIXTURES.singapore!().year.luckChange).toBeNull();
  });

  it.each(Object.keys(FIXTURES))("%s: twelve months, January still the 2026 pillar, the 2027 pillar Yin Fire Goat (丁未)", (key) => {
    const n = FIXTURES[key]!();
    expect(n.year.months.map((m) => m.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(n.year.january.gz).toBe("丙午");
    expect(n.saju.prompt.annual.gz).toBe("丁未");
    expect(n.check.months).toHaveLength(12);
    for (const m of n.year.months) expect(n.check.facts.allowed.glyphs).toEqual(expect.arrayContaining([...m.gz]));
  });

  it.each(Object.keys(FIXTURES))("%s: every prompt carries the year's facts and never says today", (key) => {
    const n = FIXTURES[key]!();
    const a = mockNewYearPartAIntl(n);
    const b = mockNewYearPartBIntl(n);
    const users = [newyearTeaserPromptEn(), newyearPartPromptEn(0, {}), newyearPartPromptEn(1, { a }), newyearPartPromptEn(2, { a, b })];
    const shared = newyearSharedEn(n);
    for (const text of [NEWYEAR_SYSTEM_EN.replace(SERVICE_RULE, ""), shared, ...users]) {
      expect(text.match(TODAY_WORD)?.[0]).toBeUndefined();
      expect(text.match(MODEL_NAMES)?.[0]).toBeUndefined();
      expect(text.match(/\bbeta\b/i)?.[0]).toBeUndefined();
      expect(text.match(PRICE)?.[0]).toBeUndefined();
      expect(hangulIn(text)).toEqual([]);
    }
    expect(shared).toContain("Yin Fire Goat (丁未)");
    expect(shared).toContain(n.year.january.name);
    for (const m of n.year.months) expect(shared).toContain(m.name);
    if (n.saju.prompt.luck?.current) expect(shared).toContain(n.saju.prompt.luck.current.name);
    if (n.year.luckChange) expect(shared).toContain(n.year.luckChange);
    if (n.saju.profile.concern) expect(shared).toContain(n.saju.profile.concern);
    expect(users[2]).toContain("<earlier>");
    expect(users[2]).toContain(a.overview.body.split(". ")[0]!);
    expect(users[3]).toContain(b.firstHalf[0]!.theme.split(". ")[0]!);
  });

  it("states the reflective design and the rules the validator enforces, in plain words", () => {
    for (const [what, re] of [
      ["a theme and a step each month", /one theme to watch and one thing to try/i],
      ["no events", /never an event/i],
      ["no grades", /no good, bad, lucky or dangerous months/i],
      ["no dates", /no calendar dates/i],
      ["the month's pillar", /name (?:the month's|its) pillar or (?:one of )?its Ten Gods?/i],
      ["January", /Start of Spring/],
      ["a step on a verb", /open(?:s|ing)? on a verb/i],
      ["health as habits", /never organs, illnesses or symptoms/i],
      ["no lucky items", /no lucky numbers/i],
      ["the closing as the year's thread (review M9)", /the year's thread across the months/],
      ["no month singled out (review M9)", /single out no month and grade none/],
    ] as const) expect(NEWYEAR_SYSTEM_EN, what).toMatch(re);
    expect(NEWYEAR_SYSTEM_EN).not.toMatch(/months worth remembering/);
    // review vf2 M5a: the shared saju ban is the Korean one (a diagnosis, an illness, a weak organ), so it leaves the health area its habits
    expect(NEWYEAR_SYSTEM_EN).toMatch(/health diagnoses, illnesses or weak organs/i);
    expect(NEWYEAR_SYSTEM_EN).not.toMatch(/^- Health, /m);
  });

  it("the headings are code-owned and English: no dates, the month's pillar, January before the Start of Spring", () => {
    const n = FIXTURES.singapore!();
    const headings = n.year.months.map((m) => monthHeadingEn(m, n.year.january));
    expect(headings[0]).toMatch(/^January: .*\(辛丑\).*Start of Spring/);
    expect(headings[1]).toMatch(/^February: .*\(壬寅\)/);
    for (const h of headings) expect(h).not.toMatch(/\d/);
    expect(newyearLockedTocEn(n)).toHaveLength(6 + 12 + 2);
  });
});

describe("the English new-year mocks", () => {
  it.each(Object.keys(FIXTURES))("%s: the teaser and every part fit their schemas and pass every check, soft included", (key) => {
    const n = FIXTURES[key]!();
    const teaser = NewYearTeaserDraftIntlSchema.parse(mockNewYearTeaserIntl(n));
    const a = NewYearPartAIntlSchema.parse(mockNewYearPartAIntl(n));
    const b = NewYearPartBIntlSchema.parse(mockNewYearPartBIntl(n));
    const c = NewYearPartCIntlSchema.parse(mockNewYearPartCIntl(n));
    expect(validateNewYearTeaserIntl(teaser, n.check)).toEqual([]);
    expect(validateNewYearPartAIntl(a, n.check)).toEqual([]);
    expect(validateNewYearPartBIntl(b, n.check)).toEqual([]);
    expect(validateNewYearPartCIntl(c, n.check)).toEqual([]);
  });
});

// ---- the rules (docs/ops/en-validator-parity.md) ----

const N = FIXTURES.singapore!;
const CHANGE = FIXTURES.luckChange!;
const withMonth = (b: NewYearPartBIntl, i: number, patch: Partial<NewYearPartBIntl["firstHalf"][number]>): NewYearPartBIntl => ({
  firstHalf: b.firstHalf.map((m, j) => (j === i ? { ...m, ...patch } : m)),
});
const partB = (b: NewYearPartBIntl) => validateNewYearPartBIntl(b, N().check);
const B = () => mockNewYearPartBIntl(N());
/** A month's theme with its pillar and Ten Gods taken out, the length kept. */
const unground = (theme: string, n: NewYearFactsEn, i: number) => {
  const m = n.year.months[i]!;
  return [m.name, m.stemTenGod, m.branchTenGod, n.year.january.name].reduce((t, s) => t.split(s).join("this stretch"), theme);
};

describe("new year: the months", () => {
  rule("NP-05", partB, withMonth(B(), 2, { theme: `In March you will meet someone new at work. ${B().firstHalf[2]!.theme}` }), B());
  rule("EN-08", partB, withMonth(B(), 3, { step: "" }), B());
  rule("EN-08", partB, withMonth(B(), 3, { step: "The cold weeks settle things down by themselves, and the pressure eases off without any effort on your side at all, so there is nothing to do but let it pass." }), B());
  rule("KP-31", partB, { firstHalf: B().firstHalf.slice(0, 5) }, B());
  rule("KP-31", partB, withMonth(B(), 4, { theme: unground(B().firstHalf[4]!.theme, N(), 4) }), B());
  rule("KP-32", partB, withMonth(B(), 0, { theme: unground(B().firstHalf[0]!.theme, N(), 0).replace(/丙午/g, "") }), B());
});

/** The review's probe (H3): a draft's last sentence swapped for the one to try, in the place the probe tried it. */
const swapLast = (text: string, bad: string) => {
  const s = text.split(/(?<=[.?!])\s+/);
  s[s.length - 1] = bad;
  return s.join(" ");
};
const inTheme = (i: number, bad: string) => withMonth(B(), i, { theme: swapLast(B().firstHalf[i]!.theme, bad) });
/** A sentence that opens on no verb, to bring a one-sentence step into the length band without a second step. */
const STEP_PAD = " It is a small move, and it leaves the rest of the month free to carry on at its own pace.";

describe("new year: the probe's misses, one case each (review H3)", () => {
  rule("EN-10", partB, inTheme(4, "Avoid signing anything important in May."), B());
  rule("KP-29", partB, inTheme(2, "Around the 15th, ask your manager for the raise."), B());
  rule("KP-29", partB, inTheme(2, "In the first week of March, sign the lease you have been weighing."), B());
  rule("EN-10", partB, inTheme(4, "May is the month to hold back on anything big."), B());
  rule("EN-10", partB, inTheme(5, "June is your strongest month for new projects."), B());
  rule("KP-29", partB, inTheme(3, "On the first weekend of April, sort out the paperwork you have put off."), B());
  rule("KP-29", partB, inTheme(2, "By mid-March, have the hard talk you have been putting off."), B());
});

describe("new year: what the widened checks let pass (review H3, M4)", () => {
  it.each([
    "Reply to one message at a time this month, and leave the rest for a set hour in the evening when you have the energy to answer them properly and kindly.",
    "Only say yes to one new request a week, and let the others wait until you have looked at your list and seen what is already there for the month.",
    "Early in the month, set aside one evening that belongs to you alone and keep it free of chores, messages and anything that feels like work to you.",
    "Apply the same pause to every new request this month: wait one breath before you say yes or no, and notice what the pause changes in your answer.",
  ])("a one-sentence step on a verb passes every check: %s", (step) => expect(partB(withMonth(B(), 2, { step: step + STEP_PAD }))).toEqual([]));
  it("a closing that names months without grading them passes every check", () => {
    const c = mockNewYearPartCIntl(N());
    const closing = { ...c, closing: { body: swapLast(c.closing.body, "March and October tend to ask the most of your patience, and that is worth keeping in mind.") } };
    expect(validateNewYearPartCIntl(closing, N().check)).toEqual([]);
  });
  it("a phase of a month and a Luck Pillar's start month are no date", () => {
    const dates = (text: string) => partB(inTheme(2, text)).filter((v) => v.includes("[KP-29]") || v.includes("[EN-10]"));
    expect(dates("Early March tends to feel slower than the weeks around it.")).toEqual([]);
    expect(dates("The 10th month of the lunar year has its own pillar.")).toEqual([]);
  });
});

describe("EN-08: what counts as a step (review M4)", () => {
  it.each([
    "Reply to one message.",
    "Apply the pause.",
    "Rely on one list this month.",
    "Only say yes once.",
    "Early in the week, rest.",
    "Pick one evening.",
    "If it gets loud, step outside.",
    "Focus on one task at a time.",
    "Take turns choosing the plan.",
    "Don't answer after nine.",
  ])("a step: %s", (s) => expect(isStepEn(s, ["Mina"])).toBe(true));
  it.each([
    "March brings a fresh start.",
    "Money flows in.",
    "Weekends get easier.",
    "Mina tends to wait.",
    "Nothing changes.",
    "Lately you rush.",
    "July asks for patience.",
    "Family comes first.",
    "Work feels heavier.",
    "Setting aside an evening helps.",
    "Patience is the thread here.",
  ])("not a step: %s", (s) => expect(isStepEn(s, ["Mina"])).toBe(false));
});

describe("EN-08: a noun with its verb in agreement is a description, not a step (review vf2 M3)", () => {
  it.each([
    "Write down three things you will not take on this month.",
    "Say yes to one invitation and no to one.",
    "Before replying, wait ten minutes.",
    "Once a week, cook something simple at home.",
    "Text a friend you have not seen in a while.",
    "Gently remind yourself that rest counts as work.",
    "Ask Jordan what a good deadline looks like for them.",
    "Express thanks for one thing each day.",
    "Focus on one project at a time.",
    "Put the hard talk on the calendar.",
    "Clear one shelf at home.",
    "Walk home the long way once a week.",
    "Take breaks.",
    "Keep evenings free.",
    "Set limits you can keep.",
    "Make plans that fit your week.",
    "Plan date nights together.",
    "Share meals with Jordan.",
    "Pick two evenings this week for nothing at all.",
    "Take three breaks a day.",
    "Clear deadlines with your manager first.",
  ])("a step: %s", (s) => expect(isStepEn(s, ["Jordan"])).toBe(true));
  it.each([
    "Stress builds up when you say yes to everything.",
    "Small talk eases the tension.",
    "Quiet weekends suit you.",
    "Shared meals help.",
    "Good sleep makes everything easier.",
    "Clear deadlines help you both.",
    "Kindness goes a long way with Jordan.",
    "Jordan prefers clear deadlines.",
    "Work feels heavier when you skip breaks.",
    "Late nights drain you.",
    "Honest talk clears the air.",
    "Short breaks keep you steady.",
    "Good sleep helps.",
    "Long walks clear your head.",
    "Regular meals steady the week.",
  ])("not a step: %s", (s) => expect(isStepEn(s, ["Jordan"])).toBe(false));
});

describe("EN-08: an imperative verb opens a step whatever follows it; an adjective, its noun and a verb open a description (review vf3 A4)", () => {
  it.each([
    "Text Mina a short thank-you after a good day.",
    "Plan one quiet Sunday a month with no errands.",
    "Walk together after dinner when talks feel heavy.",
    "Budget a little each month for shared treats.",
    "Make weekends count.",
    "Keep costs down this month.",
    "Try what works and drop the rest.",
    "Let friends help you carry the busy weeks.",
    "Free up one evening a week for the two of you.",
    "Clear plates together after dinner.",
  ])("a step: %s", (s) => expect(isStepEn(s, ["Mina"])).toBe(true));
  it.each([
    "Mina tends to wait before she answers.",
    "Stress builds up when plans slip.",
    "Shared meals help.",
    "Short notice unsettles Mina.",
    "Small gifts mean a lot to Mina.",
    "Big decisions rattle Sam.",
    "Sudden changes unsettle you both.",
    "Clear plans calm Mina down.",
    // the executor's re-measure: an adjective, a plural noun and a linking verb
    "Short weeks feel longer than they are.",
    "Free weekends feel rare this year.",
  ])("not a step: %s", (s) => expect(isStepEn(s, ["Mina", "Sam"])).toBe(false));
});

describe("new year: the teaser and the parts", () => {
  const teaser = () => mockNewYearTeaserIntl(N());
  const A = () => mockNewYearPartAIntl(N());
  const C = () => mockNewYearPartCIntl(N());
  const annual = N().saju.prompt.annual;
  rule("KP-33", (d: ReturnType<typeof teaser>) => validateNewYearTeaserIntl(d, N().check), { ...teaser(), summary: teaser().summary.split(annual.name).join("the year ahead's pillar") }, teaser());
  rule("KP-33", (d: ReturnType<typeof teaser>) => validateNewYearTeaserIntl(d, N().check), { ...teaser(), summary: teaser().summary.split(". ").slice(0, 3).join(". ") }, teaser());
  rule("KP-34", (a: ReturnType<typeof A>) => validateNewYearPartAIntl(a, N().check), { ...A(), overview: { body: A().overview.body.split(". ").slice(0, 3).join(". ") } }, A());
  rule("KP-35", (a: ReturnType<typeof A>) => validateNewYearPartAIntl(a, N().check), { ...A(), overview: { body: A().overview.body.split(annual.name).join("the new pillar") } }, A());
  rule(
    "KP-35",
    (a: ReturnType<typeof A>) => validateNewYearPartAIntl(a, N().check),
    { ...A(), overview: { body: [annual.stemTenGod, annual.branchTenGod].reduce((t, s) => t.split(s).join("a steady force"), A().overview.body) } },
    A(),
  );
  rule("KP-36", (a: ReturnType<typeof A>) => validateNewYearPartAIntl(a, N().check), { ...A(), luck: { body: A().luck.body.split(N().saju.prompt.luck!.current!.name).join("the present ten-year stretch") } }, A());
  rule(
    "KP-36",
    (a: ReturnType<typeof A>) => validateNewYearPartAIntl(a, CHANGE().check),
    { ...mockNewYearPartAIntl(CHANGE()), luck: { body: mockNewYearPartAIntl(CHANGE()).luck.body.replace(/\b(?:moves|moved|turns|turned|changes|changed|enters|entered)\b/g, "sits") } },
    mockNewYearPartAIntl(CHANGE()),
  );
  rule("KP-37", (c: ReturnType<typeof C>) => validateNewYearPartCIntl(c, N().check), { ...C(), closing: { body: C().closing.body.split(". ").slice(0, 2).join(". ") } }, C());
});
