import "server-only";
import { generationSetting } from "./config";
import {
  clearsHardHitsIntl, judgeFindingsIntl, judgeableHitIntl, meaningJudgeIntl, type JudgeContextIntl, type JudgeVerdictIntl, type MeaningJudgeIntl,
} from "./judgeIntl";
import { HANGUL } from "./locale/script";
import { mockSajuFollowUpIntl, mockSajuReadingIntl, mockSajuTeaserIntl, mockTarotFollowUpIntl, mockTarotReadingIntl, mockTarotTeaserIntl } from "./mockIntl";
import { CARE_PROMPT_EN } from "./prompts/intl/core";
import type { FollowUpTurnIntl } from "./prompts/intl/followup";
import {
  SAJU_HEADINGS_EN, SAJU_LOCKED_TOC_EN, SAJU_OBSERVATION_HEADING_EN, SAJU_SYSTEM_EN, sajuFollowUpPromptEn, sajuReadingPromptEn, sajuTeaserPromptEn,
  type SajuFactsEn,
} from "./prompts/intl/saju";
import { TAROT_SYSTEM_EN, tarotFollowUpPromptEn, tarotHeadingsEn, tarotLockedTocEn, tarotReadingPromptEn, tarotTeaserPromptEn, type TarotContextIntl } from "./prompts/intl/tarot";
import { GenerationError, type Generated, type GenerationHooks, type GenerationTask, type ReadingProvider, type TaskName, type Usage } from "./provider";
import {
  FollowUpAnswerIntlSchema, OneCardTeaserDraftIntlSchema, SajuReadingIntlSchema, SajuTeaserDraftIntlSchema, TarotReadingIntlSchema, TarotTeaserDraftIntlSchema,
  type FollowUpAnswerIntl, type SajuReadingIntl, type TarotReadingIntl, type TarotTeaserDraftIntl,
} from "./schemasIntl";
import type { SajuTeaser, Section, TarotTeaser } from "./schemas";
import { AI_TELL_THRESHOLD, SOFT_PREFIX_INTL, isSoftViolation, stripBold } from "./style";
import { cardLabelIntl, careViolationsIntl, quotedInputsIntl, validateTarotFollowUpIntl, validateTarotReadingIntl, validateTarotTeaserIntl } from "./validateIntl";
import { validateSajuFollowUpIntl, validateSajuReadingIntl, validateSajuTeaserIntl } from "./validateSajuIntl";

/**
 * English generation (plan 2026-12-07 task 6.4): the tarot and saju readings' teaser, reading and follow-up, each a prompt + schema +
 * validator + mock, with the parts code owns (locked contents, headings, card identity) written over the draft, as Korean generate.ts
 * does. The regeneration follows lib/ai/provider.ts generateValidated, with the feedback and the care block in English: both ride
 * on the user turn, and the provider gets no feedback and no care flag of its own (its blocks are Korean). The routes are wired in
 * task 6b.
 */

export interface Result<T> {
  data: T;
  usage: Usage[];
}

// ---- the regeneration policy, in English ----

export const FEEDBACK_LEAD_EN = "The previous draft did not pass the checks below. Write the whole draft again from the start, keeping every rule.";
const REWRITE_EN =
  "Say what the cards or the chart show now, in the present tense, and turn any outcome into something the reader can do or notice. Keep to the length targets.";
/** A cut-off or schema failure (the provider's own line is Korean). */
export const OUTPUT_CUT_OFF_EN = "The output was cut off or did not fit the schema. Return complete JSON that fits the schema, keeping to the length targets.";
const SCHEMA_MISFIT_EN = "The output did not fit the schema at:";

const feedbackBlockEn = (violations: readonly string[]) => `<feedback>\n${FEEDBACK_LEAD_EN} ${REWRITE_EN}\n${violations.map((v) => `- ${v}`).join("\n")}\n</feedback>`;

