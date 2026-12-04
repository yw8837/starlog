import type { Metadata } from "next";
import { SITE } from "@/lib/config";
import { publicLocales } from "@/lib/i18n/locales";
import { NOINDEX, OG_IMAGE } from "@/lib/seo";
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

export default function EnRootLayout({ children }: LayoutProps<"/en">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
