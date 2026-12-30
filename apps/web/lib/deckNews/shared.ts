/**
 * 덱 소식 신청 (/deck, owner 2026-12-25): the Starlog deck as paper cards is not on sale and may never be made; whoever wants to
 * hear leaves an address, and the count helps decide. Shared by the page, its form and its API.
 */
export const DECK_NEWS_PATH = "/deck";

/**
 * Which wording of the consents was on screen (deck_news.form_version). Change it with any change to the consent text in
 * app/(ko)/deck/DeckNewsForm.tsx, so a row always says what its owner agreed to (git keeps the words).
 */
export const DECK_NEWS_FORM = "2027-01-15";

/** The one place for the price in mind, the same as the funding draft's (the owner has not settled it yet). */
export const DECK_PRICE_KRW = 59_000;
/** By when it is decided, whatever the answer. */
export const DECK_DECISION = "2027년 3월";

/** The fan at the top, the middle card last so it lies over the others. */
export const DECK_HERO = ["major-19-sun", "major-17-star", "major-08-strength", "major-09-hermit", "major-00-fool"] as const;
/** The row to swipe. */
export const DECK_MORE = [
  "major-07-chariot", "cups-02", "major-03-empress", "swords-06", "pentacles-08", "major-13-death", "wands-13", "cups-09", "major-16-tower", "pentacles-05",
  "wands-11", "major-21-world",
] as const;
/** Cards still to be redrawn before any print (ops record 2-덱-실물-준비도.md §6): never shown as what the paper deck looks like. */
export const DECK_TO_REDRAW = ["pentacles-02", "cups-13", "major-10-wheel-of-fortune", "wands-09", "pentacles-14", "wands-10", "cups-11"] as const;