/** A schema path as the provider lists it after the colon ("cards.0.body", "(root)"): field names and indexes only. */
const SCHEMA_PATH = /^(?:[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*|\(root\))$/;

/**
 * A provider's schema or cut-off finding in English: a Korean line's schema paths go into an English sentence (review M3), any
 * other Korean line becomes OUTPUT_CUT_OFF_EN; nothing but field names leaves the Korean line.
 */
const qualityDetailEn = (detail: readonly string[]) => {
  const lines = detail.map((d) => {
    if (!HANGUL.test(d)) return d;
    const paths = (/:\s*(.+)$/.exec(d)?.[1] ?? "").split(/,\s*/).filter((p) => SCHEMA_PATH.test(p));
    return paths.length ? `${SCHEMA_MISFIT_EN} ${paths.join(", ")}. Return complete JSON that fits the schema, keeping to the length targets.` : OUTPUT_CUT_OFF_EN;
  });
  return lines.length ? [...new Set(lines)] : [OUTPUT_CUT_OFF_EN];
};

/** The voice rows (KW-xx) and the relation-as-event row (KV-81): soft, fed back with another regeneration, never one of their own. */
const VOICE_ONLY = /^\[style\] \[(?:KW-\d+|KV-81)\]/;
const TELLS_EN = `${SOFT_PREFIX_INTL}[KV-54]`;
/**
 * The picture findings given soft because the sentence does not describe the picture (validateIntl.ts cardSectionViolationsIntl and,
 * for text about several cards, sharedMisdescriptionViolationsIntl; review vf4 A1, A2, vf5 P1, P3; KV-28, KV-29, EN-06 and EN-07
 * are soft nowhere else): mostly everyday idioms, so they neither count toward a regeneration nor go into its feedback.
 * docs/ops/en-meaning-judge-cases.md lists them.
 */
const PICTURE_UNREFERENCED = /^\[style\] \[(?:KV-28|KV-29|EN-06|EN-07)\]/;

/** provider.ts softWarrantsRegeneration in English: the tells score (KV-54), or three or more other soft findings. */
export function softWarrantsRegenerationIntl(violations: readonly string[]): boolean {
  const soft = violations.filter((v) => isSoftViolation(v) && !VOICE_ONLY.test(v) && !PICTURE_UNREFERENCED.test(v));
  return soft.some((v) => v.startsWith(TELLS_EN)) || soft.length >= AI_TELL_THRESHOLD;
}

/** Every string of a draft without bold marks: no English format shows bold (the tells score counts them, E4). */
const withoutBold = <T>(draft: T): T => {
  const walk = (value: unknown): unknown =>
    typeof value === "string" ? stripBold(value)
    : Array.isArray(value) ? value.map(walk)
    : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)]))
    : value;
  return walk(draft) as T;
};

/** SDK error class and HTTP status only, as provider.ts logs them. */
const SAFE_DETAIL = /^(?:[A-Za-z]+(?::(?:\d{3}|-))?|aborted)$/;

