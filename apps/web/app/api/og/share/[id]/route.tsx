import { ImageResponse } from "next/og";
import { clientKey } from "@/lib/api/http";
import { accountDb } from "@/lib/db";
import { SHARE_OG, shareOgImage, shareOgText } from "@/lib/og/cardsImage";
import { ogFonts } from "@/lib/og/googleFont";
import { rateLimit } from "@/lib/security/rateLimit";
import { nowShareOgDataEn } from "@/lib/share/now.en";
import { shareOgImageEn, shareOgTextEn } from "@/lib/share/nowImage.en";
import { shareOgData, withInlineFaces } from "@/lib/share/og";
import { findShare } from "@/lib/share/store";
import { liveBondsShare } from "@/lib/bonds/share";

/**
 * GET → the 1200×630 link preview of a shared reading; 404 once it is no longer shared. Every request
 * counts against the per-network limit the bonds share images use (BOND_VIEW_LIMITER).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!(await rateLimit("BOND_VIEW_LIMITER", clientKey(request)))) return new Response("Too many requests", { status: 429 });
  const db = accountDb();
  const share = db ? await findShare(db, (await params).id) : null;
  if (!share) return new Response("Not found", { status: 404 });
  const live = share.payload.kind === "bonds" || share.payload.kind === "bond" ? await liveBondsShare(share.payload) : null;
  if ((share.payload.kind === "bonds" || share.payload.kind === "bond") && !live) return new Response("Not found", { status: 404 });
  // An English 지금의 한 장 (plan 2026-12-02 6.2) is drawn in English (lib/share/nowImage.en.tsx); every other share as before.
  const english = share.payload.kind === "now" && share.payload.locale === "en" ? share.payload : null;
  const origin = new URL(request.url).origin;
  const data = await withInlineFaces(english ? nowShareOgDataEn(english, origin) : shareOgData(share.payload, origin, live));
  const text = english ? shareOgTextEn(data) : shareOgText(data);
  return new ImageResponse(english ? shareOgImageEn(data) : shareOgImage(data), {
    ...SHARE_OG,
    fonts: await ogFonts(text.serif, text.sans),
    // A share only changes by being stopped; for an hour after that a cached preview can still show it: the card
    // names, and for saju its first line (the glance's 올해 or the first sentence), for 오늘의 한 장 its summary.
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
