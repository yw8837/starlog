import { isLocale, type Locale } from "@/lib/i18n/locales";
import { corePresent, coreUnits } from "./core";
import { kbPresent, kbUnits } from "./kb";
import { messagePresent, messageUnits } from "./messages";

/** One translatable piece with its Korean source. Phase B kinds only gate a locale once their feature ships there. */
export type UnitKind = "messages" | "core" | "kb" | "info" | "legal" | "decision" | "guide";
export interface Unit {
  id: string;
  kind: UnitKind;
  ko: string;
  phase: "A" | "B";
}

interface Source {
  /** The units `locale` has to translate (a kind may ignore the locale: every locale has every card). */
  units: (locale: Locale) => Unit[];
  present: (locale: Locale, unit: Unit) => boolean;
}

/** Later tasks add their kind here (core: Task 8, kb: Task 13, info/legal: Task 30, decision: Task 35, guide: Task 36). */
const SOURCES: Partial<Record<UnitKind, Source>> = {
  messages: { units: messageUnits, present: messagePresent },
  core: { units: coreUnits, present: corePresent },
  kb: { units: kbUnits, present: kbPresent },
};

/** Every unit `locale` has to translate: status, the gate, the ledger and review count these and nothing else. */
export const allUnits = (locale: Locale): Unit[] => Object.values(SOURCES).flatMap((source) => source!.units(locale));

export function presentIn(locale: Locale, unit: Unit): boolean {
  return SOURCES[unit.kind]?.present(locale, unit) ?? false;
}

/**
 * The locale `I18N_GATE` names (pnpm i18n:status), or null when unset (no gate). Anything but a translated locale throws,
 * as I18N_LOCALE does in ledger-write: an unknown one has no message units (messages.ts), so it gated no message at all.
 */
export function gateLocale(value: string | undefined): Locale | null {
  const gate = value?.trim();
  if (!gate) return null;
  if (!isLocale(gate) || gate === "ko") throw new Error(`I18N_GATE="${gate}" is not a translated locale: set en, ja or zh-hant, or leave it unset`);
  return gate;
}
