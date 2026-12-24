import { OPINION_PLACES, type OpinionPlace } from "@/lib/opinions/shared";

/**
 * The forms whose showings are counted (POST /api/seen, seen_counts of migrations/0032): a day's total each, nothing about who. A
 * browser sends the 덱 소식 form once ever, and the 의견 칸 once a day, on the preview it met it first.
 */
export const DECK_FORM_SEEN = "deck-form";
export const opinionSeenName = (place: OpinionPlace) => `opinion:${place}` as const;
export const SEEN_NAMES = [DECK_FORM_SEEN, ...OPINION_PLACES.map(opinionSeenName)] as const;
