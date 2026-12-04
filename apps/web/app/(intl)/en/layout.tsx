import type { Metadata, Viewport } from "next";
import { Gowun_Batang, Noto_Sans_KR } from "next/font/google";
import { CharacterDefs } from "@/components/characters/defs";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { VersionCheck } from "@/components/layout/VersionCheck";
import { SITE } from "@/lib/config";
import { publicLocales, routedLocales } from "@/lib/i18n/locales";
import { pickMessages } from "@/lib/i18n/translate";
import { NOINDEX, OG_IMAGE } from "@/lib/seoMeta";
import "../../globals.css";

/**
 * The root layout of the English pages, under /en (Korean is app/(ko), unprefixed). A static segment, not [lang]: any
 * other /<word> matches no route and gets the Korean 404 of app/global-not-found.tsx, and /en renders on demand when its
 * built copy cannot be read (HKG, 2026-10-28: `dynamicParams = false` made that miss a 404). A build that does not route
 * English (NEXT_PUBLIC_LOCALES / NEXT_PUBLIC_LOCALES_PREVIEW, lib/i18n/locales.ts) sends /en and /en/… to the same
 * Korean 404 by a rewrite in next.config.ts (unroutedLocaleRewrites).
 */

/**
 * Out of search results unless English is public (NEXT_PUBLIC_LOCALES): a preview build, or any build that forgot a
 * flag, stays noindex. The site's picture by its path: app/opengraph-image.tsx resolves one segment above this
 * metadataBase and came out as http://localhost:3000/…. No alt: OG_IMAGE's is Korean.
 */
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(SITE.url),
    openGraph: { images: [{ url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height }] },
    ...(publicLocales().includes("en") ? {} : { robots: NOINDEX }),
  };
}

/** The Korean pages' two fonts on the same CSS variables, their Latin subset preloaded (English text is all Latin). */
const display = Gowun_Batang({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Noto_Sans_KR({ weight: ["400", "500", "700"], subsets: ["latin"], variable: "--font-body", display: "swap" });

/** The Korean pages' viewport (app/(ko)/layout.tsx), not imported: that module brings the Korean fonts and analytics. */
export const viewport: Viewport = {
  themeColor: "#0D0A26",
  colorScheme: "dark",
  viewportFit: "cover",
};

/**
 * No app-mode script, analytics, consent banner or Meta pixel in the preview (plan 2026-12-02 Stage 7.4). The client
 * components (./error.tsx among them) get the English common and error messages only in a build that routes English:
 * should the rewrite ever be bypassed where it does not, they read nothing English and stay Korean, and no English
 * catalog goes out with the page. There the document says lang="ko" too: what it holds is Korean.
 */
export default function EnRootLayout({ children }: LayoutProps<"/en">) {
  const english = routedLocales().includes("en");
  return (
    <html lang={english ? "en" : "ko"} className={`${display.variable} ${body.variable}`}>
      <body>
        <CharacterDefs />
        {english ? (
          <LocaleProvider locale="en" messages={pickMessages("en", ["common", "error"])}>
            {children}
          </LocaleProvider>
        ) : (
          children
        )}
        <VersionCheck />
      </body>
    </html>
  );
}
