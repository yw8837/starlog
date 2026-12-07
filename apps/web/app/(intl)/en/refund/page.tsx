import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import pricing from "@/lib/i18n/messages/en/pricing.json";
import { getT } from "@/lib/i18n/server";
import { legalEffectiveDate } from "@/lib/legal";
import { NOINDEX } from "@/lib/seoMeta";
import { PolicyShell } from "../PolicyShell";

/** Robots are the layout's: noindex while English is a preview. The English 404's title while the commerce pages are off. */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${pricing.refundPage.title} · ${t("site.name")}` };
}

/**
 * The English refund policy (plan 2026-12-07 task 1.6, design 9.1): PolicyShell, only in a build with
 * NEXT_PUBLIC_EN_COMMERCE_PAGES on. No body until the owner approves the English text (task 1.7). Rendered per request
 * (connection()), as the Korean page is: its 시행일 turns at a KST midnight with no deploy (lib/legal.ts).
 */
export default async function EnRefundPage() {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  await connection();
  // The Korean page's 시행일, as app/(ko)/refund/page.tsx works it out.
  return <PolicyShell path="/refund" title={pricing.refundPage.title} effective={legalEffectiveDate(Date.now())} />;
}
