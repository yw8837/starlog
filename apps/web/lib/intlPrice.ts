/**
 * Dollar prices of the English launch (design 3.1, 3.2), in cents, keyed by the catalog's product ids (lib/pay/price.test.ts
 * holds the keys equal). Outside lib/pay and free of imports on purpose: English pages may not reach lib/pay or the Korean price table
 * (lib/i18n/enLinks.test.tsx), and they read their prices here; the server reads them through lib/pay/price.ts.
 * A price changes here and in the Dodo dashboard together (design 3.2).
 */

export type CurrencyCode = "KRW" | "USD";

export const INTL_USD_CENTS = { tarot: 399, saju: 999, "tarot-deep": 799, match: 999, "newyear-2027": 1299, "set-2027": 1999 } as const;

/**
 * Who takes English payments (`STARLOG_INTL_PROVIDER`): Dodo, Toss (the alternate, in won: design B6), or nobody yet. Read
 * here so next.config.ts can bake the build's shown currency from it (builtIntlCurrency, plan 2026-12-07 task 10.1);
 * lib/pay/mode.ts intlProvider answers the server with this same reading at run time.
 */
export function intlProviderOf(env: NodeJS.ProcessEnv): "dodo" | "toss" | null {
  const value = env.STARLOG_INTL_PROVIDER?.trim().toLowerCase();
  return value === "dodo" || value === "toss" ? value : null;
}

/** The currency a provider takes English payments in: won through Toss, dollars through Dodo (and while there is none yet). */
export function intlPriceCurrencyFor(env: NodeJS.ProcessEnv): CurrencyCode {
  return intlProviderOf(env) === "toss" ? "KRW" : "USD";
}

/**
 * The currency the English pages of this build show prices in (design B6, review S2): NEXT_PUBLIC_INTL_PRICE_CURRENCY, which
 * next.config.ts sets from the build's own STARLOG_INTL_PROVIDER (intlPriceCurrencyFor) and Next inlines into the bundle, so
 * a prebuilt page and the server agree on what was built whatever the runtime secret says. Anything but KRW (unset included,
 * as in tests) is dollars. The runtime provider closes English sales when its currency differs (lib/pay/mode.ts intlSalesOpen).
 */
export function builtIntlCurrency(value: string | undefined = process.env.NEXT_PUBLIC_INTL_PRICE_CURRENCY): CurrencyCode {
  return value === "KRW" ? "KRW" : "USD";
}
