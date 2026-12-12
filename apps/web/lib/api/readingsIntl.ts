import "server-only";
import { PREMIUM_TEMPLATES } from "@starlog/core";
import { buildTarotContextEn } from "@/lib/ai/cardsIntl";
import { generateSajuReadingIntl, generateTarotReadingIntl } from "@/lib/ai/generateIntl";
import { LOVE_STATUS_EN, WORK_STATUS_EN, buildSajuFactsIntl, type SajuProfileIntl } from "@/lib/ai/prompts/intl/saju";
import { resolveTopic } from "@/lib/ai/prompts/tarot";
import { INTL_PLACES, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { sajuChapter, tarotChapter } from "@/lib/readings/chapters";
import { checkSajuForm, todayInKorea } from "@/lib/sajuForm";
import { issueChapter, type ChapterContext } from "@/lib/security/chapterToken";
import { openDraw } from "@/lib/security/drawToken";
import { crisisCheckIntl, crisisResponseIntl } from "./crisisIntl";
import { errorResponse, readJson, type Gate } from "./http";
import { CUSTOM_TOPIC_ID, SajuBody, TarotBody, type BirthInput } from "./inputs";
import { BirthBodyIntl } from "./inputsIntl";
import { SAJU_BODY_MAX_BYTES } from "./sajuRequest";
import { respondGeneration } from "./stream";
import { TAROT_BODY_MAX_BYTES } from "./tarotRequest";
import { planUnlock, settlementFor } from "./unlock";

/**
 * The English branch of the tarot and saju reading routes (plan 2026-12-07 task 6.11, design 6.1, 7.1, 7.2), loaded by
 * app/api/tarot/reading/route.ts and app/api/saju/reading/route.ts only for a body with `locale: "en"` (lib/api/bodyLocale.ts):
 * - the body: the tarot body as Korean reads it (the English pages send the catalog topic, its chips and the note; a typed topic
 *   is not offered, so `topicId: "custom"` is refused), the saju body with lib/api/inputsIntl.ts BirthBodyIntl (a birth abroad);
 * - the English crisis check (crisisIntl.ts) on every text, the same tier rule as Korean, before anything is held;
 * - a purchase or the owner pass only: an English reading opens with a lot of an English order (planUnlock's `locale`, task 2.9),
 *   so the signup gift, a Korean gift, never opens one (402 NO_CREDIT), and 오픈 기념 무료 is Korean (402 PAYMENT_REQUIRED);
 *   whether it was really paid for follows the lot's payment (task 2.10, in planUnlock);
 * - the English generator, with the meaning judge (`paid`), on every reading of this paid product, the owner pass and a
 *   test-mode purchase included, so what the owner and the review account read is what a buyer reads;
 * - the chapter signed `locale: "en"` and `paid` (always a boolean, so the follow-up route's fallback for older tokens never
 *   applies), the account's copy saved as English (lib/readings/store.ts).
 * The saju side writes 전체 흐름 only (no English topic reading): a topic is 400 `field: "topic"`, as a Korean topic is while
 * the topics are closed. Errors answer by code; English screens never show the Korean `message` (design 7.3).
 * A teaser's seal (감질맛) is not read: the English teaser is not wired here, and a Korean one would put Korean text in.
 */

/** The English label of a birthplace, for the prompt (never the engine's place name, which can be Korean). */
export const placeLabelEn = (placeId: string) => INTL_PLACES.find((place) => place.id === placeId)?.label;

/** The status chips' ids as the English facts read them, or undefined when none was given. */
export function profileIdsOf(body: { loveStatus?: string; workStatus?: string }): SajuProfileIntl | undefined {
  const profile = { ...(body.loveStatus ? { loveStatus: body.loveStatus } : {}), ...(body.workStatus ? { workStatus: body.workStatus } : {}) };
  return Object.keys(profile).length ? profile : undefined;
}

/** An English reading opens with a purchase or the owner pass; anything else is refused before an account is asked. */
// No free English reading (the signup gift and 오픈 기념 무료 are Korean): `free` is NO_CREDIT before any free limit is asked (review N2).
const openingRefused = (method: string | undefined) =>
  method === undefined || method === "opening" ? errorResponse("PAYMENT_REQUIRED") : method === "free" ? errorResponse("NO_CREDIT") : null;

export async function tarotReadingIntl(request: Request, gate: Gate): Promise<Response> {
  const body = TarotBody.safeParse(await readJson(request, TAROT_BODY_MAX_BYTES));
  if (!body.success) return errorResponse("BAD_REQUEST");
  const draw = await openDraw(body.data.drawToken, gate.secret, gate.now);
  if (!draw || draw.templateId === "daily" || (PREMIUM_TEMPLATES as readonly string[]).includes(draw.templateId)) return errorResponse("BAD_TOKEN");
  const { history: _history, topicText: _topicText, ...input } = body.data.input;
  if (input.topicId === CUSTOM_TOPIC_ID || !resolveTopic(draw.templateId, input.topicId, input.whoId)) return errorResponse("BAD_REQUEST");
  const raw = body.data.input;
  const crisis = crisisCheckIntl(
    "tarot", "en", raw.question, raw.note, raw.topicText, raw.whoText, raw.whenText, ...raw.conditions.flatMap((c) => [c.label, c.value]),
  );
  if (crisis.refusal) return crisis.refusal;
  const method = body.data.unlock?.method;
  const refused = openingRefused(method);
  if (refused) return refused;
  const plan = await planUnlock(request, gate, "tarot", method, "en");
  if (plan instanceof Response) return plan;
  const ctx = buildTarotContextEn(draw.templateId, draw.cards, input);

  return respondGeneration(
    request,
    async (hooks) => {
      const reading = (await generateTarotReadingIntl(gate.provider, ctx, { ...hooks, paid: true })).data;
      const chapterCtx: ChapterContext = {
        kind: "tarot", templateId: draw.templateId, input, cards: draw.cards.map((c) => [c.cardId, c.orientation]), paid: plan.paidCost, locale: "en",
      };
      const chapterToken = await issueChapter(chapterCtx, reading, [], gate.secret, gate.now);
      return { body: { reading, chapterToken }, cookies: [] };
    },
    {
      gate,
      spend: plan.spend,
      paidCost: plan.paidCost,
      care: crisis.care,
      // The account's copy names the positions in English, as the reading does (ctx.cards).
      settle: settlementFor(plan, (response) => tarotChapter(input, ctx.cards, response as { reading: unknown; chapterToken: string }, gate.now), gate.now),
    },
  );
}

/** SajuBody with a birth abroad (BirthBodyIntl); safeExtend keeps its topic-and-chips rule. */
const SajuBodyIntl = SajuBody.safeExtend({ birth: BirthBodyIntl });

export async function sajuReadingIntl(request: Request, gate: Gate): Promise<Response> {
  const parsed = SajuBodyIntl.safeParse(await readJson(request, SAJU_BODY_MAX_BYTES));
  if (!parsed.success) return errorResponse("BAD_REQUEST");
  const { birth, loveStatus, workStatus, display } = parsed.data;
  if (parsed.data.topic !== "overall") return errorResponse("BAD_REQUEST", { field: "topic" });
  // Chips only, as Korean: their English labels.
  const crisis = crisisResponseIntl("en", loveStatus ? LOVE_STATUS_EN[loveStatus] : undefined, workStatus ? WORK_STATUS_EN[workStatus] : undefined);
  if (crisis) return crisis;
  const checked = checkSajuForm(birth, todayInKorea(new Date(gate.now)), toSajuInputIntl);
  if ("error" in checked) return errorResponse("BAD_REQUEST", { field: checked.error.field });
  const method = parsed.data.unlock?.method;
  const refused = openingRefused(method);
  if (refused) return refused;
  const plan = await planUnlock(request, gate, "saju", method, "en");
  if (plan instanceof Response) return plan;
  const profile = profileIdsOf({ loveStatus, workStatus });
  const facts = buildSajuFactsIntl(checked.chart, gate.now, profile, { placeLabel: placeLabelEn(birth.placeId) });
  const chapterCtx: ChapterContext = { kind: "saju", birth: birth as BirthInput, ...(profile ? { profile } : {}), paid: plan.paidCost, locale: "en" };
  const copy = { birth, context: { loveStatus, workStatus }, display };

  return respondGeneration(
    request,
    async (hooks) => {
      const reading = (await generateSajuReadingIntl(gate.provider, facts, { ...hooks, paid: true })).data;
      const chapterToken = await issueChapter(chapterCtx, reading, [], gate.secret, gate.now);
      return { body: { reading, chapterToken }, cookies: [] };
    },
    {
      gate,
      spend: plan.spend,
      paidCost: plan.paidCost,
      settle: settlementFor(plan, (response) => sajuChapter(copy, response as { reading: unknown; chapterToken: string }, gate.now), gate.now),
    },
  );
}
