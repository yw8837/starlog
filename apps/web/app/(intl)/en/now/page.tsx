import type { Metadata } from "next";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnLock } from "@/components/pay/EnLock";
import { EnPricingCta } from "@/components/pay/EnPricingCta";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { enAlternates } from "@/lib/i18n/enAlternates";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import { NowOracleEn } from "./NowOracleEn";

const NOW_PATH = "/now";

/** Robots are the layout's: noindex while English is a preview. */
export async function generateMetadata(): Promise<Metadata> {
  const t = getT("en", "now");
  return unroutedEnglishMetadata() ?? { title: t("meta.title"), description: t("meta.description"), alternates: enAlternates(NOW_PATH) };
}

/**
 * The English 지금의 한 장 (plan 2026-12-02 Stage 3.5): app/(ko)/now/page.tsx in English, with the English page's own
 * NowOracleEn (the Starlog deck in English lettering, the English DB and helplines) and no tool guide. The guard first, like every page here.
 */
export default function EnNowPage() {
  assertEnglishRouted();
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className="page-col">
        <LocaleProvider locale="en" messages={pickMessages("en", ["now"])}>
          <NowOracleEn lock={<EnLock spot="now" path={NOW_PATH} />} pricing={<EnPricingCta tool="now" />} />
        </LocaleProvider>
      </main>
      <EnFooter path={NOW_PATH} />
    </div>
  );
}
