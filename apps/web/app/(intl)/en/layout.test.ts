import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateMetadata } from "./layout";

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
});
