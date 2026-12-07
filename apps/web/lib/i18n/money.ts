import type { CurrencyCode } from "@/lib/intlPrice";
import { LOCALE_INFO, type Locale } from "./locales";

/**
 * Money on the English screens (design 3.2): `amount` in the currency's smallest unit, as orders store it (원, cents).
 * Korean screens keep their own 원 formatter (lib/config.ts) and formatKrw (lib/i18n/intl.ts), which this does not replace.
 */

const MINOR_DIGITS: Readonly<Record<CurrencyCode, number>> = { KRW: 0, USD: 2 };

export function formatMoney(amount: number, currencyCode: CurrencyCode, locale: Locale): string {
  return new Intl.NumberFormat(LOCALE_INFO[locale].intl, { style: "currency", currency: currencyCode }).format(amount / 10 ** MINOR_DIGITS[currencyCode]);
}
