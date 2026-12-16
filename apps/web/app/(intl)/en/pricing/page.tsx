import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnFooter } from "@/components/layout/Footer.en";
import legal from "@/components/legal/legal.module.css";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { EnNotifyForm } from "@/components/notify/NotifyForm.en";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages, enNotify } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import pricing from "@/lib/i18n/messages/en/pricing.json";
import products from "@/lib/i18n/messages/en/products.json";
import { formatMoney } from "@/lib/i18n/money";
import { sampleEn } from "@/lib/i18n/samples.en";
import { getT } from "@/lib/i18n/server";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { shownAmount, shownCurrency } from "@/lib/intlShownPrice";
import { NOINDEX } from "@/lib/seoMeta";
import s from "../policy.module.css";

type ProductId = keyof typeof INTL_USD_CENTS;
/** The dollar table's order (lib/intlPrice.ts), which messages/en/products.json follows (commerce.test.ts holds them equal). */
const IDS = Object.keys(INTL_USD_CENTS) as ProductId[];
const PATH = "/pricing";

/** A row's sample reading (task 8.1), labelled as one; nothing for the set. */
function Sample({ id }: { id: ProductId }) {
  const sample = sampleEn(id);
  if (!sample) return null;
  return (
    <figure className={s.sample}>
      <figcaption>{sample.label}</figcaption>
      <p>{sample.setup}</p>
      {sample.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </figure>
  );
}

/** Robots are the layout's: noindex while English is a preview. The English 404's title while the commerce pages are off. */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${pricing.title} · ${t("site.name")}` };
}

/**
 * /en/pricing (plan 2026-12-07 task 1.6, design 9.1), only in a build with NEXT_PUBLIC_EN_COMMERCE_PAGES on: the six readings
 * with their prices through formatMoney as the English pages show them (lib/intlShownPrice.ts: dollars from INTL_USD_CENTS, or
 * with Toss the won price only and "Charged in Korean won." under the lead, design B6; never lib/pay or the Korean price
 * table, enLinks.test.tsx),
 * each row the `#sample-<id>` anchor, with its sample reading from lib/i18n/samples.en.ts after the price (task 8.1; the set has
 * none of its own: it is two of the others), the disclaimer, and the launch-notify form in a
 * build with NEXT_PUBLIC_EN_NOTIFY on. No buy button in any build: who may buy is the server's to say (design 10). No refund
 * summary until the English refund policy is approved (task 1.7). The policy pages' styles and the Korean /pricing's glass
 * cards and gold price (components/legal/legal.module.css), no stylesheet of its own.
 */
export default async function EnPricingPage() {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const readings = IDS.map((id) => ({ id, name: products[id].name }));
  const currency = shownCurrency();
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky fixed moon={false} seed={23} />
      <EnTabBar path={PATH} />
      <main className="page-col">
        <article className={s.doc} aria-labelledby="doc-title">
          <h1 id="doc-title" className={s.title}>
            {pricing.title}
          </h1>
          <p className={s.meta}>{pricing.lead}</p>
          {currency === "KRW" ? <p className={s.meta}>{pay.checkout.chargedInWon}</p> : null}
          <ul aria-label={pricing.listLabel} className={`${legal.cards} ${s.plain}`}>
            {IDS.map((id) => (
              <li key={id} id={`sample-${id}`} className={legal.card}>
                <h2 className={legal.cardTitle}>{products[id].name}</h2>
                <p className={legal.cardSub}>{products[id].summary}</p>
                <p className={legal.price}>{formatMoney(shownAmount(id), currency, "en")}</p>
                <Sample id={id} />
              </li>
            ))}
          </ul>
          <p className={s.notice}>{pricing.disclaimer}</p>
          {enNotify() ? (
            <section className={s.notice} aria-labelledby="notify-title">
              <h2 id="notify-title">{notify.title}</h2>
              <p>{notify.lead}</p>
              <EnNotifyForm copy={notify} errors={api} products={readings} sourcePath={`/en${PATH}`} />
            </section>
          ) : null}
        </article>
      </main>
      <EnFooter path={PATH} />
    </div>
  );
}
