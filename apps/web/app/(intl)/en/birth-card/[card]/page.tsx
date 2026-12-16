import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnFreeResultView } from "@/components/pay/EnFunnel";
import { EnLock } from "@/components/pay/EnLock";
import { EnPricingCta } from "@/components/pay/EnPricingCta";
import { NightSky } from "@/components/sky/NightSky";
import { TarotCard } from "@/components/tarot/TarotCard";
import { Button } from "@/components/ui/Button";
import { BIRTH_CARDS, BIRTH_CARD_PATH, birthCardOgPath, birthCardPath, pairCardOf } from "@/lib/birthCard";
import { EN_OG_QUERY, birthCardsIn, type BirthCardText } from "@/lib/birthCard.en";
import { SITE } from "@/lib/config";
import { enOrigin } from "@/lib/i18n/enHost";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { publicLocales } from "@/lib/i18n/locales";
import { enAlternates } from "@/lib/i18n/enAlternates";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { pickMessages } from "@/lib/i18n/translate";
import { NOINDEX } from "@/lib/seoMeta";
import { BackLink } from "../BackLink";
import { EnBirthCardForm } from "../EnBirthCardForm";
import { EnShareButton } from "../EnShareButton";
import s from "../birthCard.module.css";

const SAJU_NEW_PATH = "/saju/new";
const NOW_PATH = "/now";

/** Built ahead, and rendered on demand when the built copy cannot be read, as the Korean page (HKG, 2026-10-28). */
export const dynamicParams = true;

export function generateStaticParams() {
  return BIRTH_CARDS.map((card) => ({ card: card.slug }));
}

const findCard = (slug: string): BirthCardText | undefined => birthCardsIn("en").find((card) => card.slug === slug);

/** The English 404's title (../../not-found.tsx), for a slug that is no card. */
function notFoundMetadata(): Metadata {
  const t = getT("en", "common");
  return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
}

/**
 * The card's own title, description, canonical and preview (its Starlog face in English lettering and English name, /api/og/birth-card/<slug>?lang=en&deck=starlog-en).
 * Robots: the layout's noindex while English is a preview; once English is public, noindex but followed, as the Korean
 * result pages are (a metadata `robots` replaces the layout's, so it is set only then).
 */
export async function generateMetadata({ params }: PageProps<"/en/birth-card/[card]">): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const card = findCard((await params).card);
  if (!card) return notFoundMetadata();
  const t = getT("en", "birthCard");
  const site = getT("en", "common")("site.name");
  const title = t("title");
  const path = hrefIn("en", birthCardPath(card.slug));
  const description = t("meta.card", { title, card: `${card.roman} ${card.name}`, traits: card.traits.map((trait) => trait.replace(/\.$/, "")).join(". ") });
  const image = { url: `${birthCardOgPath(card.slug)}${EN_OG_QUERY}`, width: 1200, height: 630, alt: t("meta.imageAlt", { title, card: card.name, site }) };
  return {
    title: `${title} · ${card.name}`,
    description,
    alternates: enAlternates(birthCardPath(card.slug)),
    openGraph: { type: "website", url: path, siteName: site, images: [image] },
    ...(publicLocales().includes("en") ? { robots: { index: false, follow: true } } : {}),
  };
}

/**
 * One English birth card (plan 2026-12-02 Stage 2.3), app/(ko)/birth-card/[card]/page.tsx in English: the Starlog deck's face
 * in English lettering (starlog-en) and the English name, the draft lines of content/i18n/en/birthCards.json, the pair card, Share (no Kakao) and the form
 * below (#find). Not here until their pages are English: the reading the Korean page's gold button and nudge lead to,
 * 지금의 한 장 and the card's guide. The guard first, like every page here.
 */
