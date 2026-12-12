import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import tarot from "@/lib/i18n/messages/en/tarot.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { EnQuestionBuilder } from "./EnQuestionBuilder";

/** The English 404's title while the commerce pages are off; robots are the layout's otherwise (noindex while English is a preview). */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${tarot.meta.newTitle} · ${t("site.name")}`, description: tarot.meta.newDescription };
}

/**
 * /en/tarot/new (plan 2026-12-07 task 8.2): the question of the English three-card reading, app/(ko)/tarot/new in English, only
 * in a build with NEXT_PUBLIC_EN_COMMERCE_PAGES on. Copy from messages/en/tarot.json, handed in (a client file may not import
 * an English catalog). No tool guide.
 */
export default async function EnTarotNewPage(_props: PageProps<"/en/tarot/new">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className="page-col">
        <EnQuestionBuilder copy={{ new: tarot.new, who: tarot.who }} links={{ home: hrefIn("en", "/"), draw: hrefIn("en", "/tarot/draw") }} />
      </main>
    </div>
  );
}
