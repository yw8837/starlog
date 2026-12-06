import type { CardElement } from "@starlog/core";
import type { Lean } from "@/lib/decisionDraw";

/**
 * 지금의 한 장's 12 nickname slugs and the rule that picks one (plan 2026-12-02 Stage 3.5), with no words and no DB: the
 * English page imports this, and lib/tarotType.ts re-exports it beside the Korean nicknames.
 */
export const NOW_TYPE_SLUGS = [
  "now-fire-go", "now-fire-wait", "now-fire-rethink",
  "now-water-go", "now-water-wait", "now-water-rethink",
  "now-air-go", "now-air-wait", "now-air-rethink",
  "now-earth-go", "now-earth-wait", "now-earth-rethink",
] as const;

export type NowTypeSlug = (typeof NOW_TYPE_SLUGS)[number];

/** The nickname of a card's element and a draw's own lean (lib/decisionDraw.ts drawNowFrom): no second lookup in a DB. */
export function nowTypeOf(element: CardElement, lean: Lean): NowTypeSlug {
  return `now-${element}-${lean}`;
}