function logGenerationIntl(task: TaskName, provider: string, attempt: number, ms: number, status: string, usage: Usage[], detail: readonly string[] = []): void {
  const tokens = usage.reduce(
    (sum, u) => ({ in: sum.in + u.inputTokens, out: sum.out + u.outputTokens, cacheRead: sum.cacheRead + u.cacheReadTokens, cacheWrite: sum.cacheWrite + u.cacheWriteTokens }),
    { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
  );
  const safe = detail.filter((d) => SAFE_DETAIL.test(d));
  console.info(JSON.stringify({ evt: "ai.generate", locale: "en", task, provider, attempt, ms, status, ...(safe.length ? { detail: safe } : {}), tokens }));
}

/** English hooks: `judge` (judgeIntl.ts meaningJudgeIntl) on paid readings only; free readings never set it. */
export interface GenerationHooksIntl extends GenerationHooks {
  judge?: MeaningJudgeIntl;
  /**
   * The standard tarot or saju reading is paid for (the route knows; the same generator writes free-tier readings): its
   * generator adds the judge. The premium parts and the premium follow-up are always paid and add it themselves.
   */
  paid?: boolean;
}

/**
 * The generation's own hooks with the judge, its call metered through them (judgeIntl.ts meaningJudgeIntl). `shown`: the
 * draft as its validator checks it (the tarot reading with the teaser's written cards put in), so the judge reads the same text.
 */
export const judgedHooksIntl = (
  provider: ReadingProvider, name: TaskName, context: JudgeContextIntl, hooks: GenerationHooks = {}, shown: (draft: unknown) => unknown = (draft) => draft,
): GenerationHooksIntl => {
  const judge = meaningJudgeIntl(provider, name, context, hooks);
  return { ...hooks, judge: (draft, hardHits) => judge(shown(draft), hardHits) };
};

/** A free generation's hooks: never a judge, whatever object a caller hands in. */
export const freeHooksIntl = (hooks: GenerationHooksIntl = {}): GenerationHooks => {
  const { judge: _judge, paid: _paid, ...free } = hooks;
  return free;
};

/** What the judge needs of a tarot reading: its kind and topic, whether romance is off it, and the reader's own words. */
export const tarotJudgeEn = (ctx: TarotContextIntl, reading: string): JudgeContextIntl => ({
  reading: `${reading}; topic: ${ctx.topic}${ctx.bannedWords.length ? "; romance is off this topic" : ""}`,
  readerWords: [ctx.question, ...quotedInputsIntl(ctx)],
});

/** Time the judge needs before `hooks.deadline`: with less left it is not asked, and the generation goes on as before. */
export const JUDGE_MIN_MS = 15_000;

/**
 * provider.ts generateValidated for English: at most two attempts; a hard finding, or soft ones under the ≥3 rule, regenerates;
 * a soft-only first draft is kept and returned if the regeneration fails or cannot finish before `hooks.deadline`; two unusable
 * drafts are QUALITY with the hard findings. Care mode adds CARE_PROMPT_EN to the user turn and checks KC-01.
 * With `hooks.judge` (paid readings), at most one judge call a generation: a first draft about to ship is read for misses, and a
 * finding becomes the regeneration's feedback (the same two attempts; a judge-only finding never refunds); before QUALITY, the
 * draft with the fewest hard findings, all under the judge's rules, is read, and ships if the judge clears every one. A judge
 * that fails (network, parse, timeout) changes nothing.
 */
export async function generateValidatedIntl<T>(
  provider: ReadingProvider,
  task: GenerationTask<T>,
  validate: (data: T) => string[],
  hooks: GenerationHooksIntl = {},
): Promise<Generated<T>> {
  const care = hooks.care === true;
  const baseUser = care ? `${task.user}\n${CARE_PROMPT_EN}` : task.user;
  const { judge, ...rest } = hooks;
  const providerHooks: GenerationHooks = { ...rest, care: false };
  // one task object for both attempts: a provider keys a raised max_tokens cap on it (lib/ai/anthropic.ts raisedCaps; review M2)
  const sent: GenerationTask<T> = { ...task, user: baseUser };
  const usage: Usage[] = [];
  /** the judge's own usage, in `usage` for the result but kept off the generation's log lines (it logs its own as task "judge") */
  const judgeUsage = new Set<Usage>();
  const generationUsage = () => usage.filter((u) => !judgeUsage.has(u));
  let feedback: string[] | undefined;
  let kept: T | undefined;
  /** the judge's verdicts, or null when there is no judge, under JUDGE_MIN_MS left, or it failed: then everything goes on as before */
  const askJudge = async (data: T, hardHits: readonly string[]): Promise<JudgeVerdictIntl[] | null> => {
    if (!judge || hooks.signal?.aborted || (hooks.deadline !== undefined && hooks.deadline - Date.now() < JUDGE_MIN_MS)) return null;
    try {
      const outcome = await judge(data, hardHits);
      usage.push(...outcome.usage);
      for (const u of outcome.usage) judgeUsage.add(u);
      return outcome.verdicts;
    } catch {
      return null;
    }
  };
  /** drafts with hard findings, each under the judge's rules: what it may clear before a refund */
  const clearable: Array<{ data: T; hard: string[] }> = [];
  let made = 0;
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (hooks.signal?.aborted) {
      if (kept !== undefined) return { data: kept, usage, attempts: attempt - 1 };
      throw new GenerationError("UPSTREAM", ["aborted"]);
    }
    hooks.onAttempt?.(attempt);
    made = attempt;
    const started = Date.now();
    sent.user = feedback ? `${baseUser}\n${feedbackBlockEn(feedback)}` : baseUser;
    let violations: string[];
    let data: T | undefined;
    try {
      const result = await provider.generate(sent, attempt, undefined, providerHooks);
      usage.push(...result.usage);
      data = withoutBold(result.data);
      violations = [...validate(data), ...(care ? careViolationsIntl(data) : [])];
    } catch (error) {
      if (!(error instanceof GenerationError) || error.code !== "QUALITY") {
        const failure = error instanceof GenerationError ? error : new GenerationError("UPSTREAM", [error instanceof Error ? error.name : typeof error]);
        logGenerationIntl(task.name, provider.name, attempt, Date.now() - started, failure.code, generationUsage(), failure.code === "UPSTREAM" ? failure.detail : []);
        if (kept !== undefined) return { data: kept, usage, attempts: attempt };
        throw failure;
      }
      violations = qualityDetailEn(error.detail);
    }
    logGenerationIntl(task.name, provider.name, attempt, Date.now() - started, violations.length ? `violations:${violations.length}` : "ok", generationUsage());
    const usable = data !== undefined && violations.every(isSoftViolation);
    // a first draft about to ship: the judge looks for what the regex missed (a second one ships whatever it would say)
    const missed = usable && attempt === 1 && !softWarrantsRegenerationIntl(violations) ? judgeFindingsIntl((await askJudge(data!, [])) ?? []) : [];
    if (usable && !missed.length && (attempt === 2 || !softWarrantsRegenerationIntl(violations))) return { data: data!, usage, attempts: attempt };
    const hard = violations.filter((v) => !isSoftViolation(v));
    if (data !== undefined && hard.length && hard.every(judgeableHitIntl)) clearable.push({ data, hard });
    if (attempt === 2) {
      if (kept !== undefined) return { data: kept, usage, attempts: attempt };
      feedback = violations;
      break;
    }
    if (usable) kept = data;
    feedback = [...missed, ...violations.filter((v) => !PICTURE_UNREFERENCED.test(v))];
    if (hooks.deadline !== undefined && Date.now() + (Date.now() - started) > hooks.deadline) {
      if (kept !== undefined) return { data: kept, usage, attempts: attempt };
      break;
    }
  }
  // before a refund: the draft with the fewest hard findings (the later on a tie), when the judge may clear them all
  const best = clearable.reduce<(typeof clearable)[number] | undefined>((a, b) => (a && a.hard.length < b.hard.length ? a : b), undefined);
  if (best) {
    const verdicts = await askJudge(best.data, best.hard);
    if (verdicts && clearsHardHitsIntl(verdicts, best.hard)) return { data: best.data, usage, attempts: made };
  }
  throw new GenerationError("QUALITY", (feedback ?? []).filter((v) => !isSoftViolation(v)));
}

