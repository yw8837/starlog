import { EnNotifyForm } from "@/components/notify/NotifyForm.en";
import { enCommercePages, enNotify, enSales } from "@/lib/enFlags";
import { EN_START_PATHS } from "@/lib/enStart";
import api from "@/lib/i18n/messages/en/api.json";
import lock from "@/lib/i18n/messages/en/lock.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import { formatMoney } from "@/lib/i18n/money";
import { sampleEn, type SampleProduct } from "@/lib/i18n/samples.en";
import { hrefIn } from "@/lib/i18n/scope";
import { shownAmount, shownCurrency } from "@/lib/intlShownPrice";
import s from "./EnLock.module.css";
import { EnLockAction } from "./EnLockAction";

/** The four English entry points with a lock (design 4 table), and the reading each one offers; the home has none, only a product row. */
export const LOCK_SPOTS = { chart: "saju", grade: "saju", now: "tarot", birthCard: "newyear-2027" } as const satisfies Record<
  keyof typeof lock.spots,
  SampleProduct
>;

export type LockSpot = keyof typeof LOCK_SPOTS;

/**
 * Where a purchase from each lock comes back to (without /en; plan 2026-12-07 task 8.7): the page that starts that reading,
 * never the lock's own page. The saju locks: /saju/reading, which writes it from the saved birth details; the now card: the
 * English tarot builder; the birth card's 2027: the 2027 landing, whose form starts it.
 */
export const LOCK_RETURN_TO = {
  chart: EN_START_PATHS.saju,
  grade: `${EN_START_PATHS.saju}?from=grade`,
  now: EN_START_PATHS.tarot,
  birthCard: EN_START_PATHS["newyear-2027"],
} as const satisfies Record<LockSpot, string>;

/**
 * The one lock of an English entry point (plan 2026-12-07 task 8.6, design 4): what the reading holds, a paragraph of its
 * sample reading (lib/i18n/samples.en.ts), its price through formatMoney as the English pages show it (lib/intlShownPrice.ts:
 * dollars from INTL_USD_CENTS, or the won price only with Toss, design B6; never lib/pay or the Korean price table:
 * lib/i18n/enLinks.test.tsx), then exactly one way on. With sales on (NEXT_PUBLIC_EN_SALES, which
 * deploy.sh sets only with the commerce pages), the link to the English checkout for this reading, coming back to the page
 * that starts it (LOCK_RETURN_TO), or "Open" there when this account already holds the reading unopened (EnLockAction, review B2);
 * who may really buy is the server's to say (the orders API). With sales off and the notify form on, the launch-notify form
 * for this reading. With neither, nothing: an English page stays as it was. A server component: its copy is English JSON,
 * which no client file may import (lib/i18n/clientImports.test.ts); the form is the client island.
 */
export function EnLock({ spot, path }: { spot: LockSpot; /** The page's path without /en ("/saju/chart"). */ path: string }) {
  const sales = enSales() && enCommercePages();
  if (!sales && !enNotify()) return null;
  const product = LOCK_SPOTS[spot];
  const sample = sampleEn(product);
  const here = hrefIn("en", path);
  const titleId = `en-lock-${spot}`;
  return (
    <section className={s.lock} aria-labelledby={titleId} data-en-lock={product}>
      <h2 id={titleId} className={s.title}>
        {lock.spots[spot]}
      </h2>
      <p className={s.price}>
        <strong>{formatMoney(shownAmount(product), shownCurrency(), "en")}</strong> · {lock.oneTime}
      </p>
      <h3 className={s.subtitle}>{lock.contentsTitle}</h3>
      <ul className={s.contents} aria-label={lock.contentsTitle}>
        {lock.contents[product].map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {sample ? (
        <figure className={s.sample}>
          <figcaption className={s.sampleLabel}>{sample.label}</figcaption>
          <p className={s.setup}>{sample.setup}</p>
          {sample.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </figure>
      ) : null}
      {sales ? (
        <EnLockAction
          product={product}
          checkoutHref={`${hrefIn("en", "/pay/checkout")}?${new URLSearchParams({ product, returnTo: hrefIn("en", LOCK_RETURN_TO[spot]) })}`}
          openHref={hrefIn("en", LOCK_RETURN_TO[spot])}
          copy={{ cta: lock.cta, open: lock.open, held: lock.held, onHold: pay.orders.held }}
        />
      ) : (
        <>
          <p className={s.soon}>{lock.notSoldYet}</p>
          <EnNotifyForm copy={notify} errors={api} productId={product} sourcePath={here} />
        </>
      )}
      <p className={s.note}>{lock.disclaimer}</p>
    </section>
  );
}
