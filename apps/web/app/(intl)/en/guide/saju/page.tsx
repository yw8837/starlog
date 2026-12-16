import type { Metadata } from "next";
import { assertEnglishRouted } from "@/lib/i18n/enRouted";
import { EnGuideIndex, guideEnIndexMetadata } from "../EnGuideIndex";

/** The English saju tab (app/(ko)/guide/saju/page.tsx): its articles, in the tab's order. */
export async function generateMetadata(): Promise<Metadata> {
  return guideEnIndexMetadata("saju");
}

export default function EnSajuGuidePage() {
  assertEnglishRouted();
  return <EnGuideIndex category="saju" />;
}
