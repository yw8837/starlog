import type { Metadata } from "next";
import Link from "next/link";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { BIRTH_CARD_PATH, birthCardPath } from "@/lib/birthCard";
import { birthCardsIn } from "@/lib/birthCard.en";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { enAlternates } from "@/lib/i18n/enAlternates";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import { BackLink } from "./BackLink";
import { EnBirthCardForm } from "./EnBirthCardForm";
import s from "./birthCard.module.css";

/** Robots are the layout's: noindex while English is a preview. The site's picture, as on the Korean hub. */
export async function generateMetadata(): Promise<Metadata> {
  const t = getT("en", "birthCard");
  return unroutedEnglishMetadata() ?? { title: t("meta.title", { title: t("title") }), description: t("meta.description"), alternates: enAlternates(BIRTH_CARD_PATH) };
}

/**
 * The English birth card hub (plan 2026-12-02 Stage 2.3), app/(ko)/birth-card/page.tsx in English: the date fields
 * (solar only), how the card is found (no lunar sentence), and the 22 cards with their English names. The form
 * sends the visitor to /en/birth-card/<slug>; the date never leaves the browser. The guard first, like every page here.
 */
export default function EnBirthCardPage() {
  assertEnglishRouted();
  const t = getT("en", "birthCard");
  const cards = birthCardsIn("en");
  const name = (number: number) => cards[number]?.name ?? "";
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={22} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href={hrefIn("en", "/")} label={t("hub.back")} />
        <div className={s.intro}>
          <h1 className={s.heading}>
            <span className={s.title}>{t("title")}</span> <span className={s.sub}>{t("hub.sub")}</span>
          </h1>
          <p className={s.lead}>{t("hub.lead")}</p>
        </div>

        <LocaleProvider locale="en" messages={pickMessages("en", ["birthCard"])}>
          <EnBirthCardForm id="birth-card" />
        </LocaleProvider>

        <section className={s.block} aria-labelledby="birth-card-how">
          <h2 id="birth-card-how" className={s.blockTitle}>
            {t("hub.howTitle")}
          </h2>
          <p className={s.prose}>{t("hub.how", { fool: name(0) })}</p>
          <p className={s.example}>{t("hub.example.empress", { card: name(3) })}</p>
          <p className={s.example}>{t("hub.example.fool", { card: name(0) })}</p>
          <p className={s.prose}>{t("hub.pair", { sun: name(19), wheel: name(10) })}</p>
        </section>

        <nav className={s.block} aria-labelledby="birth-card-all">
          <h2 id="birth-card-all" className={s.blockTitle}>
            {t("hub.all")}
          </h2>
          <ul className={s.cardList}>
            {cards.map((card) => (
              <li key={card.slug}>
                {/* 22 links on one screen: fetched when tapped, not all at once on load. */}
                <Link href={hrefIn("en", birthCardPath(card.slug))} className={s.cardLink} prefetch={false}>
                  <span className={s.cardRoman}>{card.roman}</span>
                  <span className={s.cardText}>
                    {card.name}
                    <span className={s.cardTrait}>{card.traits[0]}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <p className={s.note}>{t("note")}</p>
      </main>
      <EnFooter path={BIRTH_CARD_PATH} />
    </div>
  );
}
