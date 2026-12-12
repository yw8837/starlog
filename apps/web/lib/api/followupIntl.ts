import "server-only";
import { TEMPLATES, type DrawnCard, type Orientation, type SajuChart, type TemplateId } from "@starlog/core";
import { buildTarotContextEn } from "@/lib/ai/cardsIntl";
import { generateSajuFollowUpIntl, generateTarotFollowUpIntl } from "@/lib/ai/generateIntl";
import { generatePremiumFollowUpIntl, type PremiumIntl } from "@/lib/ai/generatePremiumIntl";
import type { FollowUpTurnIntl } from "@/lib/ai/prompts/intl/followup";
import { buildMatchFactsIntl } from "@/lib/ai/prompts/intl/match";
import { buildNewYearFactsIntl } from "@/lib/ai/prompts/intl/newyear";
import { buildSajuFactsIntl } from "@/lib/ai/prompts/intl/saju";
import type { GenerationHooks, ReadingProvider } from "@/lib/ai/provider";
import type { FollowUpAnswer } from "@/lib/ai/schemas";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { openPartner } from "@/lib/premium/partnerSeal";
import { PREMIUM_CHAPTER_TTL_MS } from "@/lib/premium/products";
import { checkSajuForm, todayInKorea } from "@/lib/sajuForm";
import type { ChapterContext } from "@/lib/security/chapterToken";
import { errorResponse, type Gate } from "./http";
import type { BirthInput } from "./inputs";
import { placeLabelEn } from "./readingsIntl";

export { crisisCareIntl, crisisCheckIntl } from "./crisisIntl";

/**
 * The follow-up of an English chapter (plan 2026-12-07 task 6.13, design 6.1): app/api/followup/route.ts loads this only for a
 * chapter signed `locale: "en"`, and asks it for the crisis check (crisisCheckIntl on the question, crisisCareIntl on the
 * chapter's own words) and for the generator: the tarot and saju follow-ups (lib/ai/generateIntl.ts) and the premium one
 * (lib/ai/generatePremiumIntl.ts, with the meaning judge), each from the facts the reading was written from, the charts
 * through toSajuInputIntl (births abroad). Everything that can fail on input answers before a stream starts: 400 BAD_TOKEN, by
 * code (an English screen shows no Korean message, design 7.3), as the Korean route does for a reading that no longer reads.
 */

export type GenerateFollowUp = (
  provider: ReadingProvider, reading: unknown, turns: readonly FollowUpTurnIntl[], question: string, hooks?: GenerationHooks,
) => Promise<FollowUpAnswer>;

const drawnOf = (templateId: TemplateId, cards: ReadonlyArray<[string, Orientation]>): DrawnCard[] =>
  cards.map(([cardId, orientation], slot) => ({ cardId, orientation, slot, position: TEMPLATES[templateId].positions[slot]! }));

function chartOf(birth: BirthInput, at: number): SajuChart | null {
  const checked = checkSajuForm(birth, todayInKorea(new Date(at)), toSajuInputIntl);
  return "error" in checked ? null : checked.chart;
}

/** The English follow-up's generator for `ctx`, or 400 BAD_TOKEN. `chapter`: its id (the 궁합 seal's binding) and expiry. */
export async function prepareFollowUpIntl(ctx: ChapterContext, gate: Gate, chapter: { id: string; exp: number }): Promise<GenerateFollowUp | Response> {
  if (ctx.kind === "tarot") {
    const tarot = buildTarotContextEn(ctx.templateId, drawnOf(ctx.templateId, ctx.cards), ctx.input);
    return async (provider, reading, turns, question, hooks) => (await generateTarotFollowUpIntl(provider, tarot, reading, turns, question, hooks)).data;
  }
  if (ctx.kind === "saju") {
    // No English topic reading is written (lib/api/readingsIntl.ts), so no English chapter carries a topic.
    const chart = ctx.topic ? null : chartOf(ctx.birth, gate.now);
    if (!chart) return errorResponse("BAD_TOKEN");
    const facts = buildSajuFactsIntl(chart, gate.now, ctx.profile, { placeLabel: placeLabelEn(ctx.birth.placeId) });
    return async (provider, reading, turns, question, hooks) => (await generateSajuFollowUpIntl(provider, facts, reading, turns, question, hooks)).data;
  }
  // The facts as of the reading (a premium token lives 30 days from it), as the Korean premium follow-up reads them.
  const writtenAt = chapter.exp - PREMIUM_CHAPTER_TTL_MS;
  let product: PremiumIntl;
  if (ctx.kind === "tarot-deep") {
    product = { kind: "tarot-deep", ctx: buildTarotContextEn("deep-tarot", drawnOf("deep-tarot", ctx.cards), ctx.input) };
  } else if (ctx.kind === "match") {
    // The partner travels sealed in the device's token only (owner 2026-10-16): a token without it is no follow-up.
    const partnerBirth = await openPartner((ctx.partner as { sealed?: unknown }).sealed, gate.secret, chapter.id);
    const me = chartOf(ctx.me.birth, writtenAt);
    const partner = partnerBirth ? chartOf(partnerBirth, writtenAt) : null;
    if (!me || !partner) return errorResponse("BAD_TOKEN");
    product = {
      kind: "match",
      facts: buildMatchFactsIntl(me, partner, { relation: ctx.relation, label: ctx.partner.label ?? "", concern: ctx.concern ?? "", meProfile: ctx.me.profile }, writtenAt, {
        placeLabel: placeLabelEn(ctx.me.birth.placeId),
      }),
    };
  } else {
    const chart = chartOf(ctx.birth, writtenAt);
    if (!chart) return errorResponse("BAD_TOKEN");
    product = { kind: "newyear-2027", facts: buildNewYearFactsIntl(chart, ctx.profile, { placeLabel: placeLabelEn(ctx.birth.placeId) }) };
  }
  return async (provider, reading, turns, question, hooks) => (await generatePremiumFollowUpIntl(provider, product, reading, turns, question, hooks)).data;
}
