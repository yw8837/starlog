import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Footer } from "@/components/layout/Footer";
import { PremiumSample } from "@/components/premium/PremiumSample";
import { NightSky } from "@/components/sky/NightSky";
import { pagePreview } from "@/lib/og/pages";
import { premiumStateHere } from "@/lib/premium/pageGate";
import { PREMIUM } from "@/lib/premium/products";
import { OG_SITE_NAME } from "@/lib/seo";

/** Crawlable (not in robots.txt) so its noindex is read; never in the sitemap. */
export const metadata: Metadata = { title: `${PREMIUM["newyear-2027"].name} 샘플`, robots: { index: false, follow: true }, openGraph: { type: "website", siteName: OG_SITE_NAME, locale: "ko_KR", images: [pagePreview("newyear-2027")] } };

/** The whole sample (plan-reconciled §4.6): a 404 unless premium is visible here, like its product page. */
export default async function NewYearSamplePage() {
  const state = await premiumStateHere("newyear-2027");
  if (!state.visible) notFound();
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className="page-col page-wide">
        <PremiumSample id="newyear-2027" open={state.open} />
      </main>
      <Footer />
    </div>
  );
}
