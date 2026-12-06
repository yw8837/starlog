import { cardNameIn } from "@starlog/core";
import enLines from "@content/i18n/en/birthCards.json";
import { BIRTH_CARDS, type BirthCard } from "./birthCard";

/**
 * The birth cards in a locale (plan 2026-12-02 Stage 2.1). Its own module, not lib/birthCard.ts: the Korean form (a client
 * component) imports that one, and the English lines stay out of the Korean bundle. Server side: the English pages and the
 * preview image.
 */

/** A birth card as a page shows it: no `basis` (the Korean knowledge base phrases the Korean lines come from). */
export type BirthCardText = Omit<BirthCard, "basis">;

/** content/i18n/en/birthCards.json: drafts until the owner's review (the i18n ledger). */
const EN_LINES: Readonly<Record<string, { traits: readonly string[]; asks: string; nudge: string }>> = enLines;

const EN_CARDS: readonly BirthCardText[] = BIRTH_CARDS.map(({ slug, cardId, number, roman }) => {
  const lines = EN_LINES[slug];
  const [first, second, third, ...rest] = lines?.traits ?? [];
  if (!lines || first === undefined || second === undefined || third === undefined || rest.length > 0) throw new Error(`birthCard.en: no three traits for ${cardId}`);
  return { slug, cardId, number, roman, name: cardNameIn(cardId, "en"), traits: [first, second, third], asks: lines.asks, nudge: lines.nudge };
});

/**
 * The English preview's query (/api/og/birth-card/<slug>?lang=en&deck=starlog-en): the English page's og:image asks for it
 * and the route keeps the English preview at the edge under it. The deck is a version mark, so a preview kept, or a link card
 * scraped, under the address from before the English faces became the Starlog deck in English lettering (2026-12-07) is
 * not shown again. The route reads only lang; the Korean address has no query and its key is as before.
 */
export const EN_OG_QUERY = "?lang=en&deck=starlog-en";

/** The 22 cards in number order: Korean as they are, English with its own names and lines. */
export function birthCardsIn(locale: "ko" | "en"): readonly BirthCardText[] {
  return locale === "ko" ? BIRTH_CARDS : EN_CARDS;
}
