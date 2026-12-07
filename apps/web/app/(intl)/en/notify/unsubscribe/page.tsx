import type { Metadata } from "next";
import Link from "next/link";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import s from "../../policy.module.css";
import { EnUnsubscribe } from "./UnsubscribeButton";

/** Never indexed, and no referrer leaves it: the token is in its address (GA gets the path alone, lib/analytics.ts gaLocation). */
export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  return { title: `${notify.unsubscribe.title} · ${t("site.name")}`, robots: NOINDEX, referrer: "no-referrer" };
}

/**
 * /en/notify/unsubscribe?t=<token> (plan 2026-12-07 task 1.3b), the link in a launch-notify email. In every build that
 * routes English, whatever NEXT_PUBLIC_EN_NOTIFY says (lib/i18n/scope.ts EN_ONLY_PATHS). A short explanation and one
 * button (./UnsubscribeButton.tsx); nothing is sent until it is pressed. No tab bar and no footer: both carry the 한국어
 * link, and this page has no Korean one. One link, to the English home.
 */
export default function EnUnsubscribePage() {
  assertEnglishRouted();
  const t = getT("en", "common");
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={29} />
      <main className="page-col">
        <article className={s.doc} aria-labelledby="doc-title">
          <h1 id="doc-title" className={s.title}>
            {notify.unsubscribe.title}
          </h1>
          <p className={s.meta}>{notify.unsubscribe.lead}</p>
          <EnUnsubscribe copy={notify} errors={api} />
          <p className={s.notice}>
            <Link href={hrefIn("en", "/")}>{t("nav.home")}</Link>
          </p>
        </article>
      </main>
    </div>
  );
}
