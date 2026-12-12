import { generateSajuReading, generateSajuTopicReading } from "@/lib/ai/generate";
import { bodyLocale } from "@/lib/api/bodyLocale";
import { fullReadingLimit, openGate } from "@/lib/api/http";
import { SAJU_BODY_MAX_BYTES, sajuRequest } from "@/lib/api/sajuRequest";
import { respondGeneration } from "@/lib/api/stream";
import { planUnlock, settlementFor } from "@/lib/api/unlock";
import { sajuChapter } from "@/lib/readings/chapters";
import { issueChapter, type ChapterContext } from "@/lib/security/chapterToken";

/**
 * POST {birth, topic?, loveStatus?, workStatus?, unlock?, display?} → {reading, chapterToken, readingId?}:
 * the full saju reading, 전체 흐름 or the 운 asked for (saju-topics spec §7.1). One payment opens one
 * reading of the topic asked for now (P4 product `saju`).
 * - No free opening (owner 2026-10-14): without `unlock` it is 402 PAYMENT_REQUIRED (lib/api/unlock.ts).
 * - paid: the purchase reserved, then saved and spent before the client sees it, given back on
 *   failure (spec 5.4). The signup gift opens tarot only: `free` is refused here (lib/api/unlock.ts).
 * Streams NDJSON progress with `Accept: application/x-ndjson`.
 * - `locale: "en"` (plan 2026-12-07 task 6.11): the English reading (lib/api/readingsIntl.ts, loaded only then).
 */
export async function POST(request: Request): Promise<Response> {
  const gate = await openGate(request);
  if (gate instanceof Response) return gate;
  const limited = await fullReadingLimit(request, gate);
  if (limited) return limited;
  if ((await bodyLocale(request, SAJU_BODY_MAX_BYTES)) === "en") return (await import("@/lib/api/readingsIntl")).sajuReadingIntl(request, gate);
  const parsed = await sajuRequest(request, gate);
  if (parsed instanceof Response) return parsed;
  const plan = await planUnlock(request, gate, "saju", parsed.body.unlock?.method);
  if (plan instanceof Response) return plan;
  const { birth, loveStatus, workStatus, display } = parsed.body;
  // What the chapter token and the account copy carry: 전체 흐름's status labels, or the topic. Its follow-ups are paid
  // for only when the reading was (real keys; not the owner pass or test keys).
  const paid = plan.paidCost ? { paid: true as const } : {};
  const ctx: ChapterContext =
    parsed.topic === "overall" ? { kind: "saju", birth, profile: parsed.profile, ...paid } : { kind: "saju", birth, topic: parsed.topic, ...paid };
  const copy =
    parsed.topic === "overall"
      ? { birth, context: { loveStatus, workStatus }, display }
      : { birth, context: {}, topic: parsed.topic, display };

  return respondGeneration(
    request,
    async (hooks) => {
      const reading =
        parsed.topic === "overall"
          ? (await generateSajuReading(gate.provider, parsed.facts, hooks)).data
          : (await generateSajuTopicReading(gate.provider, parsed.facts, hooks)).data;
      const chapterToken = await issueChapter(ctx, reading, [], gate.secret, gate.now);
      return { body: { reading, chapterToken }, cookies: [] };
    },
    {
      gate,
      spend: plan.spend,
      paidCost: plan.paidCost,
      settle: settlementFor(plan, (body) => sajuChapter(copy, body as { reading: unknown; chapterToken: string }, gate.now), gate.now),
    },
  );
}
