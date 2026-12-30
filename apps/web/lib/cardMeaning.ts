import "server-only";
import { CARDS, type CardDef } from "@starlog/core";
import cardWords from "./cardWords.json";
import { findArticle, GUIDE_ARTICLES, type GuideArticle } from "./guide";
import { KB_CARDS, type KbCard } from "./kb";

/** The screen's own sentences, one plain set per card, the same as the card's page in the paper booklet; the base itself is not written for readers. */
const WORDS: Readonly<Record<string, { line: string; upright: string; reversed: string; look: readonly string[] }>> = cardWords;

/** The one line a card is found by (/card). */
export const cardLine = (id: string): string => WORDS[id]!.line;

/** One side's meaning: sentences, the base's short points, and what the card does not foretell (a few hard cards). */
export interface CardSide {
  text: string;
  points: readonly string[];
  note?: string;
}

/** What /card/<id> says about a card, its words from cardWords.json and the rest from the knowledge base (content/kb/cards). */
export interface CardMeaning {
  card: CardDef;
  /** The three words printed on the Starlog card. */
  words: readonly string[];
  /** The card in one line. */
  line: string;
  upright: CardSide;
  reversed: CardSide;
  /** What to look at first in the Starlog picture. */
  look: readonly string[];
  /** The guide article that tells more: the card's own, or its suit's. */
  guide: GuideArticle;
}

/** The base's line ends some meanings with a note in brackets: "…의 예언이 아님" is said to the reader, an editor's note is not. */
function side(card: KbCard, orientation: "upright" | "reversed"): CardSide {
  const bracket = /\(([^()]*)\)$/.exec(card.core.oneLine[orientation])?.[1];
  const note = bracket?.endsWith("예언이 아님") ? `${bracket.slice(0, -"아님".length)}아니에요.` : undefined;
  return { text: WORDS[card.id]![orientation], points: card.core[orientation], ...(note ? { note } : {}) };
}

export function cardMeaning(id: string): CardMeaning | null {
  const card = CARDS.find((each) => each.id === id);
  const kb = KB_CARDS.find((each) => each.id === id);
  const words = kb?.imagery.decks?.starlog?.printed;
  if (!card || !kb || !words) return null;
  const guide = card.suit ? findArticle(`${card.suit}-suit`) : GUIDE_ARTICLES.find((article) => article.cardId === id);
  if (!guide) throw new Error(`no guide article for ${id}`);
  return { card, words, line: cardLine(id), upright: side(kb, "upright"), reversed: side(kb, "reversed"), look: WORDS[id]!.look, guide };
}
