import type { Metadata } from "next";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import { NOINDEX } from "@/lib/seoMeta";
import { EnAccountView } from "./EnAccountView";

export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: `${getT("en", "account")("title")} · ${getT("en", "common")("site.name")}`, robots: NOINDEX };
}

const str = (value: unknown) => (typeof value === "string" ? value : undefined);

/**
 * The English account page (plan 2026-12-02 Stage 1.6), on the Korean account screen's path (/me, so its 한국어 link
 * lands there, R7): how the account signs in, sign out, and deleting the account through the existing API
 * (EnAccountView). The ?login=, ?delete= and ?account= flags the auth routes bring back are said in English there.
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
          <EnAccountView status={{ account: str(query.account), delete: str(query.delete), login: str(query.login) }} />
        </LocaleProvider>
      </main>
      <EnFooter path="/me" />
    </div>
  );
}
