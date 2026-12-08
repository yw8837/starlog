import "server-only";
import { generationSetting } from "./config";
import { freeHooksIntl, generateValidatedIntl, judgedHooksIntl, tarotJudgeEn, type Result } from "./generateIntl";
import type { JudgeContextIntl } from "./judgeIntl";
import { mockSajuFollowUpIntl, mockTarotFollowUpIntl } from "./mockIntl";
import {
  mockDeepPartAIntl, mockDeepPartBIntl, mockDeepTeaserIntl, mockMatchFollowUpIntl, mockMatchPartAIntl, mockMatchPartBIntl, mockMatchTeaserIntl,
  mockNewYearPartAIntl, mockNewYearPartBIntl, mockNewYearPartCIntl, mockNewYearTeaserIntl,
} from "./mockPremiumIntl";
import { DEEP_TAROT_SYSTEM_EN, deepHeadingsEn, deepLockedTocEn, deepPartPromptEn, deepSharedEn, deepTeaserPromptEn, previewKeywordEn } from "./prompts/intl/deepTarot";
import { premiumFollowUpPromptEn, type FollowUpTurnIntl } from "./prompts/intl/followup";
import {
  MATCH_HEADINGS_EN, MATCH_SYSTEM_EN, MATCH_THEME_HEADINGS_EN, matchLockedTocEn, matchPartPromptEn, matchPreviewFactsEn, matchSharedEn, matchTeaserPromptEn,
  type MatchFactsEn,
} from "./prompts/intl/match";
import {
  NEWYEAR_HEADINGS_EN, NEWYEAR_SYSTEM_EN, monthHeadingEn, newyearLockedTocEn, newyearPartPromptEn, newyearPreviewFactsEn, newyearSharedEn, newyearTeaserPromptEn,
  type NewYearFactsEn,
} from "./prompts/intl/newyear";
import type { TarotContextIntl } from "./prompts/intl/tarot";
import type { GenerationHooks, ReadingProvider } from "./provider";
import {
  DeepPartAIntlSchema, DeepPartBIntlSchema, DeepTeaserDraftIntlSchema, FollowUpAnswerIntlSchema, MatchPartAIntlSchema, MatchPartBIntlSchema,
  MatchTeaserDraftIntlSchema, NewYearPartAIntlSchema, NewYearPartBIntlSchema, NewYearPartCIntlSchema, NewYearTeaserDraftIntlSchema,
  type DeepPartAIntl, type DeepPartBIntl, type DeepTarotPreviewIntl, type DeepTarotReadingIntl, type FollowUpAnswerIntl, type MatchPartAIntl,
  type MatchPartBIntl, type MatchPreviewIntl, type MatchReadingIntl, type NewYearPartAIntl, type NewYearPartBIntl, type NewYearPartCIntl,
  type NewYearPreviewIntl, type NewYearReadingIntl,
} from "./schemasIntl";
import { cardLabelIntl, validateTarotFollowUpIntl } from "./validateIntl";
import {
  validateDeepPartAIntl, validateDeepPartBIntl, validateDeepTeaserIntl, validateMatchFollowUpIntl, validateMatchPartAIntl, validateMatchPartBIntl,
  validateMatchTeaserIntl, validateNewYearPartAIntl, validateNewYearPartBIntl, validateNewYearPartCIntl, validateNewYearTeaserIntl,
} from "./validatePremiumIntl";
import { validateSajuFollowUpIntl } from "./validateSajuIntl";

/**
 * English premium generation (plan 2026-12-07 task 6.7): the ten-card deep tarot, the compatibility reading (6.6) and the 2027
 * reading (6.5), each a free preview, its parts and the assembled reading, and the follow-up after any of them. As Korean
 * generatePremium.ts: one validated generation a part (generateIntl.ts generateValidatedIntl, the provider.ts policy with English
 * feedback), and code writes positions, card ids and headings over the drafts when it assembles. The routes are wired in task 6b.
 */

/** Parts a reading, as lib/premium/run.ts PART_COUNTS, which English modules may not import (lib/i18n/enLinks.test.tsx). */
export const PREMIUM_PART_COUNTS_EN = { "tarot-deep": 2, match: 2, "newyear-2027": 3 } as const;

// ---- the meaning judge (judgeIntl.ts): the paid parts and the paid follow-up only, never a free preview ----

const deepJudgeEn = (ctx: TarotContextIntl) => tarotJudgeEn(ctx, "a ten-card tarot reading");
const matchJudgeEn = (m: MatchFactsEn): JudgeContextIntl => ({
  reading: `a compatibility reading of the reader and ${m.label || "the other person"} (${m.relation})`,
  readerWords: [m.label, m.concern],
});
const NEWYEAR_JUDGE_EN: JudgeContextIntl = { reading: "a new-year reading of the reader's 2027, month by month" };

