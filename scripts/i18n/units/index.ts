import { isLocale, type Locale } from "@/lib/i18n/locales";
import { birthCardText, birthCardUnits } from "./birthCard";
import { corePresent, coreUnits } from "./core";
import { decisionText, decisionUnits } from "./decision";
import { kbPresent, kbUnits } from "./kb";
import { messagePresent, messageUnits } from "./messages";
import { nowTypeUnits } from "./nowTypes";
// Type-only, erased at run time: keeps tsc checking the heavy kinds (stageT.ts, grade.ts, legal.ts) without loading them.
import type {} from "./stageT";

/** One translatable piece with its Korean source. Phase B kinds only gate a locale once their feature ships there. */
export type UnitKind = "messages" | "core" | "kb" | "info" | "legal" | "decision" | "guide" | "birthCard" | "nowTypes" | "grade";
export interface Unit {
  id: string;
  kind: UnitKind;
  ko: string;
  phase: "A" | "B";
  /** The page the text is on, for the review sheets (the Stage T kinds). */
  screen?: string;
  /** A 지금의 한 장 side's lean ("go", "wait", "rethink"): its English must keep it (plan 3.4). */
  lean?: string;
}

/** A unit's text in a locale as its kind stores it: lines joined as in `ko`, and a 지금의 한 장 side's lean. */
export interface Translation {
  text: string;
  lean?: string;
}

interface Source {
  /** The units `locale` has to translate (a kind may ignore the locale: every locale has every card). */
  units: (locale: Locale) => Unit[];
  present: (locale: Locale, unit: Unit) => boolean;
  /** The unit's text in `locale`, for the review sheets; undefined while it is missing. */
  translation?: (locale: Locale, unit: Unit) => Translation | undefined;
}

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

/**
 * A Stage T kind (plan 2026-12-02 T1): English only, as phase 1 translates English only; present where its English file
 * has the unit's text without Hangul. `translation` is undefined for a kind whose English file the plan has not shaped yet.
 */
export function englishKind(units: () => Unit[], translation?: (unit: Unit) => Translation | undefined): Source {
  const textIn = (locale: Locale, unit: Unit) => (locale === "en" ? translation?.(unit) : undefined);
  return {
    units: (locale) => (locale === "en" ? units() : []),
    present: (locale, unit) => {
      if (locale === "ko") return true;
      const text = textIn(locale, unit)?.text;
      return text !== undefined && text.trim() !== "" && !HANGUL.test(text);
    },
    translation: textIn,
  };
}

/** Later tasks add their kind here (core: Task 8, kb: Task 13, info/legal: Task 30, decision: Task 35, guide: Task 36). */
const SOURCES: Partial<Record<UnitKind, Source>> = {
  messages: { units: messageUnits, present: messagePresent },
  core: { units: coreUnits, present: corePresent },
  kb: { units: kbUnits, present: kbPresent },
  decision: englishKind(decisionUnits, decisionText),
  birthCard: englishKind(birthCardUnits, birthCardText),
  nowTypes: englishKind(nowTypeUnits),
};

/**
 * The Stage T kinds whose sources are heavy (grade loads the TypeScript compiler; grade and legal render Korean pages) are
 * added by stageT.ts, the i18n jobs' setup file (vitest.i18n.config.ts), so the default suite, which imports this file
 * (apps/web/lib/i18n/units.test.ts), loads neither. They are added last, after nowTypes, as they were listed before.
 */
export function addSources(more: Partial<Record<UnitKind, Source>>): void {
  Object.assign(SOURCES, more);
}

/** Every unit `locale` has to translate: status, the gate, the ledger and review count these and nothing else. */
export const allUnits = (locale: Locale): Unit[] => Object.values(SOURCES).flatMap((source) => source!.units(locale));

export function presentIn(locale: Locale, unit: Unit): boolean {
  return SOURCES[unit.kind]?.present(locale, unit) ?? false;
}

/** A unit's text in `locale` where its kind can read one (the Stage T kinds), for the review sheets. */
export function translationIn(locale: Locale, unit: Unit): Translation | undefined {
  return SOURCES[unit.kind]?.translation?.(locale, unit);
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
