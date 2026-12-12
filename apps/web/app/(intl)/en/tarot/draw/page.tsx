import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import tarot from "@/lib/i18n/messages/en/tarot.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { EnDrawStage } from "./EnDrawStage";

/** Never indexed, as the Korean draw screen. The English 404's title while the commerce pages are off. */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${tarot.meta.drawTitle} · ${t("site.name")}`, robots: NOINDEX };
}

/** /en/tarot/draw (plan 2026-12-07 task 8.2): app/(ko)/tarot/draw in English, only with NEXT_PUBLIC_EN_COMMERCE_PAGES on. */
export default async function EnTarotDrawPage(_props: PageProps<"/en/tarot/draw">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className="page-col">
        <EnDrawStage copy={tarot.draw} errors={api} links={{ question: hrefIn("en", "/tarot/new"), result: hrefIn("en", "/tarot/result") }} />
      </main>
    </div>
  );
}
