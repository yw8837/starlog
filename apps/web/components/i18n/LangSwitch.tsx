import { LOCALE_INFO } from "@/lib/i18n/locales";
import { switchPath } from "@/lib/i18n/paths";

/**
 * The 한국어 link of the English pages (plan 2026-12-02 Stage 1.4, R7): the same page in Korean, in the English header
 * (desktop) and footer. A plain <a>, not next/link: the Korean page has another root layout, so it is a full page load
 * anyway. Marked Korean (hreflang, lang), which is how lib/i18n/enLinkRule.ts enLinkAllowed lets it through; every English path exists
 * in Korean (LangSwitch.test.tsx). No language UI on Korean screens.
 */
export function LangSwitch({ barePath, className }: { barePath: string; className?: string }) {
  return (
    <a href={switchPath(barePath, "ko")} hrefLang="ko" lang="ko" className={className}>
      {LOCALE_INFO.ko.endonym}
    </a>
  );
}
