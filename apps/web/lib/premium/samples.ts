import "server-only";
import type { Orientation } from "@starlog/core";
import deep from "@content/samples/premium/tarot-deep.json";
import match2 from "@content/samples/premium/match-2.json";
import match from "@content/samples/premium/match.json";
import year from "@content/samples/premium/newyear-2027.json";
import type { FrontDeck } from "@/lib/deck";
import { stripBold } from "@/lib/reading/bold";
import type { DeepTarotReadingData, MatchReadingData, NewYearReadingData } from "@/lib/reading/types";
import type { PremiumId } from "./products";

/**
 * The samples on the product pages (plan-reconciled §4.6): imported on the server only, so the paid text is
 * rendered there and never ships in a client bundle (scripts/check-client-bundle.mjs probes it). All are approved real
 * outputs of the premium eval, from made-up inputs summarised in `input`: 켈틱 크로스 10장 D1 and 2027 신년운세 N3
 * (2026-10-17), the saju-only 프리미엄 궁합's M1 and M2 (2026-10-20). A sample marked `placeholder` (a mock output standing
 * in) is never shown on its product page.
 */

export interface SampleCard {
  position: string;
  cardId: string;
  orientation: Orientation;
}

interface SampleBase {
  /** what the made-up input was, in one line (never a real person's) */
  input: { summary: string };
  /** a mock-provider output standing in until an approved real one replaces it: never shown as a sample on a product page */
  placeholder?: true;
}

/**
 * A sample with cards, and the card design its text describes: its page shows the faces in it, whatever the visitor chose.
 * D1 was written for the 1909 scans (its eval input carried no design) and is kept as approved, never regenerated.
 */
interface CardSample {
  cards: SampleCard[];
  deck: FrontDeck;
}

export interface PremiumSamples {
  "tarot-deep": SampleBase & CardSample & { reading: DeepTarotReadingData };
  match: SampleBase & { reading: MatchReadingData };
  "newyear-2027": SampleBase & { reading: NewYearReadingData };
}

/** The 궁합's second sample, after the first on its page: the other person's birth time unknown (owner 2026-10-17). */
export const MATCH_SECOND_SAMPLE = match2 as unknown as PremiumSamples["match"];

export const PREMIUM_SAMPLES: PremiumSamples = {
  "tarot-deep": deep as unknown as PremiumSamples["tarot-deep"],
  match: match as unknown as PremiumSamples["match"],
  "newyear-2027": year as unknown as PremiumSamples["newyear-2027"],
};

/** The product page shows a sample (excerpt and link) only once it is an approved real output, never a placeholder. */
export const sampleApproved = (id: PremiumId): boolean => PREMIUM_SAMPLES[id].placeholder !== true && (id !== "match" || MATCH_SECOND_SAMPLE.placeholder !== true);

/** Sentences of `text` (bold marks dropped) up to `max` characters, never cut inside one. */
function firstSentences(text: string, max: number): string {
  const sentences = stripBold(text).match(/[^.!?…]+[.!?…]+/g) ?? [stripBold(text)];
  let out = "";
  for (const sentence of sentences) {
    const next = `${out} ${sentence.trim()}`.trim();
    if (out && next.length > max) break;
    out = next;
  }
  return out;
}

/**
 * The product page's short excerpt, two or three sentences: the sample reading's first section, but 2027 신년운세's 관계
 * (2026-12-22: its first section is mostly chart terms, and the excerpt is the first text a visitor meets there), which
 * says what it is `from` and explains its one saju word under it (`gloss`); the approved text itself stays as it is.
 */
export function sampleExcerpt(id: PremiumId, max = 200): { heading: string; body: string; from?: string; gloss?: string } {
  const section =
    id === "tarot-deep"
      ? PREMIUM_SAMPLES["tarot-deep"].reading.positions[0]!
      : id === "match"
        ? PREMIUM_SAMPLES.match.reading.saju.dayMasters
        : PREMIUM_SAMPLES["newyear-2027"].reading.areas.relations;
  return {
    heading: section.heading,
    body: firstSentences(section.body, max),
    ...(id === "newyear-2027" ? { from: "2027년 풀이 중", gloss: "‘상관’은 속마음을 말과 표현으로 꺼내는 힘을 뜻하는 사주 말이에요." } : {}),
  };
}
