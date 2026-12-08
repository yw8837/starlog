import { TEMPLATES, computeChart } from "@starlog/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { buildTarotContextEn } from "./cardsIntl";
import { FEEDBACK_LEAD_EN, generateSajuFollowUpIntl, generateTarotFollowUpIntl } from "./generateIntl";
import { DEEP_PART_COUNT, MATCH_PART_COUNT, NEWYEAR_PART_COUNT } from "./generatePremium";
import {
  PREMIUM_PART_COUNTS_EN, assembleDeepIntl, assembleMatchIntl, assembleNewYearIntl, generateDeepPartIntl, generateDeepTeaserIntl, generateMatchPartIntl,
  generateMatchTeaserIntl, generateNewYearPartIntl, generateNewYearTeaserIntl, generatePremiumFollowUpIntl, type PremiumIntl,
} from "./generatePremiumIntl";
import { JUDGE_MOCK_MARKER, JUDGE_SYSTEM_EN, judgeableHitIntl } from "./judgeIntl";
import { HANGUL } from "./locale/script";
import { mockProvider } from "./mock";
import { mockSajuFollowUpIntl, mockTarotFollowUpIntl } from "./mockIntl";
import { mockDeepPartAIntl, mockDeepPartBIntl, mockDeepTeaserIntl, mockMatchFollowUpIntl } from "./mockPremiumIntl";
import { SERVICE_RULE } from "./prompts/intl/core";
import { DEEP_TAROT_SYSTEM_EN, deepHeadingsEn, deepLockedTocEn, deepPartPromptEn, deepSharedEn, deepTeaserPromptEn } from "./prompts/intl/deepTarot";
import { premiumFollowUpPromptEn } from "./prompts/intl/followup";
import { MATCH_HEADINGS_EN, MATCH_THEME_HEADINGS_EN, buildMatchFactsIntl, type MatchFactsEn } from "./prompts/intl/match";
import { NEWYEAR_HEADINGS_EN, buildNewYearFactsIntl, monthHeadingEn, type NewYearFactsEn } from "./prompts/intl/newyear";
import type { TarotContextIntl } from "./prompts/intl/tarot";
import { GenerationError, type GenerationHooks, type GenerationTask, type ReadingProvider } from "./provider";
import { DeepTarotReadingIntlSchema, MatchReadingIntlSchema, NewYearReadingIntlSchema, type FollowUpAnswerIntl } from "./schemasIntl";
import { MODEL_NAMES, isSoftViolation } from "./style";
import { tarotContext } from "./testing/intlFixtures";
import { cardLabelIntl, validateTarotFollowUpIntl } from "./validateIntl";
import { validateDeepPartAIntl, validateDeepPartBIntl, validateDeepTeaserIntl, validateMatchFollowUpIntl } from "./validatePremiumIntl";
import { validateSajuFollowUpIntl } from "./validateSajuIntl";

/**
 * Plan 2026-12-07 task 6.7: the English premium generator (generatePremiumIntl.ts) for the three premium products, the ten-card
 * deep tarot prompts and mocks, and the follow-up after a premium reading. Every part of every product validates with the mock;
 * a follow-up answer with a prediction fails, and its regeneration feedback is English. The mock provider only: no network.
 */

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1"));
afterEach(() => vi.unstubAllEnvs());

/** 2026-12-08, noon in Seoul: the reading's moment, fixed so the year ahead is the same on every run. */
const NOW = Date.UTC(2026, 11, 8, 3);
const birth = (patch: Partial<SajuForm>) => {
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  return computeChart(toSajuInputIntl({ ...DEFAULT_SAJU_FORM, ...patch }));
};

// ---- deep tarot contexts: the Starlog deck's English cards as an English request draws them (cardsIntl.ts buildTarotContextEn) ----

type Drawn = [cardId: string, orientation?: "upright" | "reversed"];
/** The ten places of packages/core en.json, each reversed card in the mode the server picks for its place. */
const spread = (cards: Drawn[]) =>
  buildTarotContextEn(
    "deep-tarot",
    TEMPLATES["deep-tarot"].positions.map((position, slot) => ({ cardId: cards[slot]![0], orientation: cards[slot]![1] ?? "upright", position, slot })),
    null,
  ).cards;
const deep = (cards: Drawn[], extra: Partial<TarotContextIntl> = {}): TarotContextIntl => ({
  ...tarotContext([...spread(cards)]),
  templateId: "deep-tarot",
  topic: "Work: finding a calmer rhythm",
  when: "month",
  ...extra,
});

