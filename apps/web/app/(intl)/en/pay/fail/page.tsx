import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NightSky } from "@/components/sky/NightSky";
import { enCommercePages } from "@/lib/enFlags";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import pay from "@/lib/i18n/messages/en/pay.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { EnPayFail } from "./EnPayFail";

/** Never indexed, and no referrer leaves it (what the provider appends to the address stays here). */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  if (!enCommercePages()) return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  return { title: `${pay.fail.title} · ${t("site.name")}`, robots: NOINDEX, referrer: "no-referrer" };
}

/**
 * /en/pay/fail?order=<id> (plan 2026-12-07 task 7.2), only in a build with NEXT_PUBLIC_EN_COMMERCE_PAGES on. The Toss widget
 * (task 10.1) returns here with `?code=&message=&orderId=`: its `orderId` stands for `order`, and its (Korean) message is
 * never shown (B12).
 */
export default async function EnPayFailPage({ searchParams }: PageProps<"/en/pay/fail">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const query = await searchParams;
  const order = query.order ?? query.orderId;
  const orderId = typeof order === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(order) ? order : "";
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={43} />
      <main className="page-col">
        <EnPayFail orderId={orderId} copy={pay} links={{ account: hrefIn("en", "/me") }} />
      </main>
    </div>
  );
}
