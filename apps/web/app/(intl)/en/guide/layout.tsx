import type { ReactNode } from "react";
import { guideEnJsonLdScript, guideEnWebsiteJsonLd } from "@/lib/guideEnSeo";
import { guideNames } from "./names";

/**
 * Every English guide page names the site it belongs to: Starlog Guide (app/(ko)/guide/layout.tsx in English).
 * `data-guide-fonts` marks the page for globals.css: body text in the system font, so a guide page downloads no web font.
 * The AdSense script is not here: it loads on the article pages only, and only with NEXT_PUBLIC_EN_ADS (./[slug]/page.tsx).
 * No assertEnglishRouted() here: a layout that ends in notFound() gave Next's bare error shell (lib/i18n/enRouted.ts);
 * each page guards itself.
 */
export default function EnGuideLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <span hidden data-guide-fonts />
      {children}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideEnJsonLdScript(guideEnWebsiteJsonLd(guideNames())) }} />
    </>
  );
}
