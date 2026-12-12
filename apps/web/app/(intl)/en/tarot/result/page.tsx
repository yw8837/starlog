import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { SITE } from "@/lib/config";
import { enCommercePages, enNotify, enSales } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import followup from "@/lib/i18n/messages/en/followup.json";
import lock from "@/lib/i18n/messages/en/lock.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import tarot from "@/lib/i18n/messages/en/tarot.json";
import { formatMoney } from "@/lib/i18n/money";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { sampleEn } from "@/lib/i18n/samples.en";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { NOINDEX } from "@/lib/seoMeta";
import { EnTarotResult } from "./EnTarotResult";

const PATH = "/tarot/result";
/** Design 4: after a three-card reading the one next offer is Deep tarot (its landing, task 8.5). */
const OFFER_PATH = "/premium/deep-tarot";

/** Never indexed, as the Korean result. The English 404's title while the commerce pages are off. */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${tarot.meta.resultTitle} · ${t("site.name")}`, robots: NOINDEX };
}

/**
 * /en/tarot/result (plan 2026-12-07 task 8.2): the paid path of app/(ko)/tarot/result in English, only with
 * NEXT_PUBLIC_EN_COMMERCE_PAGES on. The price from INTL_USD_CENTS through formatMoney (never lib/pay, enLinks.test.tsx); the
 * checkout comes back here with ?unlock=paid. Copy from the English JSON, handed in to the client view.
 */
export default async function EnTarotResultPage({ searchParams }: PageProps<"/en/tarot/result">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const query = await searchParams;
  const here = hrefIn("en", PATH);
  const returnTo = `${here}?unlock=paid`;
  // Design 4: every lock shows its contents and one sample paragraph, labelled (content/i18n/en/samples.json, task 8.1).
  const sample = sampleEn("tarot");
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className="page-col page-wide">
        <EnTarotResult
          copy={tarot.result}
          pay={{ oneTime: pay.oneTime, disclaimer: pay.disclaimer, notOnSale: pay.notOnSale, held: pay.orders.held }}
          contents={lock.contents.tarot}
          errors={api}
          followUpCopy={followup}
          followUps={SITE.reading.followUps}
          sample={sample?.paragraphs[0] ? { label: sample.label, setup: sample.setup, paragraph: sample.paragraphs[0] } : null}
          price={formatMoney(INTL_USD_CENTS.tarot, "USD", "en")}
          sales={enSales()}
          notify={enNotify() ? { copy: notify, sourcePath: here } : null}
          offer={inScope("en", OFFER_PATH) ? { name: products["tarot-deep"].name, summary: products["tarot-deep"].summary, href: hrefIn("en", OFFER_PATH) } : null}
          links={{
            question: hrefIn("en", "/tarot/new"),
            draw: hrefIn("en", "/tarot/draw"),
            checkout: `${hrefIn("en", "/pay/checkout")}?${new URLSearchParams({ product: "tarot", returnTo })}`,
            signIn: hrefIn("en", `/login?next=${encodeURIComponent(here)}`),
          }}
          autoUnlock={query.unlock === "paid"}
        />
      </main>
      <EnFooter path={PATH} />
    </div>
  );
}
