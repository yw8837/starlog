import { computeChart } from "@starlog/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockProvider } from "@/lib/ai/mock";
import { buildMatchFacts, matchSajuShared } from "@/lib/ai/prompts/match";
import { buildNewYearFacts, newyearShared } from "@/lib/ai/prompts/newyear";
import { buildFactSet } from "@/lib/ai/prompts/saju";
import { buildTopicFactSet } from "@/lib/ai/prompts/sajuTopics";
import { cleanUserText } from "@/lib/ai/prompts/tarot";
import type { GenerationTask, ReadingProvider } from "@/lib/ai/provider";
import type { Gate } from "@/lib/api/http";
import { factsFromBirth, profileOf, topicFactsFromBirth } from "@/lib/api/sajuRequest";
import { MATCH_ADAPTER, NEWYEAR_ADAPTER, type Adapter } from "@/lib/premium/adapters";
import { preparePremiumFollowUp } from "@/lib/premium/followup";
import { MatchBodyIntl, NewYearBodyIntl } from "@/lib/premium/inputsIntl";
import { runNextPart, type PremiumContext } from "@/lib/premium/run";
import { toSajuInputIntl } from "./birthPlacesIntl";
import { DEFAULT_SAJU_FORM, checkSajuForm, todayInKorea, type SajuForm } from "./sajuForm";

/**
 * Plan 2026-12-07 task 5.2 (design §7.1): a birth abroad computes on the server when an English request passes
 * toSajuInputIntl to the six calculation sites (lib/api/sajuRequest.ts factsFromBirth and topicFactsFromBirth,
 * lib/premium/adapters.ts chartOf, lib/premium/followup.ts for the 궁합's two births and the 신년운세's). Korean callers pass
 * nothing and compute exactly as before.
 */

const SECRET = "saju-form-intl-test-secret-0123456789abcdef";
const NOW = Date.parse("2026-11-20T12:00:00+09:00");
const TODAY = todayInKorea(new Date(NOW));
const CHAPTER_ID = "saju-form-intl-chapter";

const form = (placeId: string, patch: Partial<SajuForm> = {}): SajuForm => ({ ...DEFAULT_SAJU_FORM, placeId, timeKnown: true, hour: 12, minute: 0, ...patch });
const SG = form("sg-singapore", { year: 1975, month: 6, day: 15 });
const KL = form("my-kuala-lumpur", { year: 1992, month: 2, day: 26, gender: "male" });
const KOREAN: readonly SajuForm[] = [DEFAULT_SAJU_FORM, form("gyeongbuk-pohang", { calendar: "lunar", isLeapMonth: false, year: 1988, month: 8, day: 15 })];
const chartAbroad = (birth: SajuForm) => computeChart(toSajuInputIntl(birth));

// Parsed as an English request is (task 5.1); a Korean birth parses exactly as with the Korean bodies.
const matchBody = (me: SajuForm, partner: SajuForm) =>
  MatchBodyIntl.parse({ me: { birth: me, workStatus: "employee" }, partner: { birth: partner, label: "Alex" }, relation: "friend", concern: "요즘 대화가 줄었어요", ack: true });
const newYearBody = (birth: SajuForm) => NewYearBodyIntl.parse({ birth, loveStatus: "single" });

function recording() {
  const tasks: Array<GenerationTask<unknown>> = [];
  const provider: ReadingProvider = {
    name: "mock",
    generate(task, attempt, feedback, hooks) {
      tasks.push(task as GenerationTask<unknown>);
      return mockProvider.generate(task, attempt, feedback, hooks);
    },
  };
  return { provider, tasks };
}

const gate = (): Gate => ({ secret: SECRET, provider: mockProvider, owner: false, now: NOW, cookies: {}, client: "test" });

/** A whole mock reading of a Korean body: what a follow-up's chapter carries (the follow-up checks its shape only). */
async function readingOf<B, C extends PremiumContext>(adapter: Adapter<B, C>, body: B): Promise<unknown> {
  const ctx = await adapter.context(body, gate());
  if (ctx instanceof Response) throw new Error(`context ${ctx.status}`);
  let done: unknown[] = [];
  for (;;) {
    const step = await runNextPart(mockProvider, ctx, done);
    if (step.complete) return step.reading;
    done = step.parts;
  }
}

