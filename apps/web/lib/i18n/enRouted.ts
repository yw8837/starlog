import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NOT_FOUND_METADATA } from "@/lib/seoMeta";
import { routedLocales } from "./locales";

/**
 * The English pages' own guard, the second one: a build that does not route English (NEXT_PUBLIC_LOCALES /
 * NEXT_PUBLIC_LOCALES_PREVIEW) already rewrites /en and /en/… to the Korean 404 (next.config.ts, unroutedLocaleRewrites),
 * and each page under app/(intl)/en still builds a 404 there instead of an English page. Called by every page.tsx under
 * app/(intl)/en (lib/i18n/enRouted.test.ts calls each one's component and generateMetadata in such a build, and again with
 * this module swapped for sentinels, so that this guard, not the page's own notFound(), is what ends them), never by the
 * layout: notFound() there gave Next's bare error shell.
 */
export function assertEnglishRouted(): void {
  if (!routedLocales().includes("en")) notFound();
}

/** generateMetadata's counterpart: the 404's title and noindex in a build that does not route English, else undefined (the page's own). */
export function unroutedEnglishMetadata(): Metadata | undefined {
  return routedLocales().includes("en") ? undefined : NOT_FOUND_METADATA;
}
