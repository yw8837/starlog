import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

// The Korean root layout loads its fonts through the Next compiler, which is not running here.
vi.mock("next/font/google", () => ({ Gowun_Batang: () => ({ variable: "" }), Noto_Sans_KR: () => ({ variable: "" }) }));

const { default: GlobalNotFound, metadata } = await import("./global-not-found");
const { metadata: koMetadata } = await import("./(ko)/layout");

const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

/**
 * Next takes app/opengraph-image.tsx for a segment's og:image only where that segment's own metadata names no
 * openGraph.images, and this file is the layout of app/'s segment on a 404. Naming none, the 404 links the picture by
 * its hashed URL and image/jpeg, as the 404 did before the route groups (Workers preview, 2026-12-02).
 */
describe("the Korean 404 of a URL no route matches", () => {
  it("leaves the picture to app/opengraph-image.tsx and keeps the rest of the Korean layout's Open Graph", () => {
    expect(metadata.openGraph).not.toHaveProperty("images");
    const { images: _images, ...koOpenGraph } = koMetadata.openGraph ?? {};
    expect(metadata.openGraph).toEqual(koOpenGraph);
  });

  it("has that file in app/ itself: in a route group Next serves it at /opengraph-image-<hash>, and /opengraph-image is a 404", () => {
    expect(existsSync(join(web, "app/opengraph-image.tsx"))).toBe(true);
    expect(existsSync(join(web, "app/(ko)/opengraph-image.tsx"))).toBe(false);
  });

  it("is titled as the Korean layout's template titled it and stays out of search, whatever the Korean layout's own robots say", () => {
    expect(metadata.title).toBe("페이지를 찾을 수 없어요 · 스타로그");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("is one Korean document: a single <html lang=\"ko\"> holding the Korean 404", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const html = renderToStaticMarkup(<GlobalNotFound />);
    expect(html.match(/<html\b/g)).toHaveLength(1);
    expect(html).toMatch(/^<html lang="ko"[\s>]/);
    expect(html).toContain("찾는 페이지가 없어요");
  });
});
