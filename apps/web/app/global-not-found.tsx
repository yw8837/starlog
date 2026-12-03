import type { Metadata } from "next";
import { SITE } from "@/lib/config";
import { NOT_FOUND_METADATA } from "@/lib/seo";
import KoRootLayout, { metadata as koMetadata, viewport as koViewport } from "./(ko)/layout";
import NotFound from "./(ko)/not-found";

/**
 * Any URL no route matches (experimental.globalNotFound): there is no app/layout.tsx to compose a 404 from, and Next
 * renders this file instead of any layout, so it puts the Korean 404 in the Korean root layout itself, with the title
 * the layout's template gave it before. No openGraph.images: Next then takes app/opengraph-image.tsx, the segment this
 * file is the layout of, and the 404 links the picture by its hashed URL and image/jpeg as it did before.
 */
const { images: _images, ...koOpenGraph } = koMetadata.openGraph ?? {};
export const metadata: Metadata = { ...koMetadata, openGraph: koOpenGraph, ...NOT_FOUND_METADATA, title: `${NOT_FOUND_METADATA.title as string} · ${SITE.nameKo}` };
export const viewport = koViewport;

export default function GlobalNotFound() {
  return (
    <KoRootLayout>
      <NotFound />
    </KoRootLayout>
  );
}
