import "server-only";
import { CARDS, type CardDef } from "@starlog/core";
import { findArticle, GUIDE_ARTICLES, type GuideArticle } from "./guide";
import { KB_CARDS, kbForDeck, type KbCard } from "./kb";

/** One side's meaning: a sentence, the short points, and what the card does not foretell (a few hard cards). */
export interface CardSide {
  line: string;
  points: readonly string[];
  note?: string;
}

/** What /card/<id> says about a card, all from the knowledge base (content/kb/cards). */
export interface CardMeaning {
  card: CardDef;
  /** The three words printed on the Starlog card. */
  words: readonly string[];
  upright: CardSide;
  reversed: CardSide;
  /** What to look at in the Starlog picture, and what it stands for where the base says. */
  look: ReadonlyArray<{ see: string; means?: string }>;
  /** The guide article that tells more: the card's own, or its suit's. */
  guide: GuideArticle;
}

/** The base's line ends some meanings with a note in brackets: "…의 예언이 아님" is said to the reader, an editor's note is not. */
function side(card: KbCard, orientation: "upright" | "reversed"): CardSide {
  const [, line, bracket] = /^(.*?)\s*(?:\(([^()]*)\))?$/.exec(card.core.oneLine[orientation])!;
  const note = bracket?.endsWith("예언이 아님") ? `${bracket.slice(0, -"아님".length)}아니에요.` : undefined;
  return { line: line!, points: card.core[orientation], ...(note ? { note } : {}) };
}

/** Three places at least: every fact with a meaning, then the picture's most telling ones, in the base's order. */
function look(card: KbCard): CardMeaning["look"] {
  const { facts, glosses } = kbForDeck(card, "starlog").imagery;
  const means = new Map(glosses.map((gloss) => [gloss.factId, gloss.ko]));
  const others = facts.filter((fact) => !means.has(fact.id)).sort((a, b) => a.salience - b.salience);
  const chosen = new Set([...facts.filter((fact) => means.has(fact.id)), ...others.slice(0, Math.max(0, 3 - means.size))]);
  return facts.filter((fact) => chosen.has(fact)).map(({ id, ko }) => ({ see: ko, means: means.get(id) }));
}

export function cardMeaning(id: string): CardMeaning | null {
  const card = CARDS.find((each) => each.id === id);
  const kb = KB_CARDS.find((each) => each.id === id);
  const words = kb?.imagery.decks?.starlog?.printed;
  if (!card || !kb || !words) return null;
  const guide = card.suit ? findArticle(`${card.suit}-suit`) : GUIDE_ARTICLES.find((article) => article.cardId === id);
  if (!guide) throw new Error(`no guide article for ${id}`);
  return { card, words, upright: side(kb, "upright"), reversed: side(kb, "reversed"), look: look(kb), guide };
}
