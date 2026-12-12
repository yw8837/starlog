import "server-only";
import type { SajuChart } from "@starlog/core";
import type { z } from "zod";
import { buildTarotContextEn } from "@/lib/ai/cardsIntl";
import {
  PREMIUM_PART_COUNTS_EN, assembleDeepIntl, assembleMatchIntl, assembleNewYearIntl, generateDeepPartIntl, generateDeepTeaserIntl, generateMatchPartIntl,
  generateMatchTeaserIntl, generateNewYearPartIntl, generateNewYearTeaserIntl,
} from "@/lib/ai/generatePremiumIntl";
import { cleanUserTextEn } from "@/lib/ai/prompts/intl/followup";
import { buildMatchFactsIntl, type MatchFactsEn } from "@/lib/ai/prompts/intl/match";
import { buildNewYearFactsIntl, type NewYearFactsEn } from "@/lib/ai/prompts/intl/newyear";
import type { TarotContextIntl } from "@/lib/ai/prompts/intl/tarot";
import { resolveTopic } from "@/lib/ai/prompts/tarot";
import type { GenerationHooks, ReadingProvider } from "@/lib/ai/provider";
import {
  DeepPartAIntlSchema, DeepPartBIntlSchema, MatchPartAIntlSchema, MatchPartBIntlSchema, NewYearPartAIntlSchema, NewYearPartBIntlSchema, NewYearPartCIntlSchema,
} from "@/lib/ai/schemasIntl";
import { errorResponse, type Gate } from "@/lib/api/http";
import { CUSTOM_TOPIC_ID, type BirthInput, type TarotInputData } from "@/lib/api/inputs";
import { placeLabelEn, profileIdsOf } from "@/lib/api/readingsIntl";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { premiumChapter } from "@/lib/readings/chapters";
import type { ServerChapter } from "@/lib/readings/store";
import { checkSajuForm, todayInKorea } from "@/lib/sajuForm";
import type { ChapterContext } from "@/lib/security/chapterToken";
import { openDraw } from "@/lib/security/drawToken";
import { DeepTarotBody, DeepTarotReadingBody, type DeepTarotBodyData } from "./inputs";
import { MatchBodyIntl, MatchReadingBodyIntl, NewYearBodyIntl, NewYearReadingBodyIntl } from "./inputsIntl";
import { sealPartner } from "./partnerSeal";
import type { PremiumId } from "./products";

export { MatchChapterBodyIntl } from "./inputsIntl";
export { profileIdsOf };

/**
 * The English premium readings per product (plan 2026-12-07 tasks 6.12a, 6.12b): ./adapters.ts for English, with 5.1's bodies
 * (births abroad), the charts through toSajuInputIntl (5.2), the English facts and generators (6.5-6.7), and the chapter
 * signed `locale: "en"`. The ten-card deep tarot reads the Korean body (no birth); the English pages send its catalog topic,
 * chips and note, so a typed topic (`topicId: "custom"`) is refused. Errors answer by code (design 7.3). Loaded by
 * ./routesIntl.ts and the 궁합 chapter route's English branch only.
 */
export interface AdapterIntl<B, C> {
  id: PremiumId;
  teaserBody: z.ZodType<B>;
  readingBody: z.ZodType<B & { unlock: { method: "paid" | "owner" }; resume?: string }>;
  /** every string the user wrote, the partner's label included */
  crisisTexts(body: B): Array<string | undefined>;
  context(body: B, gate: Gate): Promise<C | Response>;
  teaser(provider: ReadingProvider, ctx: C, hooks?: GenerationHooks): Promise<unknown>;
  /** the part after `done` (exactly one validated generation) */
  part(provider: ReadingProvider, ctx: C, done: readonly unknown[], hooks?: GenerationHooks): Promise<unknown>;
  assemble(ctx: C, parts: readonly unknown[]): unknown;
  /** parts from a resume token this deploy can continue: fewer than all, each an English part of its place (./run.ts partsFit) */
  partsFit(parts: readonly unknown[]): boolean;
  chapterContext(body: B, ctx: C, secret: string, chapterId: string): ChapterContext | Promise<ChapterContext>;
  chapter(body: B, ctx: C, response: { reading: unknown; chapterToken: string }, now: number): ServerChapter;
}