const DEEP: Record<string, () => TarotContextIntl> = {
  work: () =>
    deep([
      ["major-17-star"], ["swords-02"], ["pentacles-04"], ["cups-03", "reversed"], ["wands-01"],
      ["major-14-temperance"], ["major-00-fool"], ["pentacles-08"], ["major-02-high-priestess"], ["cups-10"],
    ]),
  letGo: () =>
    deep(
      [
        ["major-02-high-priestess", "reversed"], ["cups-02"], ["major-17-star"], ["swords-08", "reversed"], ["cups-10"],
        ["wands-01"], ["major-18-moon"], ["pentacles-04", "reversed"], ["swords-02"], ["major-10-wheel-of-fortune"],
      ],
      {
        topic: "Love: making peace with how it ended",
        when: "year",
        question: "How do I make peace with how it ended?",
        conditions: [
          { label: "Where you stand", value: "We broke up" },
          { label: "What you want", value: "Make peace with it" },
        ],
        note: "We stopped talking in spring",
        relational: true,
        letGo: true,
        bannedWords: [],
      },
    ),
  quiet: () =>
    deep(
      [
        ["major-00-fool", "reversed"], ["major-10-wheel-of-fortune"], ["cups-10"], ["wands-01"], ["swords-02", "reversed"],
        ["pentacles-04"], ["major-17-star"], ["swords-14"], ["swords-08"], ["major-02-high-priestess"],
      ],
      {
        topic: "Me: what this season is asking of me",
        when: null,
        question: "What is this season asking of me?",
        conditions: [{ label: "What weighs on you", value: "Not sure" }],
        note: "",
        bannedWords: ["ex", "crush", "breakup", "dating"],
      },
    ),
};

// ---- saju facts: invented births, one in Singapore ----

const NEWYEAR: Record<string, () => NewYearFactsEn> = {
  singapore: () =>
    buildNewYearFactsIntl(birth({ timeKnown: true, year: 1990, month: 6, day: 15, hour: 12, minute: 0, placeId: "sg-singapore" }), { loveStatus: "single", workStatus: "employee" }, { placeLabel: "a test place" }),
  noTime: () => buildNewYearFactsIntl(birth({ timeKnown: false, year: 1994, month: 11, day: 3, placeId: "seoul" }), { loveStatus: "married", workStatus: "self-employed" }),
};

const MATCH: Record<string, () => MatchFactsEn> = {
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
};

const TODAY_WORD = /\btoday\b/i;
const hangulIn = (text: string) => Array.from(text).filter((ch) => HANGUL.test(ch));
/** Each attempt the generator makes, counted through hooks.onAttempt. */
const attempts = () => {
  const seen: number[] = [];
  return { seen, hooks: { onAttempt: (n: number) => seen.push(n) } };
};

describe("the English premium part counts", () => {
  it("are the Korean ones (lib/premium/run.ts PART_COUNTS, which English modules may not import)", () => {
    expect(PREMIUM_PART_COUNTS_EN).toEqual({ "tarot-deep": DEEP_PART_COUNT, match: MATCH_PART_COUNT, "newyear-2027": NEWYEAR_PART_COUNT });
  });
});

