import type { Metadata } from "next";
import { OG_ALT } from "./og";

/**
 * The SEO constants the English pages need, in a module of their own (lib/seo.ts re-exports them, so its importers are
 * unchanged): lib/seo.ts also reads the guide articles, premium and the worry catalog's prices, which no file under
 * app/(intl) may reach, not even through its imports (lib/i18n/enLinks.test.tsx).
 */

/**
 * Every not-found state has this title and stays out of search: app/(ko)/not-found.tsx, app/global-not-found.tsx, and each page
 * that calls notFound() returns it from its metadata too (otherwise the page's own title shows).
 */
export const NOT_FOUND_METADATA: Metadata = { title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } };

/**
 * Personal readings, stories, invites, the account page, in-progress flow screens (카드 뽑기, 풀이
 * 결과, 상황 고르기, 명식) and dev screens: never in search results (spec §10).
 */
export const NOINDEX: NonNullable<Metadata["robots"]> = { index: false, follow: false };

/** The shared Open Graph image (app/opengraph-image.tsx). A page's openGraph replaces the layout's, so each page repeats it. */
export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: OG_ALT } as const;
