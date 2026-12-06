import type { DeckState, Orientation } from "@starlog/core";
import type { FrontDeck } from "@/lib/deck";
// Written by scripts/check-decision-db.mjs from content/kb/decision.ko.json: only the fields the
// /now page shows (45 KB raw, 14 KB gzip), bundled so the page draws in the browser with no server.
// The source's per-side tip is left out: no page reads it.
import data from "./decision.generated.json";

/** go: 끌리는 쪽으로 가도 돼요 · wait: 조금 더 지켜봐요 · rethink: 다른 길도 살펴봐요 */
export type Lean = "go" | "wait" | "rethink";

export interface DecisionEntry {
  lean: Lean;
  /** Three oracle lines; one is shown per draw. */
  answers: readonly string[];
  /** Why this card says so, tied to what is drawn on it. */
  why: string;
}

/** One draw of 지금의 한 장: the card, its side and the line picked for this draw. */
export interface NowDraw {
  cardId: string;
  orientation: Orientation;
  lean: Lean;
  answer: string;
  why: string;
  /** Which of the card side's lines was picked (0-2): its share link names it (app/api/share/now). */
  pick: number;
}

type RawEntry = { lean: string; answers: readonly string[]; why: string; whyStarlog?: string };
/**
 * A 지금의 한 장 DB: per card id and side, the lean, three lines, the why and the Starlog picture's why where written. The
 * Korean one is decision.generated.json; another language's is handed to drawNowFrom (plan 2026-12-02 Stage 3.3).
 */
export type DecisionDb = Readonly<Record<string, Partial<Record<Orientation, RawEntry>>>>;
const DB: DecisionDb = data;

const toLean = (value: string): Lean => (value === "go" || value === "wait" || value === "rethink" ? value : "wait");

/**
 * The entry for one card side, its `why` pointing at the picture of `design` (the Starlog deck's own
 * when it is written, else the 1909 scan's). Throws for an id the DB does not know (the checker keeps
 * all 78 x 2).
 */
export function decisionFor(cardId: string, orientation: Orientation, design: FrontDeck = "rws1909"): DecisionEntry {
  return entryIn(DB, cardId, orientation, design);
}

function entryIn(db: DecisionDb, cardId: string, orientation: Orientation, design: FrontDeck): DecisionEntry {
  const entry = db[cardId]?.[orientation];
  if (!entry) throw new Error(`No 지금의 한 장 entry for ${cardId} (${orientation})`);
  const why = design === "starlog" && entry.whyStarlog ? entry.whyStarlog : entry.why;
  return { lean: toLean(entry.lean), answers: entry.answers, why };
}

/**
 * The card at `index` of the shuffled deck, with one of its answers chosen by `random` (0 <= random < 1,
 * e.g. Math.random()), so the same card can say something different on another draw; `design` is the
 * card design the person sees, whose picture the why points at.
 */
export function drawNow(deck: DeckState, index: number, random: number, design: FrontDeck = "rws1909"): NowDraw {
  return drawNowFrom(DB, deck, index, random, design);
}

/** drawNow from the DB it is handed (`db`), so a page in another language draws its own lines with no Korean lookup. */
export function drawNowFrom(db: DecisionDb, deck: DeckState, index: number, random: number, design: FrontDeck = "rws1909"): NowDraw {
  const cardId = deck.order[index];
  const orientation = deck.orientations[index];
  if (!Number.isInteger(index) || cardId === undefined || orientation === undefined) {
    throw new RangeError(`Card index ${index} is outside the deck`);
  }
  const { lean, answers, why } = entryIn(db, cardId, orientation, design);
  const pick = Math.min(answers.length - 1, Math.max(0, Math.floor(random * answers.length)));
  return { cardId, orientation, lean, answer: answers[pick] ?? answers[0] ?? "", why, pick: answers[pick] === undefined ? 0 : pick };
}
