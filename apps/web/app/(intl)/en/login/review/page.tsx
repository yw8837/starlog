import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NightSky } from "@/components/sky/NightSky";
import { reviewLogin } from "@/lib/account/review";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import copy from "@/lib/i18n/messages/en/reviewLogin.json";
import { paymentsMode } from "@/lib/paymentsMode";
import { NOINDEX } from "@/lib/seoMeta";
import { EnReviewLoginForm } from "./EnReviewLoginForm";

export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: copy.title, robots: NOINDEX };
}

/**
 * The English review account's ID and password sign-in (lib/account/review.ts, the same REVIEW_LOGIN_* secrets and the
 * same POST /api/auth/review as app/(ko)/login/review): not linked anywhere, not in the sitemap, not in the English scope.
 * A 404 unless review login is on and sales are open to someone (STARLOG_PAYMENTS owner or on, as that route).
 */
export default async function EnReviewLoginPage() {
  assertEnglishRouted();
  // The secrets are read per request, never at build time.
  await connection();
  const mode = paymentsMode();
  if (!reviewLogin() || (mode !== "owner" && mode !== "on")) notFound();
  return (
    <div className="page-shell">
      <NightSky fixed glow="center" />
      <main className="page-col">
        <EnReviewLoginForm copy={copy} />
      </main>
    </div>
  );
}