describe("the English deep tarot prompts", () => {
  it.each(Object.keys(DEEP))("%s: the system prompt and every user turn: no Hangul, no model name, never today", (key) => {
    const ctx = DEEP[key]!();
    const a = mockDeepPartAIntl(ctx);
    const texts = [DEEP_TAROT_SYSTEM_EN.replace(SERVICE_RULE, ""), deepSharedEn(ctx), deepTeaserPromptEn(ctx), deepPartPromptEn(ctx, 0, {}), deepPartPromptEn(ctx, 1, { a })];
    for (const text of texts) {
      expect(text.match(TODAY_WORD)?.[0]).toBeUndefined();
      expect(text.match(MODEL_NAMES)?.[0]).toBeUndefined();
      expect(hangulIn(text)).toEqual([]);
      expect(text).not.toMatch(/\bCeltic\b/i);
    }
  });

  it("the system prompt says in plain words what the deep checks enforce", () => {
    for (const phrase of [
      "Never give this spread a traditional name",
      "at most four sentences",
      "at most three",
      "copy each card's position and cardId",
      "name at least three of the four",
      "never a fixed ending",
      "no dates, days of the week or times of day",
      "the condition under which a direction fits, the condition first",
      "say the condition under which going ahead fits; never a time to wait for",
    ]) {
      expect(DEEP_TAROT_SYSTEM_EN).toContain(phrase);
    }
    // review L5: no plain go-ahead and no time to wait for in the verdict
    expect(DEEP_TAROT_SYSTEM_EN).not.toMatch(/go ahead, on one condition|wait until/);
  });

  it("the shared block carries all ten places and cards with the spread's facts; the teaser sees the first card only", () => {
    const ctx = DEEP.work!();
    const shared = deepSharedEn(ctx);
    for (const card of ctx.cards) {
      expect(shared).toContain(`"${card.position}"`);
      expect(shared).toContain(card.cardId);
    }
    expect(shared).toContain("<spread_facts>");
    expect(shared).toContain("The crossing:");
    const teaser = deepTeaserPromptEn(ctx);
    expect(teaser).toContain(ctx.cards[0]!.cardId);
    expect(teaser).not.toContain(ctx.cards[1]!.cardId);
    for (const card of ctx.cards) expect(teaser).toContain(`"${card.position}"`);
  });

  it("part B reads part A's first sentences, by place and card", () => {
    const ctx = DEEP.work!();
    const a = mockDeepPartAIntl(ctx);
    const b = deepPartPromptEn(ctx, 1, { a });
    expect(b).toContain("<task>deep-b</task>");
    expect(b).toContain("<earlier>");
    ctx.cards.forEach((card, i) => expect(b).toContain(`${i + 1}. ${card.position}, ${card.name}: ${a.positions[i]!.body.split(/(?<=[.?!])\s+/)[0]}`));
  });
});

describe("every part of every product validates with the mock", () => {
  it.each(Object.keys(DEEP))("deep tarot, %s: the teaser and both parts pass every check, soft ones included", (key) => {
    const ctx = DEEP[key]!();
    expect(validateDeepTeaserIntl(mockDeepTeaserIntl(ctx), ctx)).toEqual([]);
    expect(validateDeepPartAIntl(mockDeepPartAIntl(ctx), ctx)).toEqual([]);
    expect(validateDeepPartBIntl(mockDeepPartBIntl(ctx), ctx)).toEqual([]);
  });

  it.each(Object.keys(DEEP))("deep tarot, %s: generated on the mock provider in one attempt each and assembled with code-owned headings", async (key) => {
    const ctx = DEEP[key]!();
    const { seen, hooks } = attempts();
    const teaser = await generateDeepTeaserIntl(mockProvider, ctx, hooks);
    expect(teaser.data.now.heading).toBe(cardLabelIntl(ctx.cards[0]!));
    expect(teaser.data.lockedToc).toEqual(deepLockedTocEn(ctx));
    expect(teaser.data.cards.map((c) => [c.position, c.cardId, c.orientation])).toEqual(ctx.cards.map((c) => [c.position, c.cardId, c.orientation]));
    for (const c of teaser.data.cards) {
      expect(c.keyword.trim()).not.toBe("");
      expect(hangulIn(c.keyword)).toEqual([]);
    }
    const parts: unknown[] = [];
    for (let i = 0; i < PREMIUM_PART_COUNTS_EN["tarot-deep"]; i++) parts.push((await generateDeepPartIntl(mockProvider, ctx, i, parts, hooks)).data);
    expect(seen).toEqual([1, 1, 1]);
    const reading = DeepTarotReadingIntlSchema.parse(assembleDeepIntl(ctx, parts));
    const h = deepHeadingsEn(ctx);
    expect(reading.positions.map((p) => p.heading)).toEqual(ctx.cards.map(cardLabelIntl));
    expect([reading.crossing.heading, reading.axes.heading, reading.axes.vertical.heading, reading.axes.horizontal.heading, reading.staff.heading]).toEqual([
      h.crossing, h.axes, h.vertical, h.horizontal, h.staff,
    ]);
    expect([reading.timing.heading, reading.action.heading, reading.observation.heading]).toEqual([h.timing, h.action, h.observation]);
    expect(hangulIn(JSON.stringify(reading))).toEqual([]);
  });

  it.each(Object.keys(NEWYEAR))("new year, %s: the preview and three parts in one attempt each, the months headed by code", async (key) => {
    const n = NEWYEAR[key]!();
    const { seen, hooks } = attempts();
    const preview = await generateNewYearTeaserIntl(mockProvider, n, hooks);
    expect(preview.data.summary.heading).toBe(NEWYEAR_HEADINGS_EN.preview);
    const parts: unknown[] = [];
    for (let i = 0; i < PREMIUM_PART_COUNTS_EN["newyear-2027"]; i++) parts.push((await generateNewYearPartIntl(mockProvider, n, i, parts, hooks)).data);
    expect(seen).toEqual([1, 1, 1, 1]);
    const reading = NewYearReadingIntlSchema.parse(assembleNewYearIntl(n, parts));
    expect(reading.months.map((m) => m.heading)).toEqual(n.year.months.map((m) => monthHeadingEn(m, n.year.january)));
    expect(reading.months.every((m) => m.theme.trim() && m.step.trim())).toBe(true);
    expect([reading.overview.heading, reading.luck.heading, reading.closing.heading, reading.observation.heading]).toEqual([
      NEWYEAR_HEADINGS_EN.overview, NEWYEAR_HEADINGS_EN.luck, NEWYEAR_HEADINGS_EN.closing, NEWYEAR_HEADINGS_EN.observation,
    ]);
  });

  it.each(Object.keys(MATCH))("compatibility, %s: the preview and two parts in one attempt each, the themes headed by code", async (key) => {
    const m = MATCH[key]!();
    const { seen, hooks } = attempts();
    const preview = await generateMatchTeaserIntl(mockProvider, m, hooks);
    expect(preview.data.summary.heading).toBe(MATCH_HEADINGS_EN.preview);
    const parts: unknown[] = [];
    for (let i = 0; i < PREMIUM_PART_COUNTS_EN.match; i++) parts.push((await generateMatchPartIntl(mockProvider, m, i, parts, hooks)).data);
    expect(seen).toEqual([1, 1, 1]);
    const reading = MatchReadingIntlSchema.parse(assembleMatchIntl(m, parts));
    expect(reading.themes.map((t) => t.heading)).toEqual([...MATCH_THEME_HEADINGS_EN]);
    expect([reading.dayMasters.heading, reading.together.heading, reading.avoid.heading]).toEqual([MATCH_HEADINGS_EN.dayMasters, MATCH_HEADINGS_EN.together, MATCH_HEADINGS_EN.avoid]);
  });
});

