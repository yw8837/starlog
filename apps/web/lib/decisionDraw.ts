import type { DeckState, Orientation } from "@starlog/core";
import type { FrontDeck } from "@/lib/deck";

/**
 * 지금의 한 장's draw without a DB of its own (plan 2026-12-02 Stage 3.5): the types and drawNowFrom, so the English page
 * draws from the English DB it imports and no Korean DB comes along. lib/decision.ts re-exports all of it and keeps the
 * Korean DB, decisionFor and drawNow.
 */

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
 * Korean one is lib/decision.ts's; another language's is handed to drawNowFrom (plan 2026-12-02 Stage 3.3).
 */
export type DecisionDb = Readonly<Record<string, Partial<Record<Orientation, RawEntry>>>>;

const toLean = (value: string): Lean => (value === "go" || value === "wait" || value === "rethink" ? value : "wait");

/** The entry for one card side of `db`, its `why` pointing at the picture of `design`. Throws for an id `db` does not know. */
export function entryIn(db: DecisionDb, cardId: string, orientation: Orientation, design: FrontDeck): DecisionEntry {
  const entry = db[cardId]?.[orientation];
  if (!entry) throw new Error(`No 지금의 한 장 entry for ${cardId} (${orientation})`);
  const why = design === "starlog" && entry.whyStarlog ? entry.whyStarlog : entry.why;
  return { lean: toLean(entry.lean), answers: entry.answers, why };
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
