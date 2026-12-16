import type { Metadata } from "next";
import { assertEnglishRouted } from "@/lib/i18n/enRouted";
import { EnGuideIndex, guideEnIndexMetadata } from "../EnGuideIndex";

/** The English tarot tab (app/(ko)/guide/tarot/page.tsx): its articles, in the tab's order. */
export async function generateMetadata(): Promise<Metadata> {
  return guideEnIndexMetadata("tarot");
}

export default function EnTarotGuidePage() {
  assertEnglishRouted();
  return <EnGuideIndex category="tarot" />;
}
