import { afterEach, describe, expect, it, vi } from "vitest";
import { dynamicParams, generateMetadata, generateStaticParams } from "./layout";

afterEach(() => vi.unstubAllEnvs());

describe("the locales the second root layout builds", () => {
  it("is none when the build names no locale: Korean has its own root layout, app/(ko)", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(generateStaticParams()).toEqual([]);
  });

  it("is a preview locale the build names", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(generateStaticParams()).toEqual([{ lang: "en" }]);
  });

  it("are the only ones: any other /<word> stays the Korean 404 of app/global-not-found.tsx", () => {
    expect(dynamicParams).toBe(false);
  });
});

describe("the metadata of a locale's pages", () => {
  it("links the site's shared picture (app/opengraph-image.tsx) by its path, so on the site's host (metadataBase)", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang: "en" }) } as never);
    expect(meta.openGraph?.images).toEqual([{ url: "/opengraph-image", width: 1200, height: 630 }]);
  });
});
