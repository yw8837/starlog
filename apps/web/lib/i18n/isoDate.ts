import { koreanDate } from "@/lib/legal";
import { LOCALE_INFO, type Locale } from "./locales";

/**
 * A calendar date ("2026-10-01"): 시행일, published and updated dates. Korean through lib/legal.ts koreanDate, byte for byte.
 * A module of its own, re-exported by intl.ts: intl.ts imports the Korean price formatter of lib/config.ts for formatKrw,
 * which no English page may reach (lib/i18n/enLinks.test.tsx), while the English policies show their 시행일 with this.
 */
export function formatIsoDate(locale: Locale, iso: string): string {
  if (locale === "ko") return koreanDate(iso);
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { dateStyle: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}
