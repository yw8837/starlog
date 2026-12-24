/**
 * 의견 칸 (owner 2026-12-25): one question under the pay box of a preview, for whoever does not open the full reading. Read by
 * the operator only. Shared by the box (components/opinions/OpinionBox.tsx), its API and the operator's desk on /owner.
 */

/** The previews the box sits on, named by the product each one sells. */
export const OPINION_PLACES = ["tarot", "saju", "tarot-deep", "match", "newyear-2027"] as const;
export type OpinionPlace = (typeof OPINION_PLACES)[number];

/** Each points at a different fix: how much is free, the reading itself, what the pay box says, the price, trust. `other` stays last. */
export const OPINION_REASONS = ["enough", "not-me", "unclear", "price", "trust", "other"] as const;
export type OpinionReason = (typeof OPINION_REASONS)[number];

export const OPINION_REASON_LABEL: Record<OpinionReason, string> = {
  enough: "무료로 본 만큼이면 충분해요",
  "not-me": "내 이야기 같지 않아요",
  unclear: "결제하면 뭐가 더 나오는지 모르겠어요",
  price: "가격이 부담돼요",
  trust: "믿고 결제해도 될지 모르겠어요",
  other: "다른 이유가 있어요",
};

export const OPINION_NOTE_MAX = 200;

/** The operator's list (GET /api/owner/opinions). */
export interface OwnerOpinions {
  counts: Array<{ place: OpinionPlace; reason: OpinionReason; n: number }>;
  notes: Array<{ id: string; place: OpinionPlace; reason: OpinionReason; note: string; day: string }>;
  /** more lines than the list holds */
  moreNotes: boolean;
  /** how often each form was seen, by its name in lib/seen.ts */
  seen: Record<string, number>;
  /** addresses on the 덱 소식 list now */
  deckNews: number;
}
