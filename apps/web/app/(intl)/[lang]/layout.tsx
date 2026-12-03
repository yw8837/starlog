import type { Metadata } from "next";
import { SITE } from "@/lib/config";
import { isLocale, previewLocales, routedLocales } from "@/lib/i18n/locales";
import { NOINDEX, OG_IMAGE } from "@/lib/seo";
import "../../globals.css";

/**
 * The root layout of every locale but Korean, under /<lang> (Korean is app/(ko), unprefixed). Only the locales this
 * build routes get pages: NEXT_PUBLIC_LOCALES and NEXT_PUBLIC_LOCALES_PREVIEW, read at build time (lib/i18n/locales.ts).
 *
 * `false`, unlike app/(ko)/2027-keyword/[ilju] (HKG, 2026-10-28): any /<word> matches [lang], and only `false` sends an
 * unrouted one to the Korean 404 of app/global-not-found.tsx. With `true`, a routed locale whose built copy was gone
 * rendered on demand, but notFound() here gave /fr, /ko and /nonexistent a bare 404 shell with Next's English text,
 * no Korean page or title (Workers preview, 2026-12-02). So a routed locale whose copy is missing is a 404 too.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return routedLocales()
    .filter((locale) => locale !== "ko")
    .map((lang) => ({ lang }));
}

/**
 * A preview locale (previewLocales leaves the public ones out) stays out of search results. The site's picture by its
 * path: app/opengraph-image.tsx resolves one segment above this metadataBase and came out as http://localhost:3000/….
 * No alt: OG_IMAGE's is Korean.
 */
export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return {
    metadataBase: new URL(SITE.url),
    openGraph: { images: [{ url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height }] },
    ...(isLocale(lang) && previewLocales().includes(lang) ? { robots: NOINDEX } : {}),
  };
}

export default async function IntlRootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  return (
    <html lang={lang}>
      <body>{children}</body>
    </html>
  );
}
