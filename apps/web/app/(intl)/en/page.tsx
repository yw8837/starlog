import type { Metadata } from "next";
import Link from "next/link";
import { Cat } from "@/components/characters/Cat";
import home from "@/components/home/home.module.css";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { ChevronIcon } from "@/components/home/icons";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { MESSAGES } from "@/lib/i18n/messages";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import s from "./home.module.css";
import { LoginNotice } from "./LoginNotice";

/**
 * The English home (plan 2026-12-02 Stage 1.5). A build that does not route English builds a 404 here, not an English
 * page (next.config.ts also sends /en to the Korean 404 there).
 */
export async function generateMetadata(): Promise<Metadata> {
  const { site } = MESSAGES.en.common;
  return unroutedEnglishMetadata() ?? { title: site.name, description: site.tagline };
}

/** The rows, each shown once its page is in the English scope (lib/i18n/scope.ts): none today. */
const ROWS = [
  { path: "/now", title: "rows.now.title", body: "rows.now.body" },
  { path: "/birth-card", title: "rows.birthCard.title", body: "rows.birthCard.body" },
  { path: "/saju/new", title: "rows.saju.title", body: "rows.saju.body" },
  { path: "/saju/grade", title: "rows.grade.title", body: "rows.grade.body" },
] as const;

/**
 * The hero (the site's name as the one <h1>, one line, and the cat Taroro holding a card as on the Korean home's hook), the rows
 * of the free things whose pages are English (the one-card hook, birth card, Four Pillars, grade card), and the one-line
 * note: free, no sign-up, fixed rules. The English tab bar and footer are mounted here, after the guard, not in the
 * layout: they read English unconditionally, and the layout also wraps the Korean 404 of a closed build. No client
 * component here reads the `home` namespace, so it is not handed to LocaleProvider; `login` is, for LoginNotice, the line
 * a sign-in that came back here (/en?login=<flag>) says (review L1).
 */
export default function EnHome() {
  assertEnglishRouted();
  const { site } = MESSAGES.en.common;
  const t = getT("en", "home");
  const rows = ROWS.filter((row) => inScope("en", row.path));
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky constellation />
      <EnTabBar path="/" active="home" />
      <main className={`page-col page-wide ${s.home}`}>
        <section className={s.hero}>
          <Cat outfit="tarot" action="glow" size={120} reactOnTap={false} label={t("hero.cat")} />
          <h1>{site.name}</h1>
          <p className={s.line}>{t("hero.line")}</p>
        </section>
        <LocaleProvider locale="en" messages={pickMessages("en", ["login"])}>
          <LoginNotice className={`${home.intro} ${s.note}`} />
        </LocaleProvider>
        {rows.length > 0 ? (
          <ul className={s.rows} aria-label={t("rows.label")}>
            {rows.map((row) => (
              <li key={row.path}>
                <Link href={hrefIn("en", row.path)} className={home.thinLine}>
                  <span>
                    <strong className={home.thinLineTitle}>{t(row.title)}</strong> · {t(row.body)}
                  </span>
                  <ChevronIcon size={16} />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <p className={`${home.intro} ${s.note}`}>{t("note")}</p>
      </main>
      <EnFooter path="/" />
    </div>
  );
}
