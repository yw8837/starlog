import "server-only";
import { openAccount } from "@/lib/account/request";
import { isReviewer } from "@/lib/account/review";
import { sessionCookieName } from "@/lib/account/session";
import { PREMIUM_PART_COUNTS_EN } from "@/lib/ai/generatePremiumIntl";
import { GenerationError } from "@/lib/ai/provider";
import { crisisCheckIntl } from "@/lib/api/crisisIntl";
import { checkServerLimits, errorResponse, readJson, type Gate } from "@/lib/api/http";
import { giveBackPlace, requireMember, takePlace } from "@/lib/api/member";
import { respondGeneration } from "@/lib/api/stream";
import { checkBot } from "@/lib/api/turnstile";
import { intlSalesOpen, paymentsUnbacked } from "@/lib/pay/mode";
import { chapterIdOf, issueChapter } from "@/lib/security/chapterToken";
import { DEEP_ADAPTER_EN, MATCH_ADAPTER_EN, NEWYEAR_ADAPTER_EN, type AdapterIntl } from "./adaptersIntl";
import { premiumOpen } from "./flags";
import { READING_MAX_BYTES, TEASER_MAX_BYTES } from "./inputs";
import { PREMIUM_CHAPTER_TTL_MS, type PremiumId } from "./products";
import { inputHash, sealResume } from "./resume";
import { buyerPreviewLimit, giveBackBuyerPreview } from "./routes";
import { planPremiumUnlock, premiumSettlement, unusedBuyer } from "./unlock";

/**
 * The English premium preview and reading (plan 2026-12-07 tasks 6.12a, 6.12b), loaded by ./routes.ts only for a body with
 * `locale: "en"` (lib/api/bodyLocale.ts). Each is the Korean route step for step, with:
 * - the English body, crisis check and adapter (./adaptersIntl.ts: births abroad, the English facts and generators);
 * - an English buyer's preview counting English purchases only (unusedBuyer `en`);
 * - a reading opened by a lot of an English order only, and its paid verdict from the lot's payment (planPremiumUnlock with
 *   `locale: "en"`, tasks 2.9, 2.10), the chapter signed `paid` and `locale: "en"`, the account's copy saved as English;
 * - the resume token bound to the input and to the language (`locale` in the input hash): a token written in one language
 *   never continues in the other (400 BAD_TOKEN `token: "resume"`), and its parts must be English parts to continue.
 * The preview opens on the Korean rule (premiumOpen, the STARLOG_PREMIUM flag and the product's window) and, as well, only
 * while English sales are open for the caller (intlOpenFor below; 409 NOT_AVAILABLE before anything is generated or counted),
 * unless the caller holds an unopened English purchase of the product (the buyer), who is never refused for closed sales.
 */

/** The input a resume token is bound to: the body less unlock and resume, and its language. */
const inputOf = <B extends { unlock: unknown; resume?: string }>(body: B) => {
  const { unlock: _unlock, resume: _resume, ...input } = body;
  return { ...input, locale: "en" as const };
};

/**
 * English sales are open for this caller, judged as the orders API judges an English order (app/api/pay/orders/route.ts:
 * intlSalesOpen with the owner pass or the review account under `owner`). Closed for the owner too: answered without D1.
 */
async function intlOpenFor(request: Request, gate: Gate): Promise<boolean> {
  if (!intlSalesOpen(process.env, true)) return false;
  if (gate.owner) return true;
  const ctx = await openAccount(request, gate.now);
  const reviewer = !(ctx instanceof Response) && (await isReviewer(ctx.session?.user ?? null, ctx.accountSecret));
  return intlSalesOpen(process.env, reviewer);
}

