import { computeChart, type SajuChart } from "@starlog/core";
import { toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";

/*
 * The birth the English grade screens read is the English form's own store, app/(intl)/en/saju/new/enSajuProfile.ts
 * (enSajuProfileStore: the Korean key starlog.saju-profile read with sanitizeSajuFormIntl); the grade screens never save one.
 */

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
