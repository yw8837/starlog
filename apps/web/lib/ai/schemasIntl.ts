import { z } from "zod";

/**
 * English reading drafts (plan 2026-12-07 task 6.3; the plan's `intlSchemas.ts`, named so lib/i18n/koImports.test.ts's
 * `lib/ai/*Intl.ts` pattern covers it). The tarot, saju, deep-tarot and follow-up drafts keep the Korean shapes, so the result
 * screens render both languages from one shape; the English compatibility and new-year parts are designed anew in tasks 6.5 and
 * 6.6 and get their schemas here. Lengths and content rules are the English validators' (validateIntl.ts,
 * validateSajuIntl.ts, validatePremiumIntl.ts), not the schemas'.
 */
export {
  FollowUpAnswerSchema as FollowUpAnswerIntlSchema,
  OneCardTeaserDraftSchema as OneCardTeaserDraftIntlSchema,
  SajuGlanceSchema as SajuGlanceIntlSchema,
  SajuReadingSchema as SajuReadingIntlSchema,
  SajuTeaserDraftSchema as SajuTeaserDraftIntlSchema,
  TarotReadingSchema as TarotReadingIntlSchema,
  TarotTeaserDraftSchema as TarotTeaserDraftIntlSchema,
} from "./schemas";
export {
  DeepPartASchema as DeepPartAIntlSchema, DeepPartBSchema as DeepPartBIntlSchema, DeepTarotReadingSchema as DeepTarotReadingIntlSchema,
  DeepTeaserDraftSchema as DeepTeaserDraftIntlSchema,
} from "./premiumSchemas";

export type {
  FollowUpAnswer as FollowUpAnswerIntl,
  SajuGlance as SajuGlanceIntl,
  SajuReading as SajuReadingIntl,
  SajuTeaserDraft as SajuTeaserDraftIntl,
  TarotReading as TarotReadingIntl,
  TarotTeaserDraft as TarotTeaserDraftIntl,
} from "./schemas";
export type {
  DeepPartA as DeepPartAIntl, DeepPartB as DeepPartBIntl, DeepTarotPreview as DeepTarotPreviewIntl, DeepTarotReading as DeepTarotReadingIntl,
  DeepTeaserDraft as DeepTeaserDraftIntl,
} from "./premiumSchemas";

const Body = z.object({ body: z.string() });
const Section = z.object({ heading: z.string(), body: z.string() });

// ---- the 2027 reading (task 6.5): the year as a whole, then each month as a theme to watch and a step to try ----

export const NewYearTeaserDraftIntlSchema = z.object({ title: z.string(), summary: z.string() });
export const NewYearMonthIntlSchema = z.object({ theme: z.string(), step: z.string() });
/** Part 1: the year as a whole. No lucky section (owner decision 2: reflective, nothing to bring luck). */
export const NewYearPartAIntlSchema = z.object({
  title: z.string(),
  overview: Body,
  luck: Body,
  areas: z.object({ work: Body, money: Body, relations: Body, health: Body }),
});
/** Part 2: January to June. */
export const NewYearPartBIntlSchema = z.object({ firstHalf: z.array(NewYearMonthIntlSchema) });
/** Part 3: July to December, how to carry the year, one sign to check. */
export const NewYearPartCIntlSchema = z.object({ secondHalf: z.array(NewYearMonthIntlSchema), closing: Body, observation: Body, followUps: z.array(z.string()) });

export const NewYearReadingIntlSchema = z.object({
  title: z.string(),
  overview: Section,
  luck: Section,
  areas: z.object({ heading: z.string(), work: Section, money: Section, relations: Section, health: Section }),
  months: z.array(z.object({ month: z.number(), heading: z.string(), theme: z.string(), step: z.string() })),
  closing: Section,
  observation: Section,
  followUps: z.array(z.string()),
});

export type NewYearTeaserDraftIntl = z.infer<typeof NewYearTeaserDraftIntlSchema>;
export type NewYearPartAIntl = z.infer<typeof NewYearPartAIntlSchema>;
export type NewYearPartBIntl = z.infer<typeof NewYearPartBIntlSchema>;
export type NewYearPartCIntl = z.infer<typeof NewYearPartCIntlSchema>;
export type NewYearReadingIntl = z.infer<typeof NewYearReadingIntlSchema>;

export interface NewYearPreviewIntl {
  title: string;
  facts: string[];
  summary: { heading: string; body: string };
  lockedToc: string[];
}

// ---- the compatibility reading (task 6.6): the two charts, then themes for the year: where the two tend to clash and how to treat each other ----

export const MatchTeaserDraftIntlSchema = z.object({ summary: z.string() });
/** Part 1: the two charts: the Day Masters, the elements, the two day branches, the 10-year Luck Pillars and the years ahead. */
export const MatchPartAIntlSchema = z.object({ dayMasters: Body, elements: Body, pillars: Body, luck: Body });
export const MatchThemeIntlSchema = z.object({ clash: z.string(), care: z.string() });
/** Part 2: four themes for the year, how to treat each other, one thing to try, one sign to notice. No verdict (owner decision 2). */
export const MatchPartBIntlSchema = z.object({
  themes: z.array(MatchThemeIntlSchema),
  together: Body,
  avoid: Body,
  action: Body,
  observation: Body,
  followUps: z.array(z.string()),
});

export const MatchReadingIntlSchema = z.object({
  dayMasters: Section,
  elements: Section,
  pillars: Section,
  luck: Section,
  themes: z.array(z.object({ heading: z.string(), clash: z.string(), care: z.string() })),
  together: Section,
  avoid: Section,
  action: Section,
  observation: Section,
  followUps: z.array(z.string()),
});

export type MatchTeaserDraftIntl = z.infer<typeof MatchTeaserDraftIntlSchema>;
export type MatchPartAIntl = z.infer<typeof MatchPartAIntlSchema>;
export type MatchPartBIntl = z.infer<typeof MatchPartBIntlSchema>;
export type MatchReadingIntl = z.infer<typeof MatchReadingIntlSchema>;

export interface MatchPreviewIntl {
  facts: string[];
  summary: { heading: string; body: string };
  lockedToc: string[];
}
