/**
 * The English saju prompt's example sentences (plan 2026-12-07 task 6.4; Korean prompts/saju.ts SAJU_VOICE_EXAMPLES). They show the
 * voice, ground first: the pillar or the count, then what it shows. The bracketed slots are filled from the facts. The prompt says
 * not to copy them, and validateSajuIntl.ts exampleReuseViolationsIntl (KW-10) checks that a reading has not. No "server-only":
 * the validator reads them.
 */
export const SAJU_VOICE_EXAMPLES_EN: readonly string[] = Object.freeze([
  "Your Day Master is [the Day Master in plain words], so you tend to warm a room before you say a word, and quiet weeks can feel heavier to you than busy ones.",
  "[An element in plain words] shows up [the count] times in your chart, which is why you tend to push ahead on your own and only later notice that you skipped asking for help.",
]);
