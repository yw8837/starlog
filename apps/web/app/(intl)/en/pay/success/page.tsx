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
import { EnTossSuccess } from "./EnTossSuccess";

/** `?order=` when it looks like one of our order ids, else "". */
const orderOf = (value: unknown): string => (typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : "");

/**
 * The Toss widget's return (task 10.1): Toss appends `orderId`, `paymentKey` and `amount` to the successUrl the orders API
 * answered; null unless all three look right (the confirm route checks them again, the amount against the order's own).
 */
function tossReturn(query: Record<string, string | string[] | undefined>): { orderId: string; paymentKey: string; amount: number } | null {
  const { orderId, paymentKey, amount } = query;
  if (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{6,64}$/.test(orderId)) return null;
  if (typeof paymentKey !== "string" || paymentKey.length < 1 || paymentKey.length > 200) return null;
  if (typeof amount !== "string" || !/^[1-9]\d{0,8}$/.test(amount)) return null;
  return { orderId, paymentKey, amount: Number(amount) };
}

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
 * Where the Toss widget returns an English order (`?orderId=&paymentKey=&amount=`, STARLOG_INTL_PROVIDER=toss, task 10.1):
 * ./EnTossSuccess.tsx confirms it through /api/pay/confirm instead, and leaves the address at `?order=<id>&via=toss`; a reload
 * of that renders the same view without a payment key, which only asks for the order (review S1: never the Dodo confirm,
 * which knows no Toss order).
 */
export default async function EnPaySuccessPage({ searchParams }: PageProps<"/en/pay/success">) {
  assertEnglishRouted();
  if (!enCommercePages()) notFound();
  const query = await searchParams;
  const toss = tossReturn(query);
  if (toss) {
    return (
      <div className="page-shell">
        <NightSky fixed moon={false} seed={41} />
        <main className="page-col">
          <EnTossSuccess {...toss} copy={pay} links={{ account: hrefIn("en", "/me"), login: hrefIn("en", "/login") }} />
        </main>
      </div>
    );
  }
  const orderId = orderOf(query.order);
  if (orderId && query.via === "toss") {
    return (
      <div className="page-shell">
        <NightSky fixed moon={false} seed={41} />
        <main className="page-col">
          <EnTossSuccess orderId={orderId} copy={pay} links={{ account: hrefIn("en", "/me"), login: hrefIn("en", "/login") }} />
        </main>
      </div>
    );
  }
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