const fitsWith = (schemas: readonly z.ZodType[]) => (parts: readonly unknown[]) =>
  parts.length < schemas.length && parts.every((part, i) => schemas[i]?.safeParse(part).success === true);

/** The chart the server computes from a birth, home or abroad, or the 400 naming its field (`me.date`, `birth.time`, …). */
function chartOfIntl(birth: BirthInput, field: string, now: number): SajuChart | Response {
  const checked = checkSajuForm(birth, todayInKorea(new Date(now)), toSajuInputIntl);
  return "error" in checked ? errorResponse("BAD_REQUEST", { field: `${field}.${checked.error.field}` }) : checked.chart;
}

// ---- the ten-card deep tarot ----

const deepInputEn = (b: DeepTarotBodyData): Omit<TarotInputData, "history"> => {
  const { topicText: _typed, ...input } = b.input;
  return input;
};

export const DEEP_ADAPTER_EN: AdapterIntl<DeepTarotBodyData, TarotContextIntl> = {
  id: "tarot-deep",
  teaserBody: DeepTarotBody,
  readingBody: DeepTarotReadingBody,
  crisisTexts: ({ input: i }) => [i.question, i.note, i.topicText, i.whoText, i.whenText, ...i.conditions.flatMap((c) => [c.label, c.value])],
  async context(b, gate) {
    const draw = await openDraw(b.drawToken, gate.secret, gate.now);
    if (!draw || draw.templateId !== "deep-tarot") return errorResponse("BAD_TOKEN", { token: "draw" });
    const input = deepInputEn(b);
    if (input.topicId === "daily" || input.topicId === CUSTOM_TOPIC_ID || !resolveTopic("deep-tarot", input.topicId, input.whoId)) return errorResponse("BAD_REQUEST");
    return buildTarotContextEn("deep-tarot", draw.cards, input);
  },
  teaser: async (provider, ctx, hooks) => (await generateDeepTeaserIntl(provider, ctx, hooks)).data,
  part: async (provider, ctx, done, hooks) => (await generateDeepPartIntl(provider, ctx, done.length, done, hooks)).data,
  assemble: assembleDeepIntl,
  partsFit: fitsWith([DeepPartAIntlSchema, DeepPartBIntlSchema].slice(0, PREMIUM_PART_COUNTS_EN["tarot-deep"])),
  chapterContext: (b, ctx) => ({ kind: "tarot-deep", input: deepInputEn(b), cards: ctx.cards.map((c) => [c.cardId, c.orientation]), locale: "en" }),
  chapter: (b, ctx, response, now) =>
    premiumChapter("tarot-deep", {
      question: ctx.question,
      conditions: b.input.conditions.map(({ label, value }) => ({ label, value })),
      note: (b.input.note ?? "").trim(),
      cards: ctx.cards.map(({ position, cardId, orientation }) => ({ position, cardId, orientation })),
      ...(b.input.deck ? { deck: b.input.deck } : {}),
    }, response, now),
};

// ---- the compatibility reading ----

type MatchBodyEn = z.infer<typeof MatchBodyIntl>;

