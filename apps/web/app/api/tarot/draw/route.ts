import { errorResponse, json, readJson } from "@/lib/api/http";
import { DrawBody, OwnDrawBody } from "@/lib/api/inputs";
import { SITE } from "@/lib/config";
import { issueDraw, issueOwnDraw } from "@/lib/security/drawToken";
import { signingSecret } from "@/lib/security/sign";

/**
 * POST {templateId, picks, keep?} → {cards, drawToken}. The server shuffles and fixes the cards; the
 * client only reports which face-down positions were tapped. No generation, no quota. `keep` (이어 읽기, spec 2026-11-26
 * beyond trend §3): /now's card in the first position of a standard three-card spread, the picks dealing the other two;
 * refused while SITE.features.beyond.carry is off.
 * POST {templateId, own} (내 카드로 보기): every card as drawn from the visitor's own deck, signed the same way; refused
 * while SITE.features.ownCards is off.
 */
export async function POST(request: Request): Promise<Response> {
  const secret = signingSecret();
  if (!secret) return errorResponse("AI_UNAVAILABLE");
  const raw = await readJson(request, 2_000);
  if (raw !== null && typeof raw === "object" && "own" in raw) {
    const said = OwnDrawBody.safeParse(raw);
    if (!said.success || !SITE.features.ownCards) return errorResponse("BAD_REQUEST");
    try {
      return dealt(await issueOwnDraw(said.data.templateId, said.data.own, secret, Date.now()));
    } catch {
      return errorResponse("BAD_REQUEST"); // a wrong count, a card twice, or one the deck does not know
    }
  }
  const body = DrawBody.safeParse(raw);
  if (!body.success) return errorResponse("BAD_REQUEST");
  const { templateId, picks, keep } = body.data;
  if (keep && !SITE.features.beyond.carry) return errorResponse("BAD_REQUEST");
  try {
    return dealt(await issueDraw(templateId, picks, secret, Date.now(), keep));
  } catch {
    return errorResponse("BAD_REQUEST"); // picks the template cannot take, or a card it cannot keep
  }
}

const dealt = ({ cards, drawToken }: Awaited<ReturnType<typeof issueDraw>>): Response =>
  json({ cards: cards.map(({ position, cardId, orientation }) => ({ position, cardId, orientation })), drawToken });
