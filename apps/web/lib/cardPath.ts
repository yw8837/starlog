import type { CardDef } from "@starlog/core";
import type { CardGroup } from "./ownCards/search";

/**
 * 카드 번호로 뜻 보기: the one address the QR on the Starlog cards' box and book names, and a card's own page at the card's
 * id (packages/core CARDS). Printed on paper, so neither may ever move.
 */
export const CARD_PATH = "/card";
export const cardPath = (id: string): string => `${CARD_PATH}/${id}`;

/** The part of /card a card stands in (the section's id). */
export const cardGroup = (card: CardDef): CardGroup => card.suit ?? "major";
