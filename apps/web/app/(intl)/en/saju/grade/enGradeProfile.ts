import { computeChart, type SajuChart } from "@starlog/core";
import { sanitizeSajuFormIntl, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { createLocalStore } from "@/lib/sessionStore";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";

/**
 * The birth the English grade screens read: what the English form (plan 5.1) saves, the SajuForm JSON under the Korean key
 * starlog.saju-profile, read with sanitizeSajuFormIntl so a place abroad (sg-singapore …) passes while
 * NEXT_PUBLIC_SAJU_ABROAD=1 (the Korean profileStore drops it). Read only here: the grade screens never save a birth. Once
 * the form's own store lands (app/(intl)/en/saju/new/enSajuProfile.ts, same key, same sanitizer) this can be that one.
 */
export const enGradeProfile = createLocalStore<SajuForm>(SAJU_PROFILE_KEY, sanitizeSajuFormIntl);

/** The English card's example, the Korean one's birth (1991-05-20, hour unknown: B in 2026, A in 2027), labelled Example. */
export const GRADE_EXAMPLE_FORM_EN: SajuForm = Object.freeze({ ...DEFAULT_SAJU_FORM, year: 1991, month: 5, day: 20 });

/**
 * The chart for a birth, places abroad included (toSajuInputIntl; the Korean chartFor reads Korean places only), or that it
 * could not be worked out (the engine's message is Korean, so the screen says it in English instead).
 */
export function chartForEn(form: SajuForm): { chart: SajuChart } | { error: true } {
  try {
    return { chart: computeChart(toSajuInputIntl(form)) };
  } catch {
    return { error: true };
  }
}