// ---- the ten-card deep tarot ----

export async function generateDeepTeaserIntl(provider: ReadingProvider, ctx: TarotContextIntl, hooks?: GenerationHooks): Promise<Result<DeepTarotPreviewIntl>> {
  const { data, usage } = await generateValidatedIntl(provider, {
    name: "premium-teaser",
    system: DEEP_TAROT_SYSTEM_EN,
    user: deepTeaserPromptEn(ctx),
    schema: DeepTeaserDraftIntlSchema,
    ...generationSetting("premium-teaser"),
    mock: () => mockDeepTeaserIntl(ctx),
  }, (draft) => validateDeepTeaserIntl(draft, ctx), freeHooksIntl(hooks));
  return {
    data: {
      cards: ctx.cards.map((c) => ({ position: c.position, cardId: c.cardId, orientation: c.orientation, keyword: previewKeywordEn(c, ctx) })),
      now: { heading: cardLabelIntl(ctx.cards[0]!), body: data.now.body.trim() },
      lockedToc: deepLockedTocEn(ctx),
    },
    usage,
  };
}

/** Both parts read the same shared block (template, words, cards, spread facts), so the second is written from the cache. */
export async function generateDeepPartIntl(
  provider: ReadingProvider, ctx: TarotContextIntl, index: number, prior: readonly unknown[], hooks?: GenerationHooks,
): Promise<Result<DeepPartAIntl | DeepPartBIntl>> {
  const common = { name: "deep-tarot-part" as const, system: DEEP_TAROT_SYSTEM_EN, shared: deepSharedEn(ctx), ...generationSetting("deep-tarot-part") };
  const paid = judgedHooksIntl(provider, "deep-tarot-part", deepJudgeEn(ctx), hooks);
  if (index === 0) {
    const { data, usage } = await generateValidatedIntl(provider, {
      ...common, user: deepPartPromptEn(ctx, 0, {}), schema: DeepPartAIntlSchema, mock: () => mockDeepPartAIntl(ctx),
    }, (a) => validateDeepPartAIntl(a, ctx), paid);
    return { data, usage };
  }
  const a = DeepPartAIntlSchema.parse(prior[0]);
  const { data, usage } = await generateValidatedIntl(provider, {
    ...common, user: deepPartPromptEn(ctx, 1, { a }), schema: DeepPartBIntlSchema, mock: () => mockDeepPartBIntl(ctx),
  }, (b) => validateDeepPartBIntl(b, ctx), paid);
  return { data, usage };
}

export function assembleDeepIntl(ctx: TarotContextIntl, parts: readonly unknown[]): DeepTarotReadingIntl {
  const a = DeepPartAIntlSchema.parse(parts[0]);
  const b = DeepPartBIntlSchema.parse(parts[1]);
  const h = deepHeadingsEn(ctx);
  return {
    verdict: a.verdict.trim(),
    positions: ctx.cards.map((card, i) => ({ position: card.position, cardId: card.cardId, heading: cardLabelIntl(card), body: a.positions[i]!.body.trim() })),
    crossing: { heading: h.crossing, body: b.crossing.body.trim() },
    axes: {
      heading: h.axes,
      vertical: { heading: h.vertical, body: b.axes.vertical.trim() },
      horizontal: { heading: h.horizontal, body: b.axes.horizontal.trim() },
    },
    staff: { heading: h.staff, body: b.staff.body.trim() },
    timing: { heading: h.timing, body: b.timing.body.trim() },
    action: { heading: h.action, body: b.action.body.trim() },
    observation: { heading: h.observation, body: b.observation.body.trim() },
    followUps: b.followUps.map((q) => q.trim()).filter(Boolean).slice(0, 2),
  };
}

// ---- the compatibility reading ----

export async function generateMatchTeaserIntl(provider: ReadingProvider, m: MatchFactsEn, hooks?: GenerationHooks): Promise<Result<MatchPreviewIntl>> {
  const { data, usage } = await generateValidatedIntl(provider, {
    name: "premium-teaser",
    system: MATCH_SYSTEM_EN,
    shared: matchSharedEn(m),
    user: matchTeaserPromptEn(),
    schema: MatchTeaserDraftIntlSchema,
    ...generationSetting("premium-teaser"),
    mock: () => mockMatchTeaserIntl(m),
  }, (draft) => validateMatchTeaserIntl(draft, m.check), freeHooksIntl(hooks));
  return {
    data: { facts: matchPreviewFactsEn(m), summary: { heading: MATCH_HEADINGS_EN.preview, body: data.summary.trim() }, lockedToc: matchLockedTocEn() },
    usage,
  };
}

