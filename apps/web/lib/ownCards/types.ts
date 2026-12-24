import type { Orientation } from "@starlog/core";
import type { Point } from "./geometry";

/** Whose reading of a detail it is: later books', or Starlog's. (Waite speaks for himself, in the quote.) */
export type GlossSource = "modern" | "starlog";

/** One card's note on 내 카드로 보기 (lib/ownCards/notes.ts builds them on the server). */
export interface CardNote {
  upright: string[];
  reversed: string[];
  /** Other names people search it by: "지팡이 3", "광대". */
  aka: string[];
  /** What to look at in the 1909 picture first, what it stands for, and where it is on the card (lib/ownCards/pins.ts). */
  look: Array<{ see: string; means?: string; by?: GlossSource; at?: Point }>;
  /** What people tend to get wrong about the 1909 picture (lib/ownCards/words.ts); some cards have none. */
  mixup?: string;
  /** Waite's sentence about the picture, in Korean, and the page of The Pictorial Key to the Tarot it stands on. */
  quote: string;
  page: number;
}

export type CardNotes = Readonly<Record<string, CardNote>>;

/** A card the visitor laid, and how it was named. */
export interface NamedCard {
  cardId: string;
  orientation: Orientation;
}
