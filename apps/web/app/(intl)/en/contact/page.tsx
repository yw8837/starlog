import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import pricing from "@/lib/i18n/messages/en/pricing.json";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { PolicyShell } from "../PolicyShell";

/** Robots are the layout's: noindex while English is a preview. The English 404's title while the commerce pages are off. */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${pricing.contactPage.title} · ${t("site.name")}` };
}

/**
 * The English contact page (plan 2026-12-07 task 1.6, design 9.1): PolicyShell, only in a build with
 * NEXT_PUBLIC_EN_COMMERCE_PAGES on, with the link to the Korean 문의 page. No support address of its own until the owner
 * picks one (O2, design 14 Q8); no 시행일, as the Korean page has none.
 */
export default async function EnContactPage() {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  return <PolicyShell path="/contact" title={pricing.contactPage.title} />;
}
