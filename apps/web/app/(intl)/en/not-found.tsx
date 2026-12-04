import type { Metadata } from "next";
import { Rabbit } from "@/components/characters/Rabbit";
import { NightSky } from "@/components/sky/NightSky";
import { Button } from "@/components/ui/Button";
import { unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { routedLocales } from "@/lib/i18n/locales";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seo";
import KoNotFound from "../../(ko)/not-found";
import s from "../../(ko)/not-found.module.css";

/**
 * Every notFound() under /en (the /en/… catch-all's included): the Korean 404's atoms and styles, in English, one way
 * home. Its own closed-build guard (lib/i18n/enRouted.test.ts allows this file for not-found.test.tsx): in a build that
 * does not route English, should the /en rewrite ever be bypassed, it is the Korean 404 itself, title included.
 */
export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? englishMetadata();
}

function englishMetadata(): Metadata {
  const t = getT("en", "common");
  return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
}

export default function EnNotFound() {
  if (!routedLocales().includes("en")) return <KoNotFound />;
  const t = getT("en", "common");
  const e = getT("en", "error");
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className={`page-col ${s.page}`}>
        <Rabbit outfit="tarot" expression="surprise" size={150} reactOnTap={false} label={e("rabbit")} />
        <h1 className={s.title}>{t("notFound.title")}</h1>
        <p className={s.text}>{t("notFound.body")}</p>
        <Button href={hrefIn("en", "/")} block>
          {t("notFound.home")}
        </Button>
      </main>
    </div>
  );
}
