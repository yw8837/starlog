import { ImageResponse } from "next/og";
import { SITE } from "@/lib/config";
import { fromCache, toCache } from "@/lib/og/edgeCache";
import { ogFonts } from "@/lib/og/googleFont";
import { PAGE_OG_SIZE, pageOgImage, pageOgText } from "@/lib/og/pageImage";
import { PAGE_OG, isPageOgId } from "@/lib/og/pages";
import { OG_IMAGE } from "@/lib/seoMeta";
import { inline } from "@/lib/share/og";

/**
 * GET → a page's own link preview (1200×630, lib/og/pages.ts): 2027 신년운세, 2027년 나의 키워드 and 무료 만세력. Three fixed
 * pictures: only the page's name is read (any query is ignored), anything else is a 404. Each is kept a day at the edge and in
 * the browser, so a posted link renders once a day per location.
 */

const TTL = 24 * 60 * 60;
/** Drawn without 사주주 (the PNG could not be read): sent briefly and never kept, so the next request tries again. */
const FALLBACK_TTL = 5 * 60;
const ART = "/characters/og/rabbit-hanbok.v2-600.png";

export async function GET(request: Request, { params }: { params: Promise<{ page: string }> }): Promise<Response> {
  const { page } = await params;
  if (!isPageOgId(page)) return new Response("Not found", { status: 404 });
  const key = `${new URL(SITE.url).origin}/api/og/page/${page}`;
  const hit = await fromCache(key);
  if (hit) return hit;

  const { origin } = new URL(request.url);
  const data = { ...PAGE_OG[page], art: await inline(`${origin}${ART}`, fetch), host: new URL(SITE.url).host };
  const text = pageOgText(data);
  const fonts = await ogFonts(text.serif, text.sans);
  // Without its fonts the Korean could come out as empty boxes: the site's shared picture instead, and never kept.
  if (fonts.length === 0) return new Response(null, { status: 302, headers: { Location: `${origin}${OG_IMAGE.url}`, "Cache-Control": "no-store" } });
  const image = new ImageResponse(pageOgImage(data), { ...PAGE_OG_SIZE, fonts });
  if (data.art) return toCache(key, image, TTL);
  const headers = new Headers(image.headers);
  headers.set("Cache-Control", `public, max-age=${FALLBACK_TTL}`);
  return new Response(image.body, { status: image.status, headers });
}
