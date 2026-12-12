import type { Metadata } from "next";
import { EnPremiumLanding, landingMetadata } from "../EnPremiumLanding";

export function generateMetadata(): Metadata {
  return landingMetadata("tarot-deep");
}

/** /en/premium/deep-tarot (plan 2026-12-07 task 8.5): deep tarot's English landing (../EnPremiumLanding.tsx). */
export default async function EnDeepTarotLandingPage() {
  // called, not rendered: the flag and routing checks run (and 404) with the page itself
  return EnPremiumLanding({ id: "tarot-deep" });
}