// ---- the meaning judge (judgeIntl.ts): the paid parts and the paid follow-up, never a free preview ----

describe("the meaning judge on the premium products", () => {
  it("(e) the free previews never ask it; each paid part asks it once and still takes one attempt", async () => {
    const { provider, judged } = judgeCounting();
    const { seen, hooks } = attempts();
    const ctx = DEEP.work!();
    await generateDeepTeaserIntl(provider, ctx, hooks);
    const deepParts: unknown[] = [];
    for (let i = 0; i < PREMIUM_PART_COUNTS_EN["tarot-deep"]; i++) deepParts.push((await generateDeepPartIntl(provider, ctx, i, deepParts, hooks)).data);
    const m = MATCH.friends!();
    await generateMatchTeaserIntl(provider, m, hooks);
    const matchParts: unknown[] = [];
    for (let i = 0; i < PREMIUM_PART_COUNTS_EN.match; i++) matchParts.push((await generateMatchPartIntl(provider, m, i, matchParts, hooks)).data);
    const n = NEWYEAR.singapore!();
    await generateNewYearTeaserIntl(provider, n, hooks);
    const yearParts: unknown[] = [];
    for (let i = 0; i < PREMIUM_PART_COUNTS_EN["newyear-2027"]; i++) yearParts.push((await generateNewYearPartIntl(provider, n, i, yearParts, hooks)).data);
    expect(judged).toEqual(["deep-tarot-part", "deep-tarot-part", "match-part", "match-part", "newyear-part", "newyear-part", "newyear-part"]);
    expect(seen).toEqual(Array(10).fill(1));
  });

  it("(e) the free tarot and saju follow-ups never ask it, even on the way to QUALITY", async () => {
    const ctx = DEEP.work!();
    const n = NEWYEAR.singapore!();
    const runs = [
      (provider: ReadingProvider) => generateTarotFollowUpIntl(provider, ctx, { verdict: "A line." }, [], QUESTION),
      (provider: ReadingProvider) => generateSajuFollowUpIntl(provider, n.saju, { verdict: "A line." }, [], QUESTION),
    ];
    const answers = [mockTarotFollowUpIntl(ctx, QUESTION), mockSajuFollowUpIntl(n.saju, QUESTION)];
    for (const [i, run] of runs.entries()) {
      const { provider, judged, users } = answerWithMockJudge({ kind: "clarify", answer: `${answers[i]!.answer} ${PREDICTION}` });
      await expect(run(provider)).rejects.toMatchObject({ code: "QUALITY" });
      expect([users.length, judged.length]).toEqual([2, 0]);
    }
  });

  it("each paid follow-up asks it once on a clean answer", async () => {
    for (const key of Object.keys(PRODUCTS)) {
      const { provider, judged } = judgeCounting();
      await generatePremiumFollowUpIntl(provider, PRODUCTS[key]!().product, { verdict: "A line." }, [], QUESTION);
      expect(judged, key).toEqual(["premium-followup"]);
    }
  });
});