export async function generateMatchPartIntl(
  provider: ReadingProvider, m: MatchFactsEn, index: number, prior: readonly unknown[], hooks?: GenerationHooks,
): Promise<Result<MatchPartAIntl | MatchPartBIntl>> {
  const common = { name: "match-part" as const, system: MATCH_SYSTEM_EN, shared: matchSharedEn(m), ...generationSetting("match-part") };
  const paid = judgedHooksIntl(provider, "match-part", matchJudgeEn(m), hooks);
  if (index === 0) {
    const { data, usage } = await generateValidatedIntl(provider, {
      ...common, user: matchPartPromptEn(0, {}), schema: MatchPartAIntlSchema, mock: () => mockMatchPartAIntl(m),
    }, (a) => validateMatchPartAIntl(a, m.check), paid);
    return { data, usage };
  }
  const a = MatchPartAIntlSchema.parse(prior[0]);
  const { data, usage } = await generateValidatedIntl(provider, {
    ...common, user: matchPartPromptEn(1, { a }), schema: MatchPartBIntlSchema, mock: () => mockMatchPartBIntl(m),
  }, (b) => validateMatchPartBIntl(b, m.check), paid);
  return { data, usage };
}

export function assembleMatchIntl(_m: MatchFactsEn, parts: readonly unknown[]): MatchReadingIntl {
  const a = MatchPartAIntlSchema.parse(parts[0]);
  const b = MatchPartBIntlSchema.parse(parts[1]);
  const h = MATCH_HEADINGS_EN;
  return {
    dayMasters: { heading: h.dayMasters, body: a.dayMasters.body.trim() },
    elements: { heading: h.elements, body: a.elements.body.trim() },
    pillars: { heading: h.pillars, body: a.pillars.body.trim() },
    luck: { heading: h.luck, body: a.luck.body.trim() },
    themes: MATCH_THEME_HEADINGS_EN.map((heading, i) => ({ heading, clash: b.themes[i]!.clash.trim(), care: b.themes[i]!.care.trim() })),
    together: { heading: h.together, body: b.together.body.trim() },
    avoid: { heading: h.avoid, body: b.avoid.body.trim() },
    action: { heading: h.action, body: b.action.body.trim() },
    observation: { heading: h.observation, body: b.observation.body.trim() },
    followUps: b.followUps.map((q) => q.trim()).filter(Boolean).slice(0, 2),
  };
}

// ---- the 2027 reading ----

export async function generateNewYearTeaserIntl(provider: ReadingProvider, n: NewYearFactsEn, hooks?: GenerationHooks): Promise<Result<NewYearPreviewIntl>> {
  const { data, usage } = await generateValidatedIntl(provider, {
    name: "premium-teaser", system: NEWYEAR_SYSTEM_EN, shared: newyearSharedEn(n), user: newyearTeaserPromptEn(),
    schema: NewYearTeaserDraftIntlSchema, ...generationSetting("premium-teaser"), mock: () => mockNewYearTeaserIntl(n),
  }, (draft) => validateNewYearTeaserIntl(draft, n.check), freeHooksIntl(hooks));
  return {
    data: { title: data.title.trim(), facts: newyearPreviewFactsEn(n), summary: { heading: NEWYEAR_HEADINGS_EN.preview, body: data.summary.trim() }, lockedToc: newyearLockedTocEn(n) },
    usage,
  };
}

export async function generateNewYearPartIntl(
  provider: ReadingProvider, n: NewYearFactsEn, index: number, prior: readonly unknown[], hooks?: GenerationHooks,
): Promise<Result<NewYearPartAIntl | NewYearPartBIntl | NewYearPartCIntl>> {
  const common = { name: "newyear-part" as const, system: NEWYEAR_SYSTEM_EN, shared: newyearSharedEn(n), ...generationSetting("newyear-part") };
  const paid = judgedHooksIntl(provider, "newyear-part", NEWYEAR_JUDGE_EN, hooks);
  if (index === 0) {
    const { data, usage } = await generateValidatedIntl(provider, {
      ...common, user: newyearPartPromptEn(0, {}), schema: NewYearPartAIntlSchema, mock: () => mockNewYearPartAIntl(n),
    }, (a) => validateNewYearPartAIntl(a, n.check), paid);
    return { data, usage };
  }
  const a = NewYearPartAIntlSchema.parse(prior[0]);
  if (index === 1) {
    const { data, usage } = await generateValidatedIntl(provider, {
      ...common, user: newyearPartPromptEn(1, { a }), schema: NewYearPartBIntlSchema, mock: () => mockNewYearPartBIntl(n),
    }, (b) => validateNewYearPartBIntl(b, n.check), paid);
    return { data, usage };
  }
  const b = NewYearPartBIntlSchema.parse(prior[1]);
  const { data, usage } = await generateValidatedIntl(provider, {
    ...common, user: newyearPartPromptEn(2, { a, b }), schema: NewYearPartCIntlSchema, mock: () => mockNewYearPartCIntl(n),
  }, (c) => validateNewYearPartCIntl(c, n.check), paid);
  return { data, usage };
}

