"use client";

import { Rabbit } from "@/components/characters/Rabbit";
import { useLocale, useT } from "@/components/i18n/LocaleProvider";
import { NightSky } from "@/components/sky/NightSky";
import { Button } from "@/components/ui/Button";
import { hrefIn } from "@/lib/i18n/scope";
import koCommon from "@/lib/i18n/messages/ko/common.json";
import koError from "@/lib/i18n/messages/ko/error.json";
import s from "../../(ko)/not-found.module.css";

type Props = { error: Error & { digest?: string }; retry: () => void };

/**
 * A page under /en that breaks while it is shown: the Korean error screen's atoms, in English, a retry and one way home;
 * never indexed. Its own closed-build guard (lib/i18n/enRouted.test.ts allows this file for error.test.tsx): it holds no
 * English, and reads it from the layout's LocaleProvider, which only a build that routes English fills (the server reads
 * the flags). Anywhere else, should the /en rewrite ever be bypassed, the same screen reads the Korean error screen's
 * words (messages/ko, the useT fallback) and goes home to /. Not app/(ko)/error.tsx itself: its Footer would bring the
 * price, premium and guide modules into this chunk (lib/i18n/enLinks.test.tsx follows the imports).
 */
export default function EnPageError({ retry }: Props) {
  const t = useT("error", koError);
  const site = useT("common", koCommon)("site.name");
  const home = useLocale() === "en" ? hrefIn("en", "/") : "/";
  return (
    <div className="page-shell">
      <title>{t("pageTitle", { site })}</title>
      <meta name="robots" content="noindex, nofollow" />
      <NightSky fixed moon={false} />
      <main className={`page-col ${s.page}`}>
        <Rabbit outfit="tarot" expression="surprise" size={150} reactOnTap={false} label={t("rabbit")} />
        <h1 className={s.title}>{t("title")}</h1>
        <p className={s.text}>{t("body")}</p>
        <Button block onClick={() => retry()}>
          {t("retry")}
        </Button>
        <Button href={home} variant="ghost" size="md" block>
          {t("home")}
        </Button>
      </main>
    </div>
  );
}
