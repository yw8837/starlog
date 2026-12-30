import { CARDS } from "@starlog/core";

export type CardGroup = "major" | "wands" | "cups" | "swords" | "pentacles";

export const CARD_GROUPS: ReadonlyArray<{ value: CardGroup; label: string }> = [
  { value: "major", label: "메이저" },
  { value: "wands", label: "완드" },
  { value: "cups", label: "컵" },
  { value: "swords", label: "검" },
  { value: "pentacles", label: "펜타클" },
];

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, "");

/** The cards of one group, or those whose Korean, English or other name (or number, Roman numeral) holds the typed words. */
export function findCards(query: string, group: CardGroup, notes: Readonly<Record<string, { aka: readonly string[] }>>) {
  const wanted = plain(query);
  if (!wanted) return CARDS.filter((card) => (card.arcana === "major" ? group === "major" : card.suit === group));
  return CARDS.filter(
    (card) => [card.names.ko, card.names.en, ...(notes[card.id]?.aka ?? [])].some((name) => plain(name).includes(wanted)) || (card.roman !== undefined && (plain(card.roman) === wanted || String(card.number) === wanted)),
  );
}
