import "server-only";
import { cleanUserText } from "@/lib/ai/prompts/tarot";
import { crisisTier, namesMeans, type CrisisTier } from "@/lib/crisis";
import { INTL_CRISIS_PASSIVE, crisisLead, crisisTierIntl, isCrisisAnyLanguage, namesMeansIntl } from "@/lib/i18n/crisis";
import type { Locale } from "@/lib/i18n/locales";
import { errorResponse } from "./http";

/**
 * The English twin of crisisCheck (./http.ts, plan 2026-12-07 task 5.3, design §7.2) for the five places an English request
 * is crisis-checked; crisisCheck and its Korean callers are not edited. Same tier rule: `passive` lets the reading go on
 * written with care, `active` and `urgent` refuse it with the care screen, `urgent` with the emergency lines first.
 * A text's tier is the highest of three: lib/i18n/crisis.ts crisisTierIntl (English, Malay, Chinese); the Korean crisisTier
 * (lib/crisis.ts) when the text holds Hangul; and `active` for a hit of isCrisisAnyLanguage, whose CRISIS_PATTERNS hold
 * Korean and Japanese words and older, broader English and Chinese lists, on the text less the phrases crisisTierIntl
 * rated passive ("no reason to live", "不想活" are in those lists too, and would otherwise always be refused). Those lists
 * also refuse sentences the English tiers deliberately let through: a denial, a film, an accident, an idiom ("I don't want
 * to die alone", "Suicide Squad", "I hurt myself skiing", "我好想死你了"). False positives accepted on purpose, the safe
 * side (owner decision 2026-12-07).
 * A means named in any text, in English, Malay, Chinese or Korean, makes it urgent. The refusal's line is the English
 * crisis lead; the UI lists the helplines under it.
 */

const LINE_BREAK = /\s*\n\s*/g;
/** Format characters (zero-width, bidirectional marks and overrides, soft hyphen, BOM) cannot split a phrase. */
const FORMAT = /\p{Cf}/gu;
/** Accents on a Latin, Greek or Cyrillic letter ("suïcide"); not the kana voicing marks Japanese words need (が). */
const ACCENTS = /([\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}])\p{M}+/gu;
/** Cyrillic and Greek letters drawn like Latin ones ("ѕuicide" with a Cyrillic ѕ), capitals too, read as those. */
const LOOKALIKES: Readonly<Record<string, string>> = {
  а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x", ѕ: "s", і: "i", ј: "j", һ: "h", ԁ: "d", ӏ: "l",
  α: "a", β: "b", ε: "e", ι: "i", κ: "k", ο: "o", ρ: "p", τ: "t", χ: "x",
};
const LOOKALIKE = new RegExp(`[${Object.keys(LOOKALIKES).join("")}]`, "giu");
/**
 * As the prompt will see it, the way ./http.ts reads Korean (a line break ends a sentence, no markup), less what could hide a
 * phrase from the lists: format characters, accents, look-alike letters. NFD, not NFKD: NFKD would turn the Korean ㅋ and ㅠ
 * that lib/crisis.ts reads into other letters ("나 죽을래 ㅋㅋ" would become active); crisisTierIntl folds full-width letters itself.
 */
const asPromptSees = (text: string) =>
  cleanUserText(text.replace(FORMAT, "").replace(LINE_BREAK, ". "))
    .normalize("NFD")
    .replace(ACCENTS, "$1")
    .normalize("NFC")
    .replace(LOOKALIKE, (char) => LOOKALIKES[char.toLowerCase()] ?? char);

const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/;
const INTL_PASSIVE_ALL = new RegExp(INTL_CRISIS_PASSIVE.source, "gi");
const TIER_RANK: Record<CrisisTier, number> = { passive: 1, active: 2, urgent: 3 };

function tierOf(text: string | undefined): CrisisTier | null {
  if (!text) return null;
  const seen = asPromptSees(text);
  const korean = HANGUL.test(seen) ? crisisTier(seen) : null;
  const anyLanguage = isCrisisAnyLanguage(seen.replace(INTL_PASSIVE_ALL, " ")) ? "active" : null;
  let worst: CrisisTier | null = null;
  for (const tier of [crisisTierIntl(seen), korean, anyLanguage] as const) {
    if (tier && (!worst || TIER_RANK[tier] > TIER_RANK[worst])) worst = tier;
  }
  return worst;
}

export function crisisCheckIntl(route: string, locale: Exclude<Locale, "ko">, ...texts: Array<string | undefined>): { refusal: Response | null; care: boolean } {
  let tier: CrisisTier | null = null;
  let field = -1;
  for (const [index, text] of texts.entries()) {
    const found = tierOf(text);
    if (found && (tier === null || TIER_RANK[found] > TIER_RANK[tier])) {
      tier = found;
      field = index;
    }
  }
  if (!tier) return { refusal: null, care: false };
  if (tier !== "urgent" && texts.some((text) => text && (namesMeansIntl(asPromptSees(text)) || namesMeans(asPromptSees(text))))) tier = "urgent";
  console.warn(JSON.stringify({ evt: "crisis", route, locale, tier, field }));
  if (tier === "passive") return { refusal: null, care: true };
  return { refusal: errorResponse("REFUSED", { care: true, ...(tier === "urgent" ? { urgent: true } : {}), message: crisisLead(locale) }), care: true };
}

/** The refusal alone, for texts that are only chips (crisisResponse's twin). */
export function crisisResponseIntl(locale: Exclude<Locale, "ko">, ...texts: Array<string | undefined>): Response | null {
  return crisisCheckIntl("chips", locale, ...texts).refusal;
}

/**
 * Whether any text reaches a crisis tier, read as crisisCheckIntl reads it, without a log line or a refusal: the follow-up
 * route's care mode for an English chapter whose own words (question, note, earlier questions) held one (the Korean route
 * reads them with crisisTierOf; plan 2026-12-07 task 6.13).
 */
export function crisisCareIntl(...texts: Array<string | undefined>): boolean {
  return texts.some((text) => tierOf(text) !== null);
}
