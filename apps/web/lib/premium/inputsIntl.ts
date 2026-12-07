import "server-only";
import { z } from "zod";
import { BirthBodyIntl, EN_NAME_MAX, EN_QUESTION_MAX } from "@/lib/api/inputsIntl";
import { MatchBody, MatchReadingBody, NewYearBody, NewYearReadingBody } from "./inputs";

/**
 * English premium bodies (plan 2026-12-07 task 5.1): the bodies of ./inputs.ts and the 궁합 chapter body
 * (app/api/premium/match/chapter/route.ts) with BirthBodyIntl for every birth and the English name and question limits.
 * Everything else is the Korean field itself. Loaded lazily by a route's English branch; the Korean schemas are not edited.
 */

/**
 * Typed text less control and format characters (a NUL, a bell, a right-to-left override, a zero-width space): taken out,
 * never a reason to refuse, as the Korean bodies trim rather than refuse. A tab or a line break becomes a space first, so
 * no two words join before the crisis check reads them. The limits count what is left.
 */
const plain = (text: string) => text.replace(/[\t\n\v\f\r\u0085]+/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, "");

const matchFields = {
  me: MatchBody.shape.me.extend({ birth: BirthBodyIntl }),
  partner: z.object({ birth: BirthBodyIntl, label: z.string().overwrite(plain).trim().max(EN_NAME_MAX).optional() }),
  concern: z.string().overwrite(plain).trim().max(EN_QUESTION_MAX).optional(),
};

export const MatchBodyIntl = MatchBody.extend(matchFields);
export const MatchReadingBodyIntl = MatchReadingBody.extend(matchFields);

export const NewYearBodyIntl = NewYearBody.extend({ birth: BirthBodyIntl });
export const NewYearReadingBodyIntl = NewYearReadingBody.extend({ birth: BirthBodyIntl });

/** The chapter route's body: the seal the device kept, or the tab's own input with the reading's resume token. */
const ReadingId = z.string().regex(/^[a-z0-9]{20}$/);
export const MatchChapterBodyIntl = z.union([
  z.object({ readingId: ReadingId, sealed: z.string().min(1).max(2_000) }),
  z.object({ readingId: ReadingId, resume: z.string().min(1).max(120_000), input: MatchBodyIntl }),
]);
