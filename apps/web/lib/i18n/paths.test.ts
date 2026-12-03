import { describe, expect, it } from "vitest";
import { isLocalizable, localePath, localizeHref, splitLocale, switchPath } from "./paths";

describe("paths", () => {
  it("keeps Korean paths as they are and prefixes the others", () => {
    expect(localePath("ko", "/tarot/new")).toBe("/tarot/new");
    expect(localePath("en", "/tarot/new")).toBe("/en/tarot/new");
    expect(localePath("zh-hant", "/")).toBe("/zh-hant");
  });

  it("splits a browser pathname into its locale and bare path", () => {
    expect(splitLocale("/ja/guide/tarot")).toEqual({ locale: "ja", path: "/guide/tarot" });
    expect(splitLocale("/en")).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/english-guide")).toEqual({ locale: "ko", path: "/english-guide" });
  });

  it("localizes internal page links only", () => {
    expect(localizeHref("ja", "/tarot/new?topic=love#top")).toBe("/ja/tarot/new?topic=love#top");
    for (const href of ["/api/version", "/rss.xml", "https://example.com/", "//cdn.example.com/a", "#faq", "?keep=1", "/en/tarot/new"]) {
      expect(localizeHref("ja", href), href).toBe(href);
      expect(isLocalizable(href), href).toBe(false);
    }
  });

  it("finds the same page in another locale", () => {
    expect(switchPath("/ja/tarot/new", "en")).toBe("/en/tarot/new");
    expect(switchPath("/tarot/new", "zh-hant")).toBe("/zh-hant/tarot/new");
    expect(switchPath("/en/faq", "ko")).toBe("/faq");
  });
});
