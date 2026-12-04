import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateMetadata } from "./layout";

afterEach(() => vi.unstubAllEnvs());

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

describe("the English root layout", () => {
  it("is a static segment and the only one under app/(intl): any other /<word> matches no route and stays the Korean 404 of app/global-not-found.tsx", () => {
    expect(readdirSync(new URL("..", import.meta.url))).toEqual(["en"]);
  });
});

describe("the metadata of the English pages", () => {
  it("links the site's shared picture (app/opengraph-image.tsx) by its path, so on the site's host (metadataBase)", async () => {
    const meta = await generateMetadata();
    expect(meta.openGraph?.images).toEqual([{ url: "/opengraph-image", width: 1200, height: 630 }]);
  });

  it("keeps a preview build's English pages out of search", async () => {
    build(undefined, "en");
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: false });
  });

  it("lets search engines index them once English is public", async () => {
    build("en", undefined);
    expect(await generateMetadata()).not.toHaveProperty("robots");
  });

  it("lets the public flag win when a build names English in both", async () => {
    build("en", "en");
    expect(await generateMetadata()).not.toHaveProperty("robots");
  });

  it("keeps them out of search in a build that names English in neither: closed unless public", async () => {
    build(undefined, undefined);
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: false });
  });
});
