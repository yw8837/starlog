import type { Metadata } from "next";
import { connection } from "next/server";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { getT } from "@/lib/i18n/server";
import { termsEffectiveDate } from "@/lib/legal";
import { PolicyShell } from "../PolicyShell";

/** Robots are the layout's: noindex while English is a preview. */
export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: `${getT("en", "policy")("terms.title")} · ${getT("en", "common")("site.name")}` };
}

/**
 * The English terms of service (plan 2026-12-02 Stage 1.7): PolicyShell. Rendered per request (connection()), as the Korean
 * page is: its 시행일 turns at a KST midnight with no deploy (lib/legal.ts).
 */
export default async function EnTermsPage() {
  assertEnglishRouted();
  await connection();
  // The Korean page's 시행일, as app/(ko)/terms/page.tsx works it out.
  return <PolicyShell path="/terms" title={getT("en", "policy")("terms.title")} effective={termsEffectiveDate(Date.now())} />;
}
