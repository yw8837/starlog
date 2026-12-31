import "server-only";
import { CARDS, cardImage, cardNameIn, getCard, type Orientation } from "@starlog/core";
// The English 지금의 한 장 DB on the server (plan 2026-12-02 6.1): its second importer beside app/(intl)/en/now/NowOracleEn.tsx,
// server-only, so it reaches no browser chunk (NowOracleEn.test.tsx holds the two importers).
import data from "@/lib/decision.en.generated.json";
import { SITE } from "@/lib/config";
import type { D1Binding } from "@/lib/db/d1";
import { entryIn, type DecisionDb, type DecisionEntry } from "@/lib/decisionDraw";
import { enHost } from "@/lib/i18n/enHost";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { nowTypeOf } from "@/lib/nowTypeOf";
import type { ShareOgData } from "@/lib/og/cardsImage";
import type { SharedNow } from "./payload";
import type { SharePreview } from "./preview";

const DB: DecisionDb = data;

/**
 * lib/share/store.ts SHARE_ID and SHARE_TTL_MS, written out (now.en.test.ts holds them equal): /en/s/<id> reads its share
 * here, since store.ts reads lib/share/payload.ts, which imports lib/premium (no English page may reach it,
 * lib/i18n/enLinks.test.tsx).
 */
export const SHARE_ID = /^[a-z0-9]{12}$/;
export const SHARE_TTL_MS = 180 * 24 * 60 * 60 * 1000;

const CARD_IDS = new Set(CARDS.map((card) => card.id));
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/**
 * An English 지금의 한 장 share: written from the English DB, on the Starlog deck (shown in its English lettering), or on
 * the 1909 deck for a share made before the English pages showed the Starlog deck (plan R3, until 2026-12-07).
 */
export type EnSharedNow = SharedNow & { locale: "en" };

/** The English DB's entry for one card side, its why for the picture of `design`. Throws for an id the DB does not know. */
export function decisionForEn(cardId: string, orientation: Orientation, design: SharedNow["deck"] = "rws1909"): DecisionEntry {
  return entryIn(DB, cardId, orientation, design);
}

/**
 * An English share's face on /en/s/<id>: the Starlog deck's in English lettering (public/cards/starlog-en; lib/deck.ts
 * faceImage "starlog-en", written out: that module is the browser's), or the 1909 scan of a share made on that deck.
 */
export function enFaceImage(share: SharedNow, size: "lg" | "sm"): string {
  const { cardId } = share.card;
  return share.deck === "rws1909" ? cardImage(cardId, size) : `/cards/starlog-en/${cardId}${size === "sm" ? "-sm" : ""}.webp`;
}

/** "The Star" or "The Star (reversed)", as the English share text names a card (messages/en/now.json share.reversed). */
export function enCardLabel(card: SharedNow["card"]): string {
  const name = cardNameIn(card.cardId, "en");
  return card.orientation === "reversed" ? getT("en", "now")("share.reversed", { card: name }) : name;
}

/** Taronyang's English nickname the share carries (nick), or null: the card's element and the line's lean (lib/nowTypeOf.ts). */
export function enNickname(share: SharedNow): string | null {
  return share.nick ? getT("en", "now")(`types.${nowTypeOf(getCard(share.card.cardId).element, share.lean)}.name`) : null;
}

/**
 * What an English share says beside its link (the share route's answer, and /en/s/<id>'s title and link preview): Taronyang's call
 * with the nickname where the page showed it, else the card; the line as the description; Draw yours to /en/now.
 */
export function nowSharePreviewEn(share: SharedNow): SharePreview {
  const t = getT("en", "now");
  const card = enCardLabel(share.card);
  const name = enNickname(share);
  return {
    title: name ? t("share.nickname", { name, card }) : t("share.cardOnly", { card }),
    description: share.answer,
    try: { label: t("shared.draw"), path: hrefIn("en", "/now") },
  };
}

/**
 * A stored payload as an English 지금의 한 장 (lib/share/payload.ts parseSharePayload's checks for kind now, and locale en),
 * or null: a Korean share, another kind or anything this version did not write.
 */
export function parseEnNowShare(text: string): EnSharedNow | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.kind !== "now" || value.v !== 1 || value.locale !== "en") return null;
  const card = value.card;
  if (!isRecord(card) || typeof card.cardId !== "string" || !CARD_IDS.has(card.cardId) || (card.orientation !== "upright" && card.orientation !== "reversed")) return null;
  if ((value.deck !== "rws1909" && value.deck !== "starlog") || typeof value.answer !== "string" || typeof value.why !== "string") return null;
  return value.nick === undefined || value.nick === true ? (value as unknown as EnSharedNow) : null;
}

/** An English 지금의 한 장 share by its address (lib/share/store.ts findShare's query), or null for anything else. */
export async function findEnNowShare(db: D1Binding, id: string, now: number = Date.now()): Promise<{ id: string; payload: EnSharedNow } | null> {
  if (!SHARE_ID.test(id)) return null;
  const row = await db
    .prepare("SELECT id, payload, created_at FROM shares WHERE id = ? AND created_at > ?")
    .bind(id, now - SHARE_TTL_MS)
    .first<{ id: string; payload: string; created_at: number }>();
  const payload = row ? parseEnNowShare(row.payload) : null;
  return row && payload ? { id: row.id, payload } : null;
}

/**
 * The link preview picture of an English share (/api/og/share/<id>, lib/share/nowImage.en.tsx): "A friend's card for right
 * now", the card's English name and its line, with its face as enFaceImage picks it (the JPEG twin under cards/og); Taronyang's
 * nickname as the headline when the share carries it. The site's address at the foot (never a "link in profile").
 */
export function nowShareOgDataEn(share: SharedNow, origin: string): ShareOgData {
  const t = getT("en", "now");
  const card = enCardLabel(share.card);
  const name = enNickname(share);
  const faces = share.deck === "rws1909" ? "rws1909" : "starlog-en";
  const face = { cardId: share.card.cardId, src: `${origin}/cards/og/${faces}/${share.card.cardId}.jpg`, reversed: share.card.orientation === "reversed" };
  // The English host in a build that has one (lib/i18n/enHost.ts), where the English share page lives; starlog otherwise.
  const host = enHost() ?? new URL(SITE.url).host;
  return name
    ? { label: t("shared.nick"), headline: name, body: `${card} · ${share.answer}`, cards: [face], host }
    : { label: t("shared.eyebrow"), headline: card, body: share.answer, cards: [face], host };
}
