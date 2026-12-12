import data from "@content/i18n/en/samples.json";

/**
 * The English sample readings (plan 2026-12-07 task 8.1, design 4): content/i18n/en/samples.json, read here and nowhere else,
 * by /en/pricing (#sample-<product>) and the lock spots (components/pay/EnLock.tsx). One per product with a reading of its
 * own; the 2027 set has none (it is two of them). samples.en.test.ts checks every paragraph with its product's validator.
 */

export type SampleProduct = "tarot" | "saju" | "tarot-deep" | "match" | "newyear-2027";

export interface EnSample {
  /** "Sample reading": the example is nobody's own reading (design 4). */
  label: string;
  /** The golden input it was made from (content/eval/intl/golden.en.json). */
  golden: string;
  /** Whose example it is, and which part of the reading follows. */
  setup: string;
  /** One paragraph (design 4: each lock and price row shows one sample paragraph); samples.en.test.ts holds it to one. */
  paragraphs: readonly string[];
}

/** In the dollar table's order (lib/intlPrice.ts), the set left out. */
export const SAMPLE_PRODUCTS: readonly SampleProduct[] = ["tarot", "saju", "tarot-deep", "match", "newyear-2027"];

export const SAMPLE_LABEL: string = data.label;

const SAMPLES: Readonly<Record<SampleProduct, EnSample>> = data.samples;

/** The sample for `product`, or null for one without (the set, or an unknown id). */
export function sampleEn(product: string): EnSample | null {
  return (SAMPLE_PRODUCTS as readonly string[]).includes(product) ? SAMPLES[product as SampleProduct] : null;
}
