import type { Metadata, Viewport } from "next";
import { Gowun_Batang, Noto_Sans_KR } from "next/font/google";
import { CharacterDefs } from "@/components/characters/defs";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { EnRouteTracker } from "@/components/layout/RouteTracker.en";
import { VersionCheck } from "@/components/layout/VersionCheck";
import { EnConsentBanner, type EnConsentCopy } from "@/components/seo/ConsentBanner.en";
import { GoogleAnalytics } from "@/components/seo/GoogleAnalytics";
import { SITE } from "@/lib/config";
import { enOrigin } from "@/lib/i18n/enHost";
import { publicLocales, routedLocales } from "@/lib/i18n/locales";
import enConsent from "@/lib/i18n/messages/en/consent.json";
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
 * metadataBase and came out as http://localhost:3000/…. No alt: OG_IMAGE's is Korean. The base is the English host when the
 * build has one (lib/i18n/enHost.ts), where the English pages are served; starlog otherwise, as before.
 */
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(enOrigin() ?? SITE.url),
    openGraph: { images: [{ url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height }] },
    ...(publicLocales().includes("en") ? {} : { robots: NOINDEX }),
  };
}

/**
 * The Korean pages' two fonts on the same CSS variables, called as app/(ko)/layout.tsx calls them: no preload. Every
 * @font-face stays in the CSS with its unicode-range, so the browser fetches the slices a page draws (the footer's Korean
 * values too). `subsets: ["latin"]` preloaded 95 files on /en: next/font marks a file for preload by the subset comment
 * above it in Google's CSS (find-font-files-in-css.js), and a Korean family's numbered slices have none, so every slice
 * of Gowun Batang's 700 weight, which follows the 400 weight's latin block, counted as latin (92, plus a latin file per weight
 * and Noto Sans KR's one).
 */
const display = Gowun_Batang({ weight: ["400", "700"], variable: "--font-display", display: "swap", preload: false });
const body = Noto_Sans_KR({ weight: ["400", "500", "700"], variable: "--font-body", display: "swap", preload: false });

/** The Korean pages' viewport (app/(ko)/layout.tsx), not imported: that module brings the Korean fonts and analytics. */
export const viewport: Viewport = {
  themeColor: "#0D0A26",
  colorScheme: "dark",
  viewportFit: "cover",
};

/** The consent banner's English copy, held to the Korean file's keys; a prop until the namespace is registered. */
const CONSENT: EnConsentCopy = enConsent satisfies EnConsentCopy;

/**
 * No app-mode script and no Meta pixel (off on English pages until the owner says, plan 2026-12-02 7.4). The client
 * components (./error.tsx among them) get the English common and error messages only in a build that routes English:
 * should the rewrite ever be bypassed where it does not, they read nothing English and stay Korean, and no English
 * catalog goes out with the page. There the document says lang="ko" too: what it holds is Korean. In a build that routes
 * English, the English consent banner and GA4 with locale "en" (7.4), behind the Korean pages' stored choice; neither
 * renders anything on the server.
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
        <EnRouteTracker />
        <VersionCheck />
        {english ? (
          <>
            <EnConsentBanner copy={CONSENT} />
            <GoogleAnalytics locale="en" />
          </>
        ) : null}
      </body>
    </html>
  );
}
