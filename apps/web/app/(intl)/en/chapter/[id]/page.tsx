import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import chapter from "@/lib/i18n/messages/en/chapter.json";
import followup from "@/lib/i18n/messages/en/followup.json";
import products from "@/lib/i18n/messages/en/products.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { chapterFrom } from "./chapterView";
import { EnChapter } from "./EnChapter";

/** A reading's id in the account (lib/readings/store.ts newReadingId). The English chapter has no device-only or sample ids. */
const READING_ID = /^[a-z0-9]{20}$/;
/** Where the language switch goes: the Korean account page (the Korean chapter 404s an English reading). */
const KOREAN_TWIN = "/me";

/** Never indexed (a personal reading). The English 404's title while the commerce pages are off or for an id no reading has. */
export async function generateMetadata({ params }: PageProps<"/en/chapter/[id]">): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  const { id } = await params;
  if (!enCommercePages() || !READING_ID.test(id)) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${chapter.title} · ${t("site.name")}`, robots: NOINDEX };
}

/**
 * /en/chapter/[id] (plan 2026-12-07 tasks 8.3, 8.4, design 8): a reading bought on the English site, on the Korean chapter's
 * path (R7: a new composition, nothing imported from app/(ko)/chapter). Only in a build with NEXT_PUBLIC_EN_COMMERCE_PAGES on.
 * The page holds no reading: EnChapter asks GET /api/readings/en in the browser, which opens English readings only. An English
 * page may reach nothing that imports the payment modules, the Korean price table, kakaoShare or the guide
 * (lib/i18n/enLinks.test.tsx); the server account modules (lib/account/request.ts, session.ts) reach lib/pay through
 * lib/api/http.ts, so the reading is asked over HTTP (the browser account client, lib/account/client.ts, is allowed and used
 * by premium/openMethod.ts). Copy and links are handed in from here. `?from=` (the entry, chapterView.tsx) picks the next offer.
 * The language switch goes to the Korean account page: the Korean /chapter/[id] does not open an English reading.
 */
export default async function EnChapterPage({ params, searchParams }: PageProps<"/en/chapter/[id]">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const { id } = await params;
  if (!READING_ID.test(id)) notFound();
  const path = `/chapter/${id}`;
  const from = chapterFrom((await searchParams).from);
  const names = {
    saju: products.saju.name,
    tarot: products.tarot.name,
    "newyear-2027": products["newyear-2027"].name,
    match: products.match.name,
    "tarot-deep": products["tarot-deep"].name,
  };
  const here = hrefIn("en", from ? `${path}?from=${from}` : path);
  const links = {
    account: hrefIn("en", "/me"),
    signIn: hrefIn("en", `/login?next=${encodeURIComponent(here)}`),
    contact: hrefIn("en", "/contact"),
    offers: { match: hrefIn("en", "/premium/match"), "newyear-2027": hrefIn("en", "/premium/newyear-2027"), "tarot-deep": hrefIn("en", "/premium/deep-tarot") },
  };
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={41} />
      <main className="page-col">
        <EnChapter id={id} copy={chapter} names={names} links={links} from={from} followUpCopy={followup} errors={api} />
      </main>
      <EnFooter path={KOREAN_TWIN} />
    </div>
  );
}
