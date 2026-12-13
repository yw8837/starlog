import "server-only";
import { formatMoney } from "@/lib/i18n/money";
import { INTL_USD_CENTS, builtIntlCurrency, type CurrencyCode } from "@/lib/intlPrice";

/**
 * The prices the English pages show (plan 2026-12-07 task 10.1, design B6), for their server components only. In a build made
 * with STARLOG_INTL_PROVIDER=toss every English price is the Korean price in won, shown as ₩ only (a dollar conversion would
 * differ from the charge); otherwise (dodo, or none yet) the dollar table, exactly as before.
 * The currency is the one baked into the build (lib/intlPrice.ts builtIntlCurrency), never the runtime secret: a page built
 * ahead (the home, /en/pricing, the locks' pages, the premium landings) and one rendered per request show the same. When the
 * runtime provider's currency is another, English sales are closed (lib/pay/mode.ts intlSalesOpen), so no price shown is
 * ever charged in another currency.
 */

export type IntlProductId = keyof typeof INTL_USD_CENTS;

/**
 * Each product's Korean price in won, as the Korean price table holds it (lib/config.ts, read by lib/pay/catalog.ts):
 * what Toss charges an English order (lib/pay/price.ts priceFor reads the catalog itself). English pages may not import that
 * table (lib/i18n/enLinks.test.tsx), so it is repeated here; lib/pay/price.test.ts holds the two equal.
 */
export const INTL_KRW = { tarot: 2900, saju: 4900, "tarot-deep": 7900, match: 7900, "newyear-2027": 14900, "set-2027": 18900 } as const satisfies Record<
  IntlProductId,
  number
>;

/** What the English pages show prices in: won in a build for Toss, dollars otherwise. */
export function shownCurrency(): CurrencyCode {
  return builtIntlCurrency();
}

/** A product's shown price in the smallest unit of `currency` (원, cents). */
export function shownAmount(id: IntlProductId, currency: CurrencyCode = shownCurrency()): number {
  return currency === "KRW" ? INTL_KRW[id] : INTL_USD_CENTS[id];
}

/** A shown amount (a price, or the set's saving) formatted for the English pages in `currency`. */
export function shownMoney(amount: number, currency: CurrencyCode = shownCurrency()): string {
  return formatMoney(amount, currency, "en");
}

/** A product's shown price, formatted: "$3.99", or "₩2,900" in a build for Toss. */
export function shownPrice(id: IntlProductId, currency: CurrencyCode = shownCurrency()): string {
  return shownMoney(shownAmount(id, currency), currency);
}
