import type { Metadata } from "next";
import { assertEnglishRouted } from "@/lib/i18n/enRouted";
import { EnGuideIndex, guideEnIndexMetadata } from "./EnGuideIndex";

/**
 * The English guide's home: the tarot tab, as the Korean guide's home is (its "/" and its /guide, which redirects to the
 * first tab). The canonical is the tab's own address, so the two never compete.
 */
export async function generateMetadata(): Promise<Metadata> {
  return guideEnIndexMetadata("tarot");
}

export default function EnGuideHomePage() {
  assertEnglishRouted();
  return <EnGuideIndex category="tarot" />;
}
