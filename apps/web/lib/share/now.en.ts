import "server-only";
import { cardNameIn, getCard, type Orientation } from "@starlog/core";
// The English 지금의 한 장 DB on the server (plan 2026-12-02 6.1): its second importer beside app/(intl)/en/now/NowOracleEn.tsx,
// server-only, so it reaches no browser chunk (NowOracleEn.test.tsx holds the two importers).
import data from "@/lib/decision.en.generated.json";
import { entryIn, type DecisionDb, type DecisionEntry } from "@/lib/decisionDraw";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { nowTypeOf } from "@/lib/nowTypeOf";
import type { SharedNow } from "./payload";
import type { SharePreview } from "./preview";

const DB: DecisionDb = data;

/** An English 지금의 한 장 share: written from the English DB, on the 1909 deck (plan R3). */
export type EnSharedNow = SharedNow & { locale: "en" };

/** The English DB's entry for one card side, its why for the 1909 picture. Throws for an id the DB does not know. */
export function decisionForEn(cardId: string, orientation: Orientation): DecisionEntry {
  return entryIn(DB, cardId, orientation, "rws1909");
}

/** "The Star" or "The Star (reversed)", as the English share text names a card (messages/en/now.json share.reversed). */
export function enCardLabel(card: SharedNow["card"]): string {
  const name = cardNameIn(card.cardId, "en");
  return card.orientation === "reversed" ? getT("en", "now")("share.reversed", { card: name }) : name;
}

/** Taroro's English nickname the share carries (nick), or null: the card's element and the line's lean (lib/nowTypeOf.ts). */
export function enNickname(share: SharedNow): string | null {
  return share.nick ? getT("en", "now")(`types.${nowTypeOf(getCard(share.card.cardId).element, share.lean)}.name`) : null;
}

/**
 * What an English share says beside its link (the share route's answer, and /en/s/<id>'s title and link preview): Taroro's call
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
