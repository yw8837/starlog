import type { Metadata } from "next";
import { EnPremiumLanding, landingMetadata } from "../EnPremiumLanding";

export function generateMetadata(): Metadata {
  return landingMetadata("newyear-2027");
}

/** /en/premium/newyear-2027 (plan 2026-12-07 task 8.5): the 2027 reading's English landing (../EnPremiumLanding.tsx). */
export default async function EnNewYearLandingPage() {
  // called, not rendered: the flag and routing checks run (and 404) with the page itself
  return EnPremiumLanding({ id: "newyear-2027" });
}
