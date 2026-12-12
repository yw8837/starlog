import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages, enNotify, enSales } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import chapter from "@/lib/i18n/messages/en/chapter.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import premium from "@/lib/i18n/messages/en/premium.json";
import products from "@/lib/i18n/messages/en/products.json";
import sajuForm from "@/lib/i18n/messages/en/sajuForm.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { chapterFrom } from "../../chapter/[id]/chapterView";
import { EnSajuStart } from "./EnSajuStart";
import s from "../../premium/premium.en.module.css";

const PATH = "/saju/reading";
/** No Korean page of its own (lib/i18n/scope.ts EN_COMMERCE_ONLY_PATHS): the language switch goes to the Korean chart, where a Korean paid saju reading starts. */
const KOREAN_TWIN = "/saju/chart";

/** Never indexed (a step after checkout). The English 404's title while the commerce pages are off. */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${premium.saju.title} · ${t("site.name")}`, robots: NOINDEX };
}

/**
 * /en/saju/reading (plan 2026-12-07 task 8.7, design 4), only in a build with NEXT_PUBLIC_EN_COMMERCE_PAGES on: the page the saju
 * locks of /en/saju/chart and /en/saju/grade send a purchase back to (components/pay/EnLock.tsx), which writes the English saju
 * reading from the birth details those pages read, once confirmed, and opens it in /en/chapter/[id] (./EnSajuStart.tsx).
 * `?from=` (the entry: the grade card's lock sends `grade`) is carried through checkout and on to the chapter's next offer.
 */
export default async function EnSajuReadingPage({ searchParams }: PageProps<"/en/saju/reading">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const from = chapterFrom((await searchParams).from);
  const here = hrefIn("en", from ? `${PATH}?from=${from}` : PATH);
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={13} />
      <main className="page-col">
        <div className={s.page}>
          <EnSajuStart
            copy={{ ...premium.form, saju: premium.saju }}
            form={sajuForm}
            errors={api}
            from={from}
            sale={{ sales: enSales(), notOnSale: pay.notOnSale, held: pay.orders.held, oneTime: pay.oneTime, notify: enNotify() ? { copy: notify, sourcePath: hrefIn("en", PATH) } : null }}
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
            links={{
              checkout: `${hrefIn("en", "/pay/checkout")}?${new URLSearchParams({ product: "saju", returnTo: here })}`,
              signIn: hrefIn("en", `/login?next=${encodeURIComponent(here)}`),
            }}
          />
          <p className={s.note}>{premium.disclaimer}</p>
        </div>
      </main>
      <EnFooter path={KOREAN_TWIN} />
    </div>
  );
}
