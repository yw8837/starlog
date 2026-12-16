import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { NightSky } from "@/components/sky/NightSky";
import { safeReturnTo } from "@/lib/account/returnTo";
import { enCommercePages, enNotify } from "@/lib/enFlags";
import { enStartPath } from "@/lib/enStart";
import { enHost, enPublicPath, isEnglishReturn, onEnHost } from "@/lib/i18n/enHost";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import { formatMoney } from "@/lib/i18n/money";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { shownCurrency, shownPrice } from "@/lib/intlShownPrice";
import { NOINDEX } from "@/lib/seoMeta";
import { EnCheckoutView } from "./EnCheckoutView";
import { SET_PARTS } from "./setParts";

type ProductId = keyof typeof INTL_USD_CENTS;
const PATH = "/pay/checkout";

/** Never indexed. The English 404's title while the commerce pages are off. */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${pay.checkout.title} · ${t("site.name")}`, robots: NOINDEX };
}

/**
 * `?returnTo=` when it is an English page (/en, /en/…, /en?…, or any page path when the request is on the English host,
 * lib/i18n/enHost.ts), else the English home; the orders API checks it again.
 */
function englishReturnTo(value: unknown, onEnglishHost: boolean): string {
  const returnTo = safeReturnTo(typeof value === "string" ? value : null);
  return isEnglishReturn(returnTo, onEnglishHost) ? returnTo : enPublicPath("/");
}

/** Whether this request is on the English host: the Host header is read only in a build that has one. */
async function onEnglishHost(): Promise<boolean> {
  return enHost() !== null && onEnHost((await headers()).get("host") ?? "");
}

/**
 * /en/pay/checkout?product=<id>&returnTo=<English page> (plan 2026-12-07 task 7.1, design 4), only in a build with
 * NEXT_PUBLIC_EN_COMMERCE_PAGES on, and a 404 for a product the dollar table does not hold. The product's English name, its
 * price from INTL_USD_CENTS through formatMoney (never lib/pay, enLinks.test.tsx), the copy of messages/en/pay.json; whether
 * the visitor may buy is asked by the view (EnCheckoutView), and so is whether this account already holds the reading unopened
 * (then it says so, with Open to the reading's start page, lib/enStart.ts; review B2). No tab bar or footer, as on the Korean checkout.
 * In a build for Toss (task 10.1, design B6: the won currency baked from the build's STARLOG_INTL_PROVIDER, lib/intlPrice.ts
 * builtIntlCurrency) no dollar price is sent at all: the won price (lib/intlShownPrice.ts) until the status route answers with
 * the one the order is charged, with the Toss widget. A runtime provider of the other currency closes sales (the status route).
 */
export default async function EnCheckoutPage({ searchParams }: PageProps<"/en/pay/checkout">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const query = await searchParams;
  const id = typeof query.product === "string" && Object.hasOwn(INTL_USD_CENTS, query.product) ? (query.product as ProductId) : null;
  if (!id) notFound();
  const returnTo = englishReturnTo(query.returnTo, await onEnglishHost());
  const start = enStartPath(id);
  const toss = shownCurrency() === "KRW";
  const here = `${hrefIn("en", PATH)}?${new URLSearchParams({ product: id, returnTo })}`;
  const product = {
    id,
    name: products[id].name,
    summary: products[id].summary,
    price: toss ? shownPrice(id) : formatMoney(INTL_USD_CENTS[id], "USD", "en"),
    includes: id === "set-2027" ? SET_PARTS.map((part) => products[part].name) : [],
  };
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={37} />
      <main className="page-col">
        <EnCheckoutView
          product={product}
          returnTo={returnTo}
          openHref={start ? hrefIn("en", start) : null}
          {...(toss ? { provider: "toss" as const } : {})}
          copy={pay}
          errors={api}
          links={{ terms: hrefIn("en", "/terms"), refund: hrefIn("en", "/refund"), signIn: hrefIn("en", `/login?next=${encodeURIComponent(here)}`), account: hrefIn("en", "/me") }}
          notify={enNotify() ? { copy: notify, sourcePath: hrefIn("en", PATH) } : null}
        />
      </main>
    </div>
  );
}
