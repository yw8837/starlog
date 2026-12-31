import type { Metadata } from "next";
import Link from "next/link";
import { Cat } from "@/components/characters/Cat";
import home from "@/components/home/home.module.css";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { ChevronIcon } from "@/components/home/icons";
import { Button } from "@/components/ui/Button";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { MESSAGES } from "@/lib/i18n/messages";
import pricing from "@/lib/i18n/messages/en/pricing.json";
import products from "@/lib/i18n/messages/en/products.json";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { shownPrice } from "@/lib/intlShownPrice";
import s from "./home.module.css";
import { LoginNotice } from "./LoginNotice";
import { SampleLink } from "./SampleLink";

/**
 * The English home (plan 2026-12-02 Stage 1.5). A build that does not route English builds a 404 here, not an English
 * page (next.config.ts also sends /en to the Korean 404 there).
 */
export async function generateMetadata(): Promise<Metadata> {
  const { site } = MESSAGES.en.common;
  return unroutedEnglishMetadata() ?? { title: site.name, description: site.tagline };
}

/** The three feature cards under the hero, each shown once its page is in the English scope (lib/i18n/scope.ts). */
const ROWS = [
  { path: "/birth-card", title: "rows.birthCard.title", body: "rows.birthCard.body", cta: "rows.birthCard.cta" },
  { path: "/saju/new", title: "rows.saju.title", body: "rows.saju.body", cta: "rows.saju.cta" },
  { path: "/saju/grade", title: "rows.grade.title", body: "rows.grade.body", cta: "rows.grade.cta" },
] as const;

/** The hero's one button: the one-card page (the hook of the Korean home). */
const NOW_PATH = "/now";

/** The readings of the product row, in the dollar table's order (lib/intlPrice.ts). */
const PRODUCT_IDS = Object.keys(INTL_USD_CENTS) as Array<keyof typeof INTL_USD_CENTS>;

/**
 * The hero card as on the Korean home's hook (components/home/home.module.css .hook: the headline as the one <h1>, the cat
 * Taronyang holding a card, the subline, the one primary button to /en/now, the free note under it), then the cards of the
 * free things whose pages are English (birth card, Four Pillars, grade card), each with one line of value. The English tab bar and footer are mounted here, after the guard, not in the
 * layout: they read English unconditionally, and the layout also wraps the Korean 404 of a closed build. No client
 * component here reads the `home` namespace, so it is not handed to LocaleProvider; `login` is, for LoginNotice, the line
 * a sign-in that came back here (/en?login=<flag>) says (review L1). In a build with the commerce pages on
 * (NEXT_PUBLIC_EN_COMMERCE_PAGES), one plain product row after the free rows' note, a block of its own under a visible heading
 * ("Readings and prices") so no paid item reads as free: each reading's name and price (lib/intlShownPrice.ts: dollars, or won only with Toss, design B6; never lib/pay), linking to its sample on
 * /en/pricing (following one sends sample_open, ./SampleLink.tsx); no lock and no buy button here (plan 2026-12-07 task 8.6, design 4: the home has no lock, only the product row).
 */
export default function EnHome() {
  assertEnglishRouted();
  const t = getT("en", "home");
  const rows = ROWS.filter((row) => inScope("en", row.path));
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky constellation />
      <EnTabBar path="/" active="home" />
      <main className={`page-col page-wide ${s.home}`}>
        <section className={home.hook} aria-labelledby="en-home-hook-title">
          <h1 id="en-home-hook-title" className={home.hookTitle}>
            <span className={home.hookLine}>{t("hero.line1")}</span> <span className={home.hookLine}>{t("hero.line2")}</span>{" "}
            <span className={home.hookLine}>{t("hero.line3")}</span>
          </h1>
          <span className={home.hookArt}>
            <span className={home.hookCat}>
              <Cat outfit="tarot" action="glow" size={76} reactOnTap={false} label={t("hero.cat")} />
            </span>
          </span>
          <p className={home.hookSub}>{t("hero.sub")}</p>
          {inScope("en", NOW_PATH) ? (
            <div className={home.hookGo}>
              <Button href={hrefIn("en", NOW_PATH)} block trailing="→">
                {t("hero.cta")}
              </Button>
            </div>
          ) : null}
          <p className={home.hookNote}>{t("note")}</p>
        </section>
        <LocaleProvider locale="en" messages={pickMessages("en", ["login"])}>
          <LoginNotice className={`${home.intro} ${s.note}`} />
        </LocaleProvider>
        {rows.length > 0 ? (
          <ul className={s.cards} aria-label={t("rows.label")}>
            {rows.map((row) => (
              <li key={row.path}>
                <Link href={hrefIn("en", row.path)} className={s.card}>
                  <strong className={s.cardTitle}>{t(row.title)}</strong>
                  <span className={s.cardBody} data-card-body="">
                    {t(row.body)}
                  </span>
                  <span className={s.cardGo}>
                    <span data-card-go="">{t(row.cta)}</span>
                    <ChevronIcon size={16} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {enCommercePages() ? (
          <section aria-labelledby="en-home-products" data-en-products="">
            <h2 id="en-home-products" className={home.intro}>
              {pricing.listLabel}
            </h2>
            <ul className={s.rows} aria-labelledby="en-home-products">
              {PRODUCT_IDS.map((id) => (
                <li key={id}>
                  <SampleLink href={hrefIn("en", `/pricing#sample-${id}`)} itemId={id} className={home.thinLine}>
                    <span>
                      <strong className={home.thinLineTitle}>{products[id].name}</strong> · {shownPrice(id)}
                    </span>
                    <ChevronIcon size={16} />
                  </SampleLink>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
      <EnFooter path="/" />
    </div>
  );
}
