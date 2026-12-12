import type { INTL_USD_CENTS } from "@/lib/intlPrice";

/**
 * Where each paid English reading starts (without /en; plan 2026-12-07 tasks 8.6, 8.7): the page a purchase comes back to, and
 * the "Open" of a held, unopened lot (the locks, /en/me, the checkout). The saju reading: /saju/reading, which writes it from
 * the saved birth details; tarot: the English tarot builder; the three premium readings: their landings, whose forms start
 * them. The 2027 set has none: it is two lots, each opened at its own reading's page.
 */
export const EN_START_PATHS = {
  tarot: "/tarot/new",
  saju: "/saju/reading",
  "tarot-deep": "/premium/deep-tarot",
  match: "/premium/match",
  "newyear-2027": "/premium/newyear-2027",
} as const satisfies Record<Exclude<keyof typeof INTL_USD_CENTS, "set-2027">, string>;

/** The start page of `productId` (without /en), or null for the set and anything unknown. */
export function enStartPath(productId: string): string | null {
  return Object.hasOwn(EN_START_PATHS, productId) ? EN_START_PATHS[productId as keyof typeof EN_START_PATHS] : null;
}
