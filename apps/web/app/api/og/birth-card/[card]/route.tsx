import { ImageResponse } from "next/og";
import { birthCardOgPath, findBirthCard } from "@/lib/birthCard";
import { EN_OG_QUERY, birthCardsIn } from "@/lib/birthCard.en";
import { SITE } from "@/lib/config";
import { enHost } from "@/lib/i18n/enHost";
import { routedLocales } from "@/lib/i18n/locales";
import { BIRTH_CARD_OG, birthCardOgImage, birthCardOgText } from "@/lib/og/birthCardImage";
import { fromCache, toCache } from "@/lib/og/edgeCache";
import { ogFonts } from "@/lib/og/googleFont";
import { inline } from "@/lib/share/og";

/**
 * GET → the 1200×630 link preview of /birth-card/<slug> (나를 닮은 타로 카드): the card's Starlog face, its
 * name and first trait. Only the 22 slugs exist; anything else is a 404 before anything is fetched. The
 * picture depends on the slug alone, so it is kept at the edge for a day under the slug's own address
 * (a query string never makes a new render), except ?lang=en in a build that routes English (plan 2026-12-02
 * Stage 2.3): the English page's preview, the Starlog deck's face in English lettering and the English name and first trait, kept under
 * <address>?lang=en&deck=starlog-en (EN_OG_QUERY, whatever else the query holds; the deck marks the face, so nothing kept under the
 * old ?lang=en is served). Without lang, with another, or where English is not routed: the Korean preview as before.
 */

const TTL = 24 * 60 * 60;
/** A preview drawn without its face (the JPEG could not be read): sent briefly and never kept, so the next request tries the face again. */
const FALLBACK_TTL = 5 * 60;

export async function GET(request: Request, { params }: { params: Promise<{ card: string }> }): Promise<Response> {
  const korean = findBirthCard((await params).card);
  if (!korean) return new Response("Not found", { status: 404 });
  const locale = new URL(request.url).searchParams.get("lang") === "en" && routedLocales().includes("en") ? "en" : "ko";
  const card = locale === "en" ? (birthCardsIn("en")[korean.number] ?? korean) : korean;
  // The English picture names the English host in a build that has one (lib/i18n/enHost.ts): its own cache entry (h=…),
  // so a picture kept before the switch, with starlog on it, is never served. The Korean key and picture as before.
  const english = locale === "en" ? `${EN_OG_QUERY}${enHost() ? `&h=${enHost()}` : ""}` : "";
  const key = `${new URL(SITE.url).origin}${birthCardOgPath(card.slug)}${english}`;
  const hit = await fromCache(key);
  if (hit) return hit;

  const deck = locale === "en" ? "starlog-en" : "starlog";
  const face = await inline(`${new URL(request.url).origin}/cards/og/${deck}/${card.cardId}.jpg`, fetch);
  const data = { roman: card.roman, name: card.name, trait: card.traits[0], face, host: (locale === "en" ? enHost() : null) ?? new URL(SITE.url).host };
  const text = birthCardOgText(data, locale);
  const image = new ImageResponse(birthCardOgImage(data, locale), { ...BIRTH_CARD_OG, fonts: await ogFonts(text.serif, text.sans) });
  if (!face) {
    const headers = new Headers(image.headers);
    headers.set("Cache-Control", `public, max-age=${FALLBACK_TTL}`);
    return new Response(image.body, { status: image.status, headers });
  }
  return toCache(key, image, TTL);
}
