/** A day in ms. */
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How long an English chapter takes follow-up questions after its reading (plan 2026-12-07 task 6.13): a standard one (saju,
 * tarot) its token's 7 days (lib/security/chapterToken.ts CHAPTER_TOKEN_TTL_MS), a premium one 30 (lib/premium/products.ts
 * PREMIUM_CHAPTER_TTL_MS). followupTtl.test.ts holds them equal, since an English page may import neither module.
 */
export const FOLLOW_UP_TTL_MS = { standard: 7 * DAY_MS, premium: 30 * DAY_MS } as const;
