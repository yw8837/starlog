import type { Metadata } from "next";
import { connection } from "next/server";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { getT } from "@/lib/i18n/server";
import { META_REVISION_DATE, privacyEffectiveDate } from "@/lib/legal";
import { META_PIXEL_ID, metaPixelOn } from "@/lib/metaPixel";
import { PolicyShell } from "../PolicyShell";

/** Robots are the layout's: noindex while English is a preview. */
export async function generateMetadata(): Promise<Metadata> {
  return unroutedEnglishMetadata() ?? { title: `${getT("en", "policy")("privacy.title")} · ${getT("en", "common")("site.name")}` };
}

/**
 * The English privacy policy (plan 2026-12-02 Stage 1.7): PolicyShell. Rendered per request (connection()), as the Korean
 * page is: its 시행일 turns at a KST midnight with no deploy (lib/legal.ts).
 */
export default async function EnPrivacyPage() {
  assertEnglishRouted();
  await connection();
  const now = Date.now();
  // The Korean page's 시행일, worked out as app/(ko)/privacy/page.tsx does.
  const effective = metaPixelOn(META_PIXEL_ID, now) ? META_REVISION_DATE : privacyEffectiveDate(now);
  return <PolicyShell path="/privacy" title={getT("en", "policy")("privacy.title")} effective={effective} />;
}
