import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages, enNotify, enSales } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import chapter from "@/lib/i18n/messages/en/chapter.json";
import deepDraw from "@/lib/i18n/messages/en/deepDraw.json";
import lock from "@/lib/i18n/messages/en/lock.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import premium from "@/lib/i18n/messages/en/premium.json";
import products from "@/lib/i18n/messages/en/products.json";
import sajuForm from "@/lib/i18n/messages/en/sajuForm.json";
import tarot from "@/lib/i18n/messages/en/tarot.json";
import { formatMessage } from "@/lib/i18n/format";
import { sampleEn } from "@/lib/i18n/samples.en";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { shownAmount, shownMoney, shownPrice } from "@/lib/intlShownPrice";
import { NOINDEX } from "@/lib/seoMeta";
import { EnPremiumStart } from "./EnPremiumStart";
import s from "./premium.en.module.css";

/** The three English premium readings with a landing of their own, and each landing's path (the Korean landing's, for LangSwitch). */
export const LANDING_PATHS = { "newyear-2027": "/premium/newyear-2027", match: "/premium/match", "tarot-deep": "/premium/deep-tarot" } as const;
export type LandingId = keyof typeof LANDING_PATHS;

/** Robots are the layout's (noindex while English is a preview). The English 404's title while the commerce pages are off. */
export function landingMetadata(id: LandingId): Metadata {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${products[id].name} · ${t("site.name")}`, description: products[id].summary };
}

/** The other person's birth form: the English birth form's copy, worded for them (compatibility). */
function partnerForm() {
  const their = premium.form.match.partnerCopy;
  return {
    ...sajuForm,
    date: { ...sajuForm.date, ...their.date },
    time: { ...sajuForm.time, ...their.time },
    gender: { ...sajuForm.gender, ...their.gender },
    place: { ...sajuForm.place, ...their.place },
    consent: their.consent,
    submit: premium.form.match.next,
    error: { ...sajuForm.error, blank: { ...sajuForm.error.blank, ...their.error.blank } },
  };
}

/**
 * An English premium landing (plan 2026-12-07 task 8.5, design 4, 8), only in a build with NEXT_PUBLIC_EN_COMMERCE_PAGES on: the
 * reading's name, its price as the English pages show it (lib/intlShownPrice.ts: dollars, or the won price only with Toss,
 * design B6; never lib/pay, lib/premium or the Korean price
 * table: lib/i18n/enLinks.test.tsx) as a one-time payment, how it reads, what it holds (the lock's list, components/pay/EnLock),
 * its sample reading (lib/i18n/samples.en.ts) and the disclaimer. One way on: Start, which opens the English birth form here
 * (the scope holds the landings, not the Korean /new pages), for deep tarot the question and the ten-card draw
 * (components/tarot-en/EnDeepDraw), in every commerce build, so an owner's or reviewer's purchase (sales still off, design 10
 * steps 3-4) or one bought before sales were switched off still opens. Where a purchase is needed, BuyPanel decides: the
 * checkout (and the set, on the 2027 and compatibility landings) with sales on (NEXT_PUBLIC_EN_SALES), else the not-on-sale line
 * and the launch-notify form (NEXT_PUBLIC_EN_NOTIFY). With sales off the landing says it is not on sale above Start. A new
 * composition (R7), nothing from the Korean premium landing.
 */
export function EnPremiumLanding({ id }: { id: LandingId }) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const path = LANDING_PATHS[id];
  const here = hrefIn("en", path);
  const sample = sampleEn(id);
  const sales = enSales();
  const about = premium.products[id];
  const checkoutFor = (product: string) => `${hrefIn("en", "/pay/checkout")}?${new URLSearchParams({ product, returnTo: here })}`;
  // The set holds the 2027 reading and compatibility: offered on those two landings (design D1, 3.1: "save $2.99" is a real
  // saving; with Toss the real saving in won against the Korean single prices, B6).
  const also =
    id === "tarot-deep"
      ? undefined
      : {
          label: formatMessage(
            premium.form.set,
            {
              name: products["set-2027"].name,
              price: shownPrice("set-2027"),
              saving: shownMoney(shownAmount("newyear-2027") + shownAmount("match") - shownAmount("set-2027")),
            },
            "en",
          ),
          href: checkoutFor("set-2027"),
        };
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky fixed moon={false} seed={37} />
      <EnTabBar path={path} />
      <main className="page-col">
        <article className={s.page} aria-labelledby="premium-title">
          <header className={s.head}>
            <p className={s.eyebrow}>{premium.eyebrow}</p>
            <h1 id="premium-title" className={s.title}>
              {products[id].name}
            </h1>
            <p>{products[id].summary}</p>
            <p className={s.price}>
              <strong>{shownPrice(id)}</strong> · {premium.oneTime}
            </p>
          </header>
          <section className={s.card} aria-labelledby="premium-how">
            <h2 id="premium-how" className={s.sectionTitle}>
              {premium.howTitle}
            </h2>
            <p>{about.method}</p>
            <ol className={s.list}>
              {about.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
          <section className={s.card} aria-labelledby="premium-contents">
            <h2 id="premium-contents" className={s.sectionTitle}>
              {lock.contentsTitle}
            </h2>
            <ul className={s.list} aria-label={lock.contentsTitle}>
              {lock.contents[id].map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
          {sample ? (
            <figure className={`${s.card} ${s.sample}`}>
              <figcaption className={s.sampleLabel}>{sample.label}</figcaption>
              <p>{sample.setup}</p>
              {sample.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </figure>
          ) : null}
          {sales ? null : <p className={s.note}>{premium.closed}</p>}
          <EnPremiumStart
            id={id}
            copy={{ ...premium.form, start: premium.start }}
            forms={{ me: { ...sajuForm, submit: premium.form.submit }, partner: partnerForm() }}
            errors={api}
            deep={{ question: { new: tarot.new, who: tarot.who }, draw: deepDraw }}
            links={{ checkout: checkoutFor(id), signIn: hrefIn("en", `/login?next=${encodeURIComponent(here)}`) }}
            sale={{ sales, notOnSale: pay.notOnSale, held: pay.orders.held, oneTime: pay.oneTime, notify: enNotify() ? { copy: notify, sourcePath: here } : null }}
            also={also}
            shown={{
              copy: chapter,
              names: {
                saju: products.saju.name,
                tarot: products.tarot.name,
                "newyear-2027": products["newyear-2027"].name,
                match: products.match.name,
                "tarot-deep": products["tarot-deep"].name,
              },
              offers: { match: hrefIn("en", "/premium/match"), "newyear-2027": hrefIn("en", "/premium/newyear-2027"), "tarot-deep": hrefIn("en", "/premium/deep-tarot") },
            }}
          />
          <p className={s.note}>{premium.disclaimer}</p>
        </article>
      </main>
      <EnFooter path={path} />
    </div>
  );
}
