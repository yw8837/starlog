import type { DeckState, Orientation } from "@starlog/core";
import type { FrontDeck } from "@/lib/deck";
import { drawNowFrom, entryIn, type DecisionDb, type DecisionEntry, type NowDraw } from "@/lib/decisionDraw";
// Written by scripts/check-decision-db.mjs from content/kb/decision.ko.json: only the fields the
// /now page shows (45 KB raw, 14 KB gzip), bundled so the page draws in the browser with no server.
// The source's per-side tip is left out: no page reads it.
import data from "./decision.generated.json";

// The types and drawNowFrom live in lib/decisionDraw.ts, which carries no DB (the English page draws from its own).
export { drawNowFrom, type DecisionDb, type DecisionEntry, type Lean, type NowDraw } from "@/lib/decisionDraw";

const DB: DecisionDb = data;

/**
 * The entry for one card side, its `why` pointing at the picture of `design` (the Starlog deck's own
 * when it is written, else the 1909 scan's). Throws for an id the DB does not know (the checker keeps
 * all 78 x 2).
 */
export function decisionFor(cardId: string, orientation: Orientation, design: FrontDeck = "rws1909"): DecisionEntry {
  return entryIn(DB, cardId, orientation, design);
}

/**
 * The card at `index` of the shuffled deck, with one of its answers chosen by `random` (0 <= random < 1,
 * e.g. Math.random()), so the same card can say something different on another draw; `design` is the
 * card design the person sees, whose picture the why points at.
 */
export function drawNow(deck: DeckState, index: number, random: number, design: FrontDeck = "rws1909"): NowDraw {
  return drawNowFrom(DB, deck, index, random, design);
}