// ---- the follow-up after a premium reading ----

const QUESTION = "How do I say no kindly at work?";
const PRODUCTS: Record<string, () => { product: PremiumIntl; validate: (a: FollowUpAnswerIntl, question: string) => string[]; mock: (question: string) => FollowUpAnswerIntl }> = {
  "tarot-deep": () => {
    const ctx = DEEP.work!();
    return { product: { kind: "tarot-deep", ctx }, validate: (a, q) => validateTarotFollowUpIntl(a, ctx, q), mock: (q) => mockTarotFollowUpIntl(ctx, q) };
  },
  "newyear-2027": () => {
    const n = NEWYEAR.singapore!();
    return { product: { kind: "newyear-2027", facts: n }, validate: (a, q) => validateSajuFollowUpIntl(a, n.check.facts, q), mock: (q) => mockSajuFollowUpIntl(n.saju, q) };
  },
  match: () => {
    const m = MATCH.friends!();
    return { product: { kind: "match", facts: m }, validate: (a, q) => validateMatchFollowUpIntl(a, m.check, q), mock: (q) => mockMatchFollowUpIntl(m, q) };
  },
};

/**
 * A provider that always returns `answer`, recording the user turn of each attempt. The paid follow-up also asks the meaning
 * judge (judgeIntl.ts) before QUALITY: that call is no attempt, so it is not recorded, and the answer does not fit the judge's
 * schema, so the judge fails and the generation ends as it did before the judge.
 */
const fixedProvider = (answer: FollowUpAnswerIntl, users: string[]): ReadingProvider => ({
  name: "mock",
  async generate<T>(task: GenerationTask<T>) {
    if (task.system !== JUDGE_SYSTEM_EN) users.push(task.user);
    return { data: task.schema.parse(answer), usage: [] };
  },
});

/** Returns `answer` for the follow-up and the judge's own mock for the judge, counting the judge's calls. */
const answerWithMockJudge = (answer: FollowUpAnswerIntl) => {
  const judged: string[] = [];
  const users: string[] = [];
  const provider: ReadingProvider = {
    name: "mock",
    async generate<T>(task: GenerationTask<T>, attempt: number) {
      if (task.system === JUDGE_SYSTEM_EN) {
        judged.push(task.user);
        return { data: task.schema.parse(task.mock(attempt)), usage: [] };
      }
      users.push(task.user);
      return { data: task.schema.parse(answer), usage: [] };
    },
  };
  return { provider, judged, users };
};

/** The mock provider, with the judge's calls counted apart from the generation's. */
const judgeCounting = () => {
  const judged: string[] = [];
  const provider: ReadingProvider = {
    name: "mock",
    async generate<T>(task: GenerationTask<T>, attempt: number, feedback?: string[], hooks?: GenerationHooks) {
      if (task.system === JUDGE_SYSTEM_EN) judged.push(task.name);
      return mockProvider.generate(task, attempt, feedback, hooks);
    },
  };
  return { provider, judged };
};

/** A regex hard finding on a sentence; the mock judge clears it, and confirms it with its marker. */
const REGEX_HIT = "You will hear back soon.";

const PREDICTION = "You will meet someone new in March, and it will change everything.";