async function teaserWith<B, C>(adapter: AdapterIntl<B, C>, request: Request, gate: Gate): Promise<Response> {
  const parsed = adapter.teaserBody.safeParse(await readJson(request, TEASER_MAX_BYTES));
  if (!parsed.success) return errorResponse("BAD_REQUEST");
  const crisis = crisisCheckIntl(`premium:${adapter.id}`, "en", ...adapter.crisisTexts(parsed.data));
  if (crisis.refusal) return crisis.refusal;
  const member = await requireMember(request, gate.secret, gate.now, "teaser");
  if (member instanceof Response) return member;
  // The bot check first, as in the Korean preview (lib/premium/routes.ts; review N4).
  const bot = await checkBot(request, gate);
  if (bot) return bot;
  // An unopened English purchase that opens this product (a set's lot included; a Korean one never counts): the Korean
  // preview's buyer (unusedBuyer, here in English).
  const buyer = gate.cookies[sessionCookieName()] && !paymentsUnbacked() ? await unusedBuyer(request, gate.now, adapter.id, "en") : null;
  // Coordinator decisions 2026-12-12: an English preview also needs English sales open for the caller (no AI call otherwise),
  // except for a buyer, who is never kept from what they bought (a pause included), as in Korean. The Korean rule is unchanged.
  if (!buyer && !(await intlOpenFor(request, gate))) return errorResponse("NOT_AVAILABLE");
  if (!buyer && !premiumOpen(adapter.id, gate.owner, gate.now)) return errorResponse("NOT_AVAILABLE");
  const ctx = await adapter.context(parsed.data, gate);
  if (ctx instanceof Response) return ctx;
  if (buyer) {
    const limited = await buyerPreviewLimit(gate, buyer, adapter.id);
    if (limited) return limited;
  }
  const limited = buyer ? null : await checkServerLimits(gate, "teaser");
  if (limited) return limited;
  const place = buyer ? null : await takePlace(gate, member, "teaser");
  if (place instanceof Response) return place;
  return respondGeneration(request, async (hooks) => {
    try {
      const preview = await adapter.teaser(gate.provider, ctx, hooks);
      return { body: { preview }, cookies: [] };
    } catch (error) {
      const refused = error instanceof GenerationError && error.code === "REFUSED";
      if (buyer && !hooks.signal?.aborted && !refused) await giveBackBuyerPreview(gate, buyer, adapter.id);
      throw error;
    }
  }, { gate, care: crisis.care, giveBack: () => giveBackPlace(place), ...(buyer ? { paidCost: true } : { spend: "teaser" as const }) });
}

async function readingWith<B, C>(adapter: AdapterIntl<B, C>, request: Request, gate: Gate): Promise<Response> {
  const parsed = adapter.readingBody.safeParse(await readJson(request, READING_MAX_BYTES));
  if (!parsed.success) return errorResponse("BAD_REQUEST");
  const body = parsed.data;
  const crisis = crisisCheckIntl(`premium:${adapter.id}`, "en", ...adapter.crisisTexts(body));
  if (crisis.refusal) return crisis.refusal;
  const ctx = await adapter.context(body, gate);
  if (ctx instanceof Response) return ctx;
  const hash = await inputHash(adapter.id, inputOf(body), gate.secret);
  const plan = await planPremiumUnlock(request, gate, adapter.id, body.unlock.method, { resume: body.resume, hash }, { locale: "en", partsFit: adapter.partsFit });
  if (plan instanceof Response) return plan;
  const written = plan.resume?.parts ?? [];
  const of = PREMIUM_PART_COUNTS_EN[adapter.id];

  return respondGeneration(
    request,
    async (hooks) => {
      const parts = [...written, await adapter.part(gate.provider, ctx, written, hooks)];
      console.info(JSON.stringify({ evt: "premium.part", product: adapter.id, part: written.length, of, locale: "en" }));
      if (parts.length < of) {
        const next = await sealResume({ product: adapter.id, subject: plan.subject, inputHash: hash, unlockId: plan.unlockId, parts }, gate.secret, gate.now);
        return { body: { status: "continue", resume: next, done: parts.length, of }, cookies: [] };
      }
      const reading = adapter.assemble(ctx, parts);
      // Who paid is signed into the chapter: its follow-ups are paid for only when the reading was (task 2.10's verdict).
      const exp = gate.now + PREMIUM_CHAPTER_TTL_MS;
      const chapterCtx = { ...(await adapter.chapterContext(body, ctx, gate.secret, await chapterIdOf(reading, exp))), paid: plan.paidCost };
      const chapterToken = await issueChapter(chapterCtx, reading, [], gate.secret, gate.now, exp);
      return { body: { status: "done", reading, chapterToken }, cookies: [] };
    },
    {
      gate,
      spend: plan.spend,
      paidCost: plan.paidCost,
      care: crisis.care,
      settle: premiumSettlement(plan, (response) => adapter.chapter(body, ctx, response as { reading: unknown; chapterToken: string }, gate.now), gate.now),
    },
  );
}

/** POST /api/premium/<id>/teaser with `locale: "en"`. */
export function premiumTeaserIntl(id: PremiumId, request: Request, gate: Gate): Promise<Response> {
  if (id === "tarot-deep") return teaserWith(DEEP_ADAPTER_EN, request, gate);
  if (id === "match") return teaserWith(MATCH_ADAPTER_EN, request, gate);
  return teaserWith(NEWYEAR_ADAPTER_EN, request, gate);
}

/** POST /api/premium/<id>/reading with `locale: "en"`. */
export function premiumReadingIntl(id: PremiumId, request: Request, gate: Gate): Promise<Response> {
  if (id === "tarot-deep") return readingWith(DEEP_ADAPTER_EN, request, gate);
  if (id === "match") return readingWith(MATCH_ADAPTER_EN, request, gate);
  return readingWith(NEWYEAR_ADAPTER_EN, request, gate);
}