// ---- tarot ----

/** The locked headings and the lock's counts (Korean tarotToc): with a second card the first is shown whole and the second in part. */
function tarotTocEn(ctx: TarotContextIntl, cut: boolean) {
  const all = tarotLockedTocEn(ctx);
  const lockedToc = cut ? all.filter((heading) => heading !== cardLabelIntl(ctx.cards[0]!)) : all;
  return { lockedToc, tocTotal: all.length, tocOpen: all.length - lockedToc.length, tocPartial: cut ? 1 : 0 };
}

export async function generateTarotTeaserIntl(provider: ReadingProvider, ctx: TarotContextIntl, hooks?: GenerationHooks): Promise<Result<TarotTeaser>> {
  const second = ctx.cards[1];
  const { data, usage } = await generateValidatedIntl<TarotTeaserDraftIntl>(provider, {
    name: "tarot-teaser",
    system: TAROT_SYSTEM_EN,
    user: tarotTeaserPromptEn(ctx),
    schema: second ? TarotTeaserDraftIntlSchema : OneCardTeaserDraftIntlSchema,
    ...generationSetting("tarot-teaser"),
    mock: () => mockTarotTeaserIntl(ctx),
  }, (draft) => validateTarotTeaserIntl(draft, ctx), freeHooksIntl(hooks));
  return {
    data: {
      cards: ctx.cards.map((card, i) => ({ position: card.position, cardId: card.cardId, keyword: data.cards[i]!.keyword.trim() })),
      firstCard: { heading: cardLabelIntl(ctx.cards[0]!), body: data.firstCard.body.trim() },
      ...(second && data.secondCard ? { secondCard: { heading: cardLabelIntl(second), body: data.secondCard.body.trim() } } : {}),
      ...tarotTocEn(ctx, Boolean(second && data.secondCard)),
    },
    usage,
  };
}

/** The reading with the teaser's written cards as its leading card bodies (Korean withWrittenCards). */
const withWrittenCardsEn = (reading: TarotReadingIntl, written: readonly Section[]): TarotReadingIntl => ({
  ...reading,
  cards: reading.cards.map((card, i) => (written[i] ? { ...card, body: written[i]!.body } : card)),
});

/** `written`: the teaser's first and second card as the reader saw them; the model writes on from them and code puts them in. */
export async function generateTarotReadingIntl(
  provider: ReadingProvider, ctx: TarotContextIntl, hooks: GenerationHooksIntl = {}, written: readonly Section[] = [],
): Promise<Result<TarotReadingIntl>> {
  const checked = hooks.paid
    ? judgedHooksIntl(provider, "tarot-reading", tarotJudgeEn(ctx, "a tarot reading"), hooks, (reading) => withWrittenCardsEn(reading as TarotReadingIntl, written))
    : freeHooksIntl(hooks);
  const { data, usage } = await generateValidatedIntl(provider, {
    name: "tarot-reading",
    system: TAROT_SYSTEM_EN,
    user: tarotReadingPromptEn(ctx, written),
    schema: TarotReadingIntlSchema,
    ...generationSetting("tarot-reading"),
    mock: () => mockTarotReadingIntl(ctx, written),
  }, (reading) => validateTarotReadingIntl(withWrittenCardsEn(reading, written), ctx, { written: written.length }), checked);
  const h = tarotHeadingsEn(ctx);
  return {
    data: {
      ...data,
      cards: withWrittenCardsEn(data, written).cards.map((section, i) => ({ ...section, position: ctx.cards[i]!.position, cardId: ctx.cards[i]!.cardId })),
      connection: { ...data.connection, heading: h.connection },
      timing: { ...data.timing, heading: h.timing },
      scenarios: { ...data.scenarios, heading: h.scenarios },
      messages: { ...data.messages, heading: h.messages },
      avoid: { ...data.avoid, heading: h.avoid },
      alternatives: { ...data.alternatives, heading: h.alternatives },
      action: { ...data.action, heading: h.action },
      observation: { ...data.observation, heading: h.observation },
    },
    usage,
  };
}

