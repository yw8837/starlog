import "server-only";
import pkt from "@content/kb/sources/pkt.json";
import { KB_CARDS } from "@/lib/kb";
import { QUOTE_PAGES } from "./pages";
import { PINS } from "./pins";
import type { CardNote, CardNotes } from "./types";
import { WORDS } from "./words";

const PKT: Readonly<Record<string, { quoteKo: string } | undefined>> = pkt.cards;

/** The readings of a detail that are Starlog's own (school "editorial" in content/kb/cards); the others sum up today's common readings, checked against the references /evidence lists (lib/evidence.ts), in Starlog's own words. */
const OURS: ReadonlySet<string> = new Set([
  "cups-02 wreaths",
  "cups-03 middle-back",
  "cups-06 walking-guard",
  "cups-07 skull-cup",
  "cups-09 seated-man",
  "major-10-wheel-of-fortune four-creatures",
  "major-17-star knee-foot",
  "major-20-judgement family-front",
  "major-21-world crossed-legs",
  "pentacles-07 foot-pentacle",
  "pentacles-09 snail",
  "pentacles-10 ten-pentacles",
  "swords-04 stained-glass",
  "swords-09 quilt",
  "wands-12 pyramids",
  "wands-14 flowering-wand",
]);

/**
 * What 내 카드로 보기 says about a card, for all 78: the knowledge base's keywords, two things to look at in the 1909
 * picture with what each stands for (the base's facts and meanings, worded for the screen in words.ts), and Waite's
 * sentence with its page.
 */
export const CARD_NOTES: CardNotes = Object.fromEntries(
  KB_CARDS.map((card): [string, CardNote] => {
    const source = PKT[card.id];
    const words = WORDS[card.id];
    if (!source || !words) throw new Error(`no words for ${card.id}`);
    return [
      card.id,
      {
        aka: card.names.koAliases ?? [],
        upright: card.core.upright.slice(0, 3),
        reversed: card.core.reversed.slice(0, 3),
        look: words.look.map(([factId, see, means]) => ({ see, at: PINS[card.id]?.[factId], ...(means ? { means, by: OURS.has(`${card.id} ${factId}`) ? ("starlog" as const) : ("modern" as const) } : {}) })),
        ...(words.mixup ? { mixup: words.mixup } : {}),
        quote: source.quoteKo,
        page: QUOTE_PAGES[card.id]!,
      },
    ];
  }),
);
