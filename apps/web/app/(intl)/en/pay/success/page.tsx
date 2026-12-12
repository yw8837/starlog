import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import pay from "@/lib/i18n/messages/en/pay.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { EnPaySuccess } from "./EnPaySuccess";

/** `?order=` when it looks like one of our order ids, else "". */
const orderOf = (value: unknown): string => (typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : "");

/** Never indexed, and no referrer leaves it: its first address holds what Dodo appends, the buyer's email among it (design 11). */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${pay.success.title} · ${t("site.name")}`, robots: NOINDEX, referrer: "no-referrer" };
}

/**
 * /en/pay/success?order=<id> (plan 2026-12-07 task 7.2), where Dodo returns the buyer, only in a build with
 * NEXT_PUBLIC_EN_COMMERCE_PAGES on. Only `order` is read and handed on; the view drops the rest from the address before
 * anything else runs (./EnPaySuccess.tsx). No tab bar or footer, as on the Korean one.
 */
export default async function EnPaySuccessPage({ searchParams }: PageProps<"/en/pay/success">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const orderId = orderOf((await searchParams).order);
  const here = `${hrefIn("en", "/pay/success")}${orderId ? `?order=${orderId}` : ""}`;
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={41} />
      <main className="page-col">
        <EnPaySuccess orderId={orderId} copy={pay} links={{ account: hrefIn("en", "/me"), signIn: hrefIn("en", `/login?next=${encodeURIComponent(here)}`) }} />
      </main>
    </div>
  );
}