/** The shared block a prepared follow-up sends the model: the facts it computed from the births. */
async function followUpShared(prepared: Awaited<ReturnType<typeof preparePremiumFollowUp>>): Promise<string> {
  if (prepared instanceof Response) throw new Error(`follow-up ${prepared.status}`);
  const { provider, tasks } = recording();
  await prepared.generate(provider, [], "가장 먼저 해 볼 일은 뭘까요?");
  return tasks[0]?.shared ?? "";
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("checkSajuForm with toSajuInputIntl", () => {
  it("computes a birth in Singapore on its zone and longitude; the Korean default refuses it as today", () => {
    expect(checkSajuForm(SG, TODAY, toSajuInputIntl)).toEqual({ chart: chartAbroad(SG) });
    expect(checkSajuForm(SG, TODAY)).toHaveProperty("error");
  });

  it("gives a Korean form the same chart as the default", () => {
    for (const birth of KOREAN) expect(checkSajuForm(birth, TODAY, toSajuInputIntl), birth.placeId).toEqual(checkSajuForm(birth, TODAY));
  });
});

describe("lib/api/sajuRequest.ts", () => {
  it("factsFromBirth: Singapore gives the facts of its own chart; the Korean path answers 400 as today", () => {
    expect(factsFromBirth(SG, NOW, undefined, undefined, toSajuInputIntl)).toEqual(buildFactSet(chartAbroad(SG), NOW));
    const korean = factsFromBirth(SG, NOW);
    expect(korean instanceof Response && korean.status).toBe(400);
  });

  it("topicFactsFromBirth: the same for a topic", () => {
    expect(topicFactsFromBirth(SG, NOW, "love", undefined, toSajuInputIntl)).toEqual(buildTopicFactSet(chartAbroad(SG), NOW, "love"));
    const korean = topicFactsFromBirth(SG, NOW, "love");
    expect(korean instanceof Response && korean.status).toBe(400);
  });

  it("Korean forms give identical facts either way", () => {
    for (const birth of KOREAN) {
      expect(factsFromBirth(birth, NOW, { workStatus: "직장인" }, undefined, toSajuInputIntl), birth.placeId).toEqual(factsFromBirth(birth, NOW, { workStatus: "직장인" }));
      expect(topicFactsFromBirth(birth, NOW, "money", undefined, toSajuInputIntl), birth.placeId).toEqual(topicFactsFromBirth(birth, NOW, "money"));
    }
  });
});

describe("lib/premium/adapters.ts context (chartOf)", () => {
  it("궁합: a birth abroad for me, for the other person and for both", async () => {
    for (const [me, partner] of [[SG, DEFAULT_SAJU_FORM], [DEFAULT_SAJU_FORM, KL], [SG, KL]] as const) {
      const body = matchBody(me, partner);
      const ctx = await MATCH_ADAPTER.context(body, gate(), toSajuInputIntl);
      const facts = buildMatchFacts(chartAbroad(me), chartAbroad(partner), {
        relation: "friend", label: cleanUserText("Alex"), concern: cleanUserText("요즘 대화가 줄었어요"), meProfile: profileOf(body.me),
      }, NOW);
      expect(ctx).toEqual({ product: "match", match: { facts } });
      const korean = await MATCH_ADAPTER.context(body, gate());
      expect(korean instanceof Response && korean.status).toBe(400);
    }
  });

  it("신년운세: a birth abroad", async () => {
    const body = newYearBody(SG);
    expect(await NEWYEAR_ADAPTER.context(body, gate(), toSajuInputIntl)).toEqual({ product: "newyear-2027", year: buildNewYearFacts(chartAbroad(SG), profileOf(body)) });
    const korean = await NEWYEAR_ADAPTER.context(body, gate());
    expect(korean instanceof Response && korean.status).toBe(400);
  });

  it("Korean forms give identical contexts either way", async () => {
    for (const birth of KOREAN) {
      expect(await MATCH_ADAPTER.context(matchBody(birth, KOREAN[1]!), gate(), toSajuInputIntl)).toEqual(await MATCH_ADAPTER.context(matchBody(birth, KOREAN[1]!), gate()));
      expect(await NEWYEAR_ADAPTER.context(newYearBody(birth), gate(), toSajuInputIntl)).toEqual(await NEWYEAR_ADAPTER.context(newYearBody(birth), gate()));
    }
  });
});

describe("lib/premium/followup.ts preparePremiumFollowUp", () => {
  it("궁합: both births abroad are computed for the follow-up; the Korean path refuses the chapter as today", async () => {
    const reading = await readingOf(MATCH_ADAPTER, matchBody(DEFAULT_SAJU_FORM, KOREAN[1]!));
    const body = matchBody(SG, KL);
    const ctx = await MATCH_ADAPTER.context(body, gate(), toSajuInputIntl);
    if (ctx instanceof Response) throw new Error(`context ${ctx.status}`);
    const chapter = (await MATCH_ADAPTER.chapterContext(body, ctx, SECRET, CHAPTER_ID)) as Parameters<typeof preparePremiumFollowUp>[0];
    const prepared = await preparePremiumFollowUp(chapter, reading, NOW, SECRET, CHAPTER_ID, toSajuInputIntl);
    expect(await followUpShared(prepared)).toBe(matchSajuShared(ctx.match.facts));
    const korean = await preparePremiumFollowUp(chapter, reading, NOW, SECRET, CHAPTER_ID);
    expect(korean instanceof Response && korean.status).toBe(400);
  });

  it("신년운세: a birth abroad is computed for the follow-up; the Korean path refuses it as today", async () => {
    const reading = await readingOf(NEWYEAR_ADAPTER, newYearBody(DEFAULT_SAJU_FORM));
    const body = newYearBody(SG);
    const chapter = (await NEWYEAR_ADAPTER.chapterContext(body, { product: "newyear-2027", year: buildNewYearFacts(chartAbroad(SG)) }, SECRET, CHAPTER_ID)) as Parameters<
      typeof preparePremiumFollowUp
    >[0];
    const prepared = await preparePremiumFollowUp(chapter, reading, NOW, SECRET, CHAPTER_ID, toSajuInputIntl);
    expect(await followUpShared(prepared)).toBe(newyearShared(buildNewYearFacts(chartAbroad(SG), profileOf(body))));
    const korean = await preparePremiumFollowUp(chapter, reading, NOW, SECRET, CHAPTER_ID);
    expect(korean instanceof Response && korean.status).toBe(400);
  });

  it("Korean births give the same follow-up either way", async () => {
    const matchReading = await readingOf(MATCH_ADAPTER, matchBody(DEFAULT_SAJU_FORM, KOREAN[1]!));
    const mBody = matchBody(KOREAN[1]!, DEFAULT_SAJU_FORM);
    const mCtx = await MATCH_ADAPTER.context(mBody, gate());
    if (mCtx instanceof Response) throw new Error(`context ${mCtx.status}`);
    const mChapter = (await MATCH_ADAPTER.chapterContext(mBody, mCtx, SECRET, CHAPTER_ID)) as Parameters<typeof preparePremiumFollowUp>[0];
    expect(await followUpShared(await preparePremiumFollowUp(mChapter, matchReading, NOW, SECRET, CHAPTER_ID, toSajuInputIntl))).toBe(
      await followUpShared(await preparePremiumFollowUp(mChapter, matchReading, NOW, SECRET, CHAPTER_ID)),
    );
    const yearReading = await readingOf(NEWYEAR_ADAPTER, newYearBody(DEFAULT_SAJU_FORM));
    const yChapter = { kind: "newyear-2027", birth: KOREAN[1]! } as Parameters<typeof preparePremiumFollowUp>[0];
    expect(await followUpShared(await preparePremiumFollowUp(yChapter, yearReading, NOW, SECRET, CHAPTER_ID, toSajuInputIntl))).toBe(
      await followUpShared(await preparePremiumFollowUp(yChapter, yearReading, NOW, SECRET, CHAPTER_ID)),
    );
  });
});
