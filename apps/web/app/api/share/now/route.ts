import { sameOrigin } from "@/lib/account/request";
import { clientKey, errorResponse, json, readJson } from "@/lib/api/http";
import { accountDb } from "@/lib/db";
import { enPublicPath } from "@/lib/i18n/enHost";
import { routedLocales } from "@/lib/i18n/locales";
import { rateLimit } from "@/lib/security/rateLimit";
import { nowSharePreviewEn } from "@/lib/share/now.en";
import { buildNowSharePayload } from "@/lib/share/payload";
import { sharePreview } from "@/lib/share/preview";
import { saveShare } from "@/lib/share/store";

/**
 * 지금의 한 장 공유 (owner 2026-10-23).
 * POST {cardId, orientation, pick, deck, nick?} → {id, path}: the public copy of one 지금의 한 장 draw at /s/<id>
 * (lib/share/payload.ts SharedNow). Only the card, its side, which of its lines and the design are read: the line and
 * why come from the card DB, never from the client, and the worry typed never leaves the device. The same draw is one
 * link for everyone (its key names the card, not the device), so there is nothing to stop and no account owns it.
 * No AI call: the draw is the card DB's own text. The share routes' per-network limit applies. `nick: true`: the page showed
 * 타로로's nickname with it (spec 2026-11-11 6.2 N8), so the share says it too; its own link, the plain one stays as it was.
 * `locale: "en"` (plan 2026-12-02 6.1, R6): drawn on the English page, where English is routed; the English DB's line and
 * why on the design it names, keyed by the locale too, at /en/s/<id> with the English preview. Any other locale, or English where
 * it is not routed: 400. Absent: Korean, exactly as before.
 */

const UNAVAILABLE = "지금은 공유 링크를 만들 수 없어요. 잠시 뒤에 다시 시도해 주세요.";

/**
 * The locale a share body names: undefined when it names none (Korean), "en" when English is routed (routedLocales() minus
 * ko; English is the only one with a 지금의 한 장 DB of its own), null for anything else (400).
 */
function shareLocale(value: unknown): "en" | null | undefined {
  if (value === undefined) return undefined;
  return value === "en" && routedLocales().filter((locale) => locale !== "ko").includes(value) ? value : null;
}

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return errorResponse("FORBIDDEN");
  if (!(await rateLimit("GEN_LIMITER", clientKey(request)))) return errorResponse("RATE_LIMIT");
  const db = accountDb();
  if (!db) return errorResponse("NOT_AVAILABLE", { message: UNAVAILABLE });
  const body = await readJson(request, 1_000);
  const draw = body !== null && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  const locale = draw ? shareLocale(draw.locale) : undefined;
  if (locale === null) return errorResponse("BAD_REQUEST");
  const payload = draw ? buildNowSharePayload({ cardId: draw.cardId, orientation: draw.orientation, pick: draw.pick, deck: draw.deck, nick: draw.nick }, locale) : null;
  if (!payload) return errorResponse("BAD_REQUEST");
  const key = `now:${locale ? `${locale}:` : ""}${payload.deck}:${payload.card.cardId}:${payload.card.orientation}:${String(draw!.pick)}${payload.nick ? ":nick" : ""}`;
  const id = await saveShare(db, key, payload, Date.now(), null);
  // The English share page's own address: bare on the English host (lib/i18n/enHost.ts), under /en otherwise.
  if (locale === "en") return json({ id, path: enPublicPath(`/s/${id}`), preview: nowSharePreviewEn(payload) });
  return json({ id, path: `/s/${id}`, preview: sharePreview(payload) });
}