export const MATCH_ADAPTER_EN: AdapterIntl<MatchBodyEn, MatchFactsEn> = {
  id: "match",
  teaserBody: MatchBodyIntl,
  readingBody: MatchReadingBodyIntl,
  crisisTexts: (b) => [b.concern, b.partner.label],
  async context(b, gate) {
    const me = chartOfIntl(b.me.birth, "me", gate.now);
    if (me instanceof Response) return me;
    const partner = chartOfIntl(b.partner.birth, "partner", gate.now);
    if (partner instanceof Response) return partner;
    return buildMatchFactsIntl(me, partner, {
      relation: b.relation,
      label: cleanUserTextEn(b.partner.label ?? ""),
      concern: cleanUserTextEn(b.concern ?? ""),
      meProfile: profileIdsOf(b.me),
    }, gate.now, { placeLabel: placeLabelEn(b.me.birth.placeId) });
  },
  teaser: async (provider, facts, hooks) => (await generateMatchTeaserIntl(provider, facts, hooks)).data,
  part: async (provider, facts, done, hooks) => (await generateMatchPartIntl(provider, facts, done.length, done, hooks)).data,
  assemble: assembleMatchIntl,
  partsFit: fitsWith([MatchPartAIntlSchema, MatchPartBIntlSchema].slice(0, PREMIUM_PART_COUNTS_EN.match)),
  async chapterContext(b, facts, secret, chapterId) {
    const profile = profileIdsOf(b.me);
    return {
      kind: "match",
      me: { birth: b.me.birth, ...(profile ? { profile } : {}) },
      // Sealed: the device keeps it for follow-ups, our servers never keep it (owner 2026-10-16), as in Korean.
      partner: { sealed: await sealPartner(b.partner.birth, secret, chapterId), ...(facts.label ? { label: facts.label } : {}) },
      relation: b.relation,
      ...(facts.concern ? { concern: facts.concern } : {}),
      locale: "en",
    };
  },
  // The account's copy, as Korean: never the partner's birth or chart, and no chapter token (it carries the partner, sealed).
  chapter(b, facts, response, now) {
    const profile = profileIdsOf(b.me);
    return premiumChapter("match", {
      relation: b.relation,
      ...(facts.label ? { partnerLabel: facts.label } : {}),
      me: { birth: b.me.birth, ...(profile ? { profile } : {}) },
      ...(facts.concern ? { concern: facts.concern } : {}),
    }, { ...response, chapterToken: "" }, now);
  },
};

// ---- the 2027 reading ----

type NewYearBodyEn = z.infer<typeof NewYearBodyIntl>;

export const NEWYEAR_ADAPTER_EN: AdapterIntl<NewYearBodyEn, NewYearFactsEn> = {
  id: "newyear-2027",
  teaserBody: NewYearBodyIntl,
  readingBody: NewYearReadingBodyIntl,
  crisisTexts: () => [], // chips only, no free text
  async context(b, gate) {
    const chart = chartOfIntl(b.birth, "birth", gate.now);
    if (chart instanceof Response) return chart;
    return buildNewYearFactsIntl(chart, profileIdsOf(b), { placeLabel: placeLabelEn(b.birth.placeId) });
  },
  teaser: async (provider, facts, hooks) => (await generateNewYearTeaserIntl(provider, facts, hooks)).data,
  part: async (provider, facts, done, hooks) => (await generateNewYearPartIntl(provider, facts, done.length, done, hooks)).data,
  assemble: assembleNewYearIntl,
  partsFit: fitsWith([NewYearPartAIntlSchema, NewYearPartBIntlSchema, NewYearPartCIntlSchema].slice(0, PREMIUM_PART_COUNTS_EN["newyear-2027"])),
  chapterContext(b) {
    const profile = profileIdsOf(b);
    return { kind: "newyear-2027", birth: b.birth, ...(profile ? { profile } : {}), locale: "en" };
  },
  chapter(b, _facts, response, now) {
    const title = (response.reading as { title?: string } | null)?.title ?? "";
    const context = { ...(b.loveStatus ? { loveStatus: b.loveStatus } : {}), ...(b.workStatus ? { workStatus: b.workStatus } : {}) };
    return premiumChapter("newyear-2027", { birth: b.birth, title, ...(Object.keys(context).length ? { context } : {}) }, response, now);
  },
};
