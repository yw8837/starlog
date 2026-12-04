import { existsSync, readFileSync } from "node:fs";
import { BIRTH_CARDS, birthCardPath } from "@/lib/birthCard";
import type { Translation, Unit } from "./index";

/**
 * 나를 닮은 타로 카드 lines (plan 2026-12-02 Stage T): one unit per card, `birthCard:<slug>`, its Korean the three traits,
 * asks and nudge, one per line (22 units, 110 strings). Phase B: it gates `en` once the birth card ships in English.
 *
 * English: content/i18n/en/birthCards.json (plan 2.1), the `Lines` shape without `basis` (<slug>.{traits, asks, nudge}).
 */

interface Lines {
  traits: readonly string[];
  asks: string;
  nudge: string;
}

const enFile = new URL("../../../content/i18n/en/birthCards.json", import.meta.url);
const lines = (card: Lines) => [...card.traits, card.asks, card.nudge].join("\n");

export const birthCardUnits = (): Unit[] =>
  BIRTH_CARDS.map((card): Unit => ({ id: `birthCard:${card.slug}`, kind: "birthCard", ko: lines(card), phase: "B", screen: birthCardPath(card.slug) }));

export function birthCardText(unit: Unit): Translation | undefined {
  if (!existsSync(enFile)) return undefined;
  const found = (JSON.parse(readFileSync(enFile, "utf8")) as Record<string, Lines | undefined>)[unit.id.slice("birthCard:".length)];
  if (!found || !Array.isArray(found.traits) || found.traits.length !== 3 || typeof found.asks !== "string" || typeof found.nudge !== "string") return undefined;
  return { text: lines(found) };
}
