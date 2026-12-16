import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { NightSky } from "@/components/sky/NightSky";
import { safeReturnTo } from "@/lib/account/returnTo";
import { enHost, enPublicPath } from "@/lib/i18n/enHost";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { localePath, splitLocale } from "@/lib/i18n/paths";
import { inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import { paymentsMode } from "@/lib/paymentsMode";
import { NOINDEX } from "@/lib/seoMeta";
import { GoogleFirstPanel } from "./GoogleFirstPanel";

export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: `${getT("en", "login")("label")} · ${getT("en", "common")("site.name")}`, robots: NOINDEX };
}

/**
 * Where the sign-in comes back to, and where its back arrow goes: `next` when it is an English page in the scope other
 * than this one (its query kept), else the English home. An English screen links nothing outside the scope. On the
 * English host (lib/i18n/enHost.ts) every path is English and the /en form comes back without its prefix.
 */
function englishNext(value: unknown): string {
  const next = safeReturnTo(typeof value === "string" ? value : null);
  const bare = next.split("?")[0] ?? "";
  const { locale, path } = splitLocale(bare, enHost() !== null);
  return locale === "en" && path !== "/login" && inScope("en", path) ? localePath("en", path) + next.slice(bare.length) : enPublicPath("/");
}

/**
 * The English sign-in (plan 2026-12-02 Stage 1.6): Google first and only (GoogleFirstPanel). Like app/(ko)/login/page.tsx,
 * a 404 while payments are off (STARLOG_PAYMENTS, read at request time: hence connection()), through lib/paymentsMode.ts,
 * as no English page may reach lib/pay. No tab bar or footer, as on the Korean sign-in.
 */
export default async function EnLoginPage({ searchParams }: PageProps<"/en/login">) {
  assertEnglishRouted();
  await connection();
  if (paymentsMode() === "off") notFound();
  const query = await searchParams;
  return (
    <div className="page-shell">
      <NightSky fixed glow="center" />
      <main className="page-col">
        <LocaleProvider locale="en" messages={pickMessages("en", ["login"])}>
          <GoogleFirstPanel next={englishNext(query.next)} status={typeof query.login === "string" ? query.login : null} />
        </LocaleProvider>
      </main>
    </div>
  );
}