export default async function EnBirthCardResultPage({ params }: PageProps<"/en/birth-card/[card]">) {
  assertEnglishRouted();
  const card = findCard((await params).card);
  if (!card) notFound();
  const cards = birthCardsIn("en");
  const pairNumber = pairCardOf(BIRTH_CARDS[card.number]!)?.number;
  const pair = pairNumber === undefined ? undefined : cards[pairNumber];
  const t = getT("en", "birthCard");
  const site = getT("en", "common")("site.name");
  const path = birthCardPath(card.slug);
  const crumbs = [
    { name: site, path: "/" },
    { name: t("title"), path: BIRTH_CARD_PATH },
    { name: card.name, path },
  ];
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name, item: `${enOrigin() ?? SITE.url}${hrefIn("en", crumb.path)}` })),
  };
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={card.number + 30} />
      <LocaleProvider locale="en" messages={pickMessages("en", ["birthCard"])}>
        <main className={`page-col ${s.screen}`}>
          {/* lib/jsonld.ts is not used here: it imports lib/guide (lib/i18n/enLinks.test.tsx). */}
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />
          <BackLink href={hrefIn("en", BIRTH_CARD_PATH)} label={t("card.back")} />

          <section className={s.result} aria-labelledby="birth-card-name">
            <p className={s.eyebrow}>{t("title")}</p>
            <h1 id="birth-card-name" className={s.name}>
              <span className={s.roman}>{card.roman}</span> {card.name}
            </h1>
            <TarotCard cardId={card.cardId} faceUp deck="starlog-en" size="lg" alt={t("card.faceAlt", { card: card.name })} className={s.face} imageSizes="200px" loading="eager" />

            <div className={s.panel}>
              <h2 id="birth-card-traits" className={s.panelTitle}>
                {t("card.traits")}
              </h2>
              <ul className={s.traits} aria-labelledby="birth-card-traits">
                {card.traits.map((trait) => (
                  <li key={trait}>{trait}</li>
                ))}
              </ul>
              <h2 className={s.panelTitle}>{t("card.asks")}</h2>
              <p className={s.asks}>{card.asks}</p>
            </div>

            {pair ? (
              <section className={s.pair} aria-labelledby="birth-card-pair">
                <h2 id="birth-card-pair" className={s.panelTitle}>
                  {t("card.pair")}
                </h2>
                <p className={s.pairHow}>{t("card.pairHow", { sum: [...String(card.number)].join("+"), number: pair.number })}</p>
                <Link href={hrefIn("en", birthCardPath(pair.slug))} className={s.pairLink}>
                  <TarotCard cardId={pair.cardId} faceUp deck="starlog-en" size="sm" className={s.pairFace} imageSizes="56px" />
                  <span className={s.pairText}>
                    <span className={s.pairName}>
                      <span className={s.roman}>{pair.roman}</span> {pair.name}
                    </span>
                    <span className={s.pairTrait}>{pair.traits[0]}</span>
                  </span>
                  <span className={s.pairArrow} aria-hidden="true">
                    →
                  </span>
                </Link>
              </section>
            ) : null}

            <div className={s.actions}>
              <div className={s.share}>
                <EnShareButton title={site} text={t("card.shareText", { card: card.name, site })} url={`${enOrigin() ?? SITE.url}${hrefIn("en", path)}`} />
              </div>
              <Button href={hrefIn("en", `${path}#find`)} variant="secondary" block>
                {t("card.friend")}
              </Button>
              {inScope("en", SAJU_NEW_PATH) ? (
                <Button href={hrefIn("en", SAJU_NEW_PATH)} variant="secondary" block trailing="→">
                  {t("card.chart")}
                </Button>
              ) : null}
              {inScope("en", NOW_PATH) ? (
                <Button href={hrefIn("en", NOW_PATH)} variant="secondary" block trailing="→">
                  {t("card.now")}
                </Button>
              ) : null}
            </div>
          </section>

          <EnLock spot="birthCard" path={path} />
          <EnPricingCta tool="birth_card" />
          <EnFreeResultView key={card.slug} tool="birth_card" />

          <section id="find" className={`${s.block} ${s.find}`} aria-labelledby="birth-card-find-title">
            <h2 id="birth-card-find-title" className={s.blockTitle}>
              {t("card.findTitle")}
            </h2>
            <p className={s.prose}>{t("card.findLead")}</p>
            <EnBirthCardForm id="birth-card-find" primary={false} />
          </section>

          <p className={s.note}>{t("note")}</p>
        </main>
      </LocaleProvider>
      <EnFooter path={path} />
    </div>
  );
}
