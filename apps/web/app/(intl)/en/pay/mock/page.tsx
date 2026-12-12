import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NightSky } from "@/components/sky/NightSky";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import api from "@/lib/i18n/messages/en/api.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import s from "../../policy.module.css";
import { EnMockPay } from "./EnMockPay";

/** STARLOG_PAY=mock outside production: the deploy whose Dodo is the in-memory mock (lib/pay/mode.ts payProvider, read here as text: no English page imports lib/pay). */
const mockDeploy = () => process.env.STARLOG_PAY?.trim().toLowerCase() === "mock" && process.env.NODE_ENV !== "production";

export async function generateMetadata(): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const t = getT("en", "common");
  return { title: `${pay.mock.title} · ${t("site.name")}`, robots: NOINDEX };
}

/**
 * /en/pay/mock?session=cks_mock_N (plan 2026-12-07 task 7.3): the mock's checkout page (lib/pay/providers/dodoMock.ts
 * createCheckout points here), only on a local test deploy (STARLOG_PAY=mock, never production; the English 404 anywhere
 * else). "Pay" and "Cancel" drive the mock through POST /api/pay/dodo/mock. In no scope list (lib/i18n/scope.ts): no page
 * links it, and it has no Korean page.
 */
export default async function EnMockPayPage({ searchParams }: PageProps<"/en/pay/mock">) {
  assertEnglishRouted();
  // the env is read per request, not frozen into a prerendered page
  await connection();
  if (!mockDeploy()) notFound();
  const session = (await searchParams).session;
  const valid = typeof session === "string" && /^cks_mock_\d{1,12}$/.test(session);
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={47} />
      <main className="page-col">
        <article className={s.doc} aria-labelledby="doc-title">
          <h1 id="doc-title" className={s.title}>
            {pay.mock.title}
          </h1>
          <p className={s.meta}>{pay.mock.lead}</p>
          {valid ? <EnMockPay session={session} copy={pay} errors={api} /> : <p role="alert">{pay.mock.missing}</p>}
        </article>
      </main>
    </div>
  );
}
