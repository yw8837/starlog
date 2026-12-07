/**
 * English reading drafts (plan 2026-12-07 task 6.3; the plan's `intlSchemas.ts`, named so lib/i18n/koImports.test.ts's
 * `lib/ai/*Intl.ts` pattern covers it). The tarot, saju, deep-tarot and follow-up drafts keep the Korean shapes, so the result
 * screens render both languages from one shape; the English compatibility and new-year parts are designed anew in tasks 6.5 and
 * 6.6 and get their schemas there. Lengths and content rules are the English validators' (validateIntl.ts,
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
export { DeepPartASchema as DeepPartAIntlSchema, DeepPartBSchema as DeepPartBIntlSchema, DeepTeaserDraftSchema as DeepTeaserDraftIntlSchema } from "./premiumSchemas";

export type {
  FollowUpAnswer as FollowUpAnswerIntl,
  SajuGlance as SajuGlanceIntl,
  SajuReading as SajuReadingIntl,
  SajuTeaserDraft as SajuTeaserDraftIntl,
  TarotReading as TarotReadingIntl,
  TarotTeaserDraft as TarotTeaserDraftIntl,
} from "./schemas";
export type { DeepPartA as DeepPartAIntl, DeepPartB as DeepPartBIntl, DeepTeaserDraft as DeepTeaserDraftIntl } from "./premiumSchemas";