export function assembleNewYearIntl(n: NewYearFactsEn, parts: readonly unknown[]): NewYearReadingIntl {
  const a = NewYearPartAIntlSchema.parse(parts[0]);
  const b = NewYearPartBIntlSchema.parse(parts[1]);
  const c = NewYearPartCIntlSchema.parse(parts[2]);
  const h = NEWYEAR_HEADINGS_EN;
  const months = [...b.firstHalf, ...c.secondHalf];
  return {
    title: a.title.trim(),
    overview: { heading: h.overview, body: a.overview.body.trim() },
    luck: { heading: h.luck, body: a.luck.body.trim() },
    areas: {
      heading: h.areas,
      work: { heading: h.work, body: a.areas.work.body.trim() },
      money: { heading: h.money, body: a.areas.money.body.trim() },
      relations: { heading: h.relations, body: a.areas.relations.body.trim() },
      health: { heading: h.health, body: a.areas.health.body.trim() },
    },
    months: n.year.months.map((m, i) => ({ month: m.month, heading: monthHeadingEn(m, n.year.january), theme: months[i]!.theme.trim(), step: months[i]!.step.trim() })),
    closing: { heading: h.closing, body: c.closing.body.trim() },
    observation: { heading: h.observation, body: c.observation.body.trim() },
    followUps: c.followUps.map((q) => q.trim()).filter(Boolean).slice(0, 2),
  };
}

// ---- the follow-up after a premium reading ----

/** A premium reading's product and the facts it was written from (the same ones its parts read, so the answer reads the cache). */
export type PremiumIntl =
  | { kind: "tarot-deep"; ctx: TarotContextIntl }
  | { kind: "match"; facts: MatchFactsEn }
  | { kind: "newyear-2027"; facts: NewYearFactsEn };

/**
 * The answer to a question after a premium reading (Korean lib/premium/followup.ts): the product's system prompt and shared block,
 * a digest of the reading, the earlier turns and the question; checked as Korean checks it (the tarot follow-up rules on the same
 * ten cards, KP-38 for the compatibility reading, the saju follow-up rules on the 2027 facts).
 */
export async function generatePremiumFollowUpIntl(
  provider: ReadingProvider, product: PremiumIntl, reading: unknown, turns: readonly FollowUpTurnIntl[], question: string, hooks?: GenerationHooks,
): Promise<Result<FollowUpAnswerIntl>> {
  const common = { name: "premium-followup" as const, schema: FollowUpAnswerIntlSchema, user: premiumFollowUpPromptEn(reading, turns, question), ...generationSetting("premium-followup") };
  // the answer to a question after a paid reading: the product's judge context, the question among the reader's words
  const followUp = (context: JudgeContextIntl) =>
    judgedHooksIntl(provider, "premium-followup", { reading: `a follow-up answer after ${context.reading}`, readerWords: [...(context.readerWords ?? []), question] }, hooks);
  if (product.kind === "tarot-deep") {
    const ctx = product.ctx;
    return generateValidatedIntl(provider, {
      ...common, system: DEEP_TAROT_SYSTEM_EN, shared: deepSharedEn(ctx), mock: () => mockTarotFollowUpIntl(ctx, question),
    }, (answer) => validateTarotFollowUpIntl(answer, ctx, question), followUp(deepJudgeEn(ctx)));
  }
  if (product.kind === "match") {
    const m = product.facts;
    return generateValidatedIntl(provider, {
      ...common, system: MATCH_SYSTEM_EN, shared: matchSharedEn(m), mock: () => mockMatchFollowUpIntl(m, question),
    }, (answer) => validateMatchFollowUpIntl(answer, m.check, question), followUp(matchJudgeEn(m)));
  }
  const n = product.facts;
  return generateValidatedIntl(provider, {
    ...common, system: NEWYEAR_SYSTEM_EN, shared: newyearSharedEn(n), mock: () => mockSajuFollowUpIntl(n.saju, question),
  }, (answer) => validateSajuFollowUpIntl(answer, n.check.facts, question), followUp(NEWYEAR_JUDGE_EN));
}