describe("the follow-up after a premium reading", () => {
  it.each(Object.keys(PRODUCTS))("%s: the mock answer passes, generated in one attempt", async (key) => {
    const { product, validate, mock } = PRODUCTS[key]!();
    expect(validate(mock(QUESTION), QUESTION)).toEqual([]);
    const { seen, hooks } = attempts();
    const { data } = await generatePremiumFollowUpIntl(mockProvider, product, { verdict: "A line." }, [], QUESTION, hooks);
    expect(validate(data, QUESTION)).toEqual([]);
    expect(seen).toEqual([1]);
  });

  it.each(Object.keys(PRODUCTS))("%s: an answer with a prediction fails, and the regeneration's feedback is English", async (key) => {
    const { product, validate, mock } = PRODUCTS[key]!();
    const predicted = { kind: "clarify" as const, answer: `${mock(QUESTION).answer} ${PREDICTION}` };
    expect(validate(predicted, QUESTION).filter((v) => /^\[NP-0\d\]/.test(v))).not.toEqual([]);
    const users: string[] = [];
    const failed = generatePremiumFollowUpIntl(fixedProvider(predicted, users), product, { verdict: "A line." }, [], QUESTION);
    await expect(failed).rejects.toBeInstanceOf(GenerationError);
    await expect(failed).rejects.toMatchObject({ code: "QUALITY", detail: expect.arrayContaining([expect.stringMatching(/^\[NP-0\d\]/)]) });
    expect(users).toHaveLength(2);
    expect(users[1]).toContain(FEEDBACK_LEAD_EN);
    expect(hangulIn(users[1]!)).toEqual([]);
  });

  it.each(Object.keys(PRODUCTS))("%s: (a) a regex hard finding the judge clears ships the answer instead of QUALITY", async (key) => {
    const { product, validate, mock } = PRODUCTS[key]!();
    const answer = { kind: "clarify" as const, answer: `${mock(QUESTION).answer} ${REGEX_HIT}` };
    const hard = validate(answer, QUESTION).filter((v) => !isSoftViolation(v));
    expect(hard).not.toEqual([]);
    expect(hard.every(judgeableHitIntl), hard.join(" | ")).toBe(true);
    const { provider, judged, users } = answerWithMockJudge(answer);
    const { data } = await generatePremiumFollowUpIntl(provider, product, { verdict: "A line." }, [], QUESTION);
    expect(data).toEqual(answer);
    expect([users.length, judged.length]).toEqual([2, 1]);
    for (const hit of hard) expect(judged[0]).toContain(hit);
  });

  it.each(Object.keys(PRODUCTS))("%s: (b) the judge confirms it: QUALITY with the same findings", async (key) => {
    const { product, validate, mock } = PRODUCTS[key]!();
    const answer = { kind: "clarify" as const, answer: `${mock(QUESTION).answer} You will hear back soon ${JUDGE_MOCK_MARKER}.` };
    const hard = validate(answer, QUESTION).filter((v) => !isSoftViolation(v));
    expect(hard.every(judgeableHitIntl), hard.join(" | ")).toBe(true);
    const { provider, judged, users } = answerWithMockJudge(answer);
    const failed = generatePremiumFollowUpIntl(provider, product, { verdict: "A line." }, [], QUESTION);
    await expect(failed).rejects.toMatchObject({ code: "QUALITY", detail: hard });
    expect([users.length, judged.length]).toEqual([2, 1]);
  });

  it("the prompt carries a digest of the reading: every heading with its first sentence, the sections the question points at in full", async () => {
    const ctx = DEEP.work!();
    const parts: unknown[] = [];
    for (let i = 0; i < 2; i++) parts.push((await generateDeepPartIntl(mockProvider, ctx, i, parts)).data);
    const reading = assembleDeepIntl(ctx, parts);
    const question = "What does the staff say about my surroundings?";
    const prompt = premiumFollowUpPromptEn(reading, [{ question: "Which jar first?", answer: "The one that matters least." }], question);
    expect(prompt).toContain("<task>followup</task>");
    expect(prompt).toContain(`In one line: ${reading.verdict}`);
    for (const p of reading.positions) expect(prompt).toContain(`- ${p.heading}: ${p.body.split(/(?<=[.?!])\s+/)[0]}`);
    expect(prompt).toContain(reading.staff.body);
    expect(prompt).toContain(reading.positions[7]!.body);
    expect(prompt).not.toContain(reading.positions[3]!.body);
    expect(prompt).toContain("1. Question: Which jar first?");
    expect(prompt).toContain(`<followup_question>\n${question}\n</followup_question>`);
  });

  it("a month named in the question brings that month of the 2027 reading in full", async () => {
    const n = NEWYEAR.singapore!();
    const parts: unknown[] = [];
    for (let i = 0; i < 3; i++) parts.push((await generateNewYearPartIntl(mockProvider, n, i, parts)).data);
    const reading = assembleNewYearIntl(n, parts);
    const prompt = premiumFollowUpPromptEn(reading, [], "What should I watch in March?");
    expect(prompt).toContain(`Title: ${reading.title}`);
    expect(prompt).toContain(reading.months[2]!.theme);
    expect(prompt).toContain(reading.months[2]!.step);
    expect(prompt).not.toContain(reading.months[3]!.step);
  });
});
