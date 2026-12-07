/**
 * Dollar prices of the English launch (design 3.1, 3.2), in cents, keyed by the catalog's product ids (lib/pay/price.test.ts
 * holds the keys equal). Outside lib/pay and free of imports on purpose: English pages may not reach lib/pay or the Korean price table
 * (lib/i18n/enLinks.test.tsx), and they read their prices here; the server reads them through lib/pay/price.ts.
 * A price changes here and in the Dodo dashboard together (design 3.2).
 */

export type CurrencyCode = "KRW" | "USD";

export const INTL_USD_CENTS = { tarot: 399, saju: 999, "tarot-deep": 799, match: 999, "newyear-2027": 1299, "set-2027": 1999 } as const;