export async function generateTarotFollowUpIntl(
  provider: ReadingProvider, ctx: TarotContextIntl, reading: unknown, turns: readonly FollowUpTurnIntl[], question: string, hooks?: GenerationHooks,
): Promise<Result<FollowUpAnswerIntl>> {
  return generateValidatedIntl(provider, {
    name: "followup",
    system: TAROT_SYSTEM_EN,
    user: tarotFollowUpPromptEn(ctx, reading, turns, question),
    schema: FollowUpAnswerIntlSchema,
    ...generationSetting("followup"),
    mock: () => mockTarotFollowUpIntl(ctx, question),
  }, (answer) => validateTarotFollowUpIntl(answer, ctx, question), freeHooksIntl(hooks));
}

// ---- saju ----

/** A saju teaser is a name and a summary: every heading of the full reading stays locked. */
const sajuTocEn = () => ({ lockedToc: [...SAJU_LOCKED_TOC_EN], tocTotal: SAJU_LOCKED_TOC_EN.length, tocOpen: 0, tocPartial: 0 });

export async function generateSajuTeaserIntl(provider: ReadingProvider, facts: SajuFactsEn, hooks?: GenerationHooks): Promise<Result<SajuTeaser>> {
  const { data, usage } = await generateValidatedIntl(provider, {
    name: "saju-teaser",
    system: SAJU_SYSTEM_EN,
    user: sajuTeaserPromptEn(facts),
    schema: SajuTeaserDraftIntlSchema,
    ...generationSetting("saju-teaser"),
    mock: () => mockSajuTeaserIntl(facts),
  }, (draft) => validateSajuTeaserIntl(draft, facts.check), freeHooksIntl(hooks));
  return { data: { title: data.title.trim(), summary: data.summary.trim(), ...sajuTocEn() }, usage };
}

/** The 정통 reading in English: one call (Korean splits it in two; task 6.10 measures whether English needs to), headings code-owned. */
export async function generateSajuReadingIntl(provider: ReadingProvider, facts: SajuFactsEn, hooks: GenerationHooksIntl = {}): Promise<Result<SajuReadingIntl>> {
  const checked = hooks.paid
    ? judgedHooksIntl(provider, "saju-reading", { reading: "a saju reading of the reader's chart", readerWords: [facts.profile.concern ?? ""] }, hooks)
    : freeHooksIntl(hooks);
  const { data, usage } = await generateValidatedIntl(provider, {
    name: "saju-reading",
    system: SAJU_SYSTEM_EN,
    user: sajuReadingPromptEn(facts),
    schema: SajuReadingIntlSchema,
    ...generationSetting("saju-reading"),
    mock: () => mockSajuReadingIntl(facts),
  }, (reading) => validateSajuReadingIntl(reading, facts.check, { headings: SAJU_HEADINGS_EN }), checked);
  return {
    data: {
      ...data,
      sections: data.sections.map((s, i) => ({ heading: SAJU_HEADINGS_EN[i] ?? s.heading, body: s.body.trim() })),
      observation: { heading: SAJU_OBSERVATION_HEADING_EN, body: data.observation.body.trim() },
    },
    usage,
  };
}

export async function generateSajuFollowUpIntl(
  provider: ReadingProvider, facts: SajuFactsEn, reading: unknown, turns: readonly FollowUpTurnIntl[], question: string, hooks?: GenerationHooks,
): Promise<Result<FollowUpAnswerIntl>> {
  return generateValidatedIntl(provider, {
    name: "followup",
    system: SAJU_SYSTEM_EN,
    user: sajuFollowUpPromptEn(facts, reading, turns, question),
    schema: FollowUpAnswerIntlSchema,
    ...generationSetting("followup"),
    mock: () => mockSajuFollowUpIntl(facts, question),
  }, (answer) => validateSajuFollowUpIntl(answer, facts.check, question), freeHooksIntl(hooks));
}
