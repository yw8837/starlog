import type { Metadata } from "next";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import myReadings from "@/lib/i18n/messages/en/myReadings.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import { NOINDEX } from "@/lib/seoMeta";
import { EnAccountView } from "./EnAccountView";
import { EnOrderHistory } from "./EnOrderHistory";
import { EnReadingList } from "./EnReadingList";

export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: `${getT("en", "account")("title")} · ${getT("en", "common")("site.name")}`, robots: NOINDEX };
}

const str = (value: unknown) => (typeof value === "string" ? value : undefined);

/**
 * The English account page (plan 2026-12-02 Stage 1.6), on the Korean account screen's path (/me, so its 한국어 link
 * lands there, R7): how the account signs in, sign out, and deleting the account through the existing API
 * (EnAccountView). The ?login=, ?delete= and ?account= flags the auth routes bring back are said in English there.
 * Deleting explains, in English, what it refunds (EnDeleteNotice, plan 2026-12-07 task 7.6). In a build with
 * NEXT_PUBLIC_EN_COMMERCE_PAGES on, what is paid for and not opened yet with Open, and the English readings saved, each to
 * its chapter (EnReadingList, review B2), then the English purchases (EnOrderHistory, task 7.4).
 */
export default async function EnMePage({ searchParams }: PageProps<"/en/me">) {
  assertEnglishRouted();
  const query = await searchParams;
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky fixed seed={31} />
      <EnTabBar path="/me" />
      <main className="page-col page-wide">
        <LocaleProvider locale="en" messages={pickMessages("en", ["account", "login"])}>
          <EnAccountView
            status={{ account: str(query.account), delete: str(query.delete), login: str(query.login) }}
            deleteNotice={{ copy: pay.deleteNotice, products }}
          />
        </LocaleProvider>
        {enCommercePages() ? (
          <>
            <EnReadingList copy={myReadings} products={products} onHold={pay.orders.held} />
            <EnOrderHistory copy={pay} products={products} errors={api} />
          </>
        ) : null}
      </main>
      <EnFooter path="/me" />
    </div>
  );
}
