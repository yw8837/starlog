import { existsSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EN_PATHS, hrefIn, inScope } from "./scope";

afterEach(() => vi.unstubAllEnvs());

describe("the English scope", () => {
  it("holds only paths whose English page exists (a page.* under app/(intl)/en), so a scoped link never leads to the English 404", () => {
    const enDir = new URL("../../app/(intl)/en/", import.meta.url);
    for (const path of EN_PATHS) {
      // a ":name" segment is the page's [name] directory
      const dir = path === "/" ? "" : `${path.slice(1).replace(/:(\w+)/g, "[$1]")}/`;
      expect(["tsx", "ts", "jsx", "js"].some((ext) => existsSync(new URL(`${dir}page.${ext}`, enDir))), path).toBe(true);
    }
  });

  it("is the English pages that exist so far: the home, sign-in, account (/me, the Korean account screen's path), the two policies (Stage 1.7), the birth card (Stage 2.3), 지금의 한 장 (Stage 3.5), its shared card (Stage 6.2), the Four Pillars form and chart (5.1, 5.3) and the grade card's three pages (5.5)", () => {
    expect(EN_PATHS).toEqual([
      "/",
      "/login",
      "/me",
      "/privacy",
      "/terms",
      "/birth-card",
      "/birth-card/:card",
      "/now",
      "/s/:id",
      "/saju/new",
      "/saju/chart",
      "/saju/grade",
      "/saju/grade/:slug",
      "/saju/grade/how",
    ]);
  });

  it("matches a \":name\" segment to any one segment, never to none or to more", () => {
    for (const path of ["/birth-card/hermit", "/birth-card/wheel-of-fortune"]) expect(inScope("en", path), path).toBe(true);
    for (const path of ["/birth-card/", "/birth-card/hermit/x", "/birth-card//hermit", "/:card"]) expect(inScope("en", path), path).toBe(false);
  });

  it("holds only those paths in English, and every path in Korean", () => {
    for (const path of EN_PATHS) expect(inScope("en", path), path).toBe(true);
    for (const path of ["/today", "/guide/tarot", "/pricing", "/saju/start", "/login/x", "/help", ""]) expect(inScope("en", path), path).toBe(false);
    for (const path of ["/", "/today", "/guide/tarot", "/pricing"]) expect(inScope("ko", path), path).toBe(true);
  });
});

describe("hrefIn", () => {
  it("leaves every Korean href as it is", () => {
    for (const href of ["/", "/today", "/pricing?x=1", "/api/version", "/cards/a.webp", "#top", "mailto:a@b.c", "https://example.com/x"]) {
      expect(hrefIn("ko", href), href).toBe(href);
    }
  });

  it("puts an English page under /en, query and hash kept", () => {
    expect(hrefIn("en", "/")).toBe("/en");
    expect(hrefIn("en", "/?next=%2Fen")).toBe("/en?next=%2Fen");
    expect(hrefIn("en", "/#top")).toBe("/en#top");
    expect(hrefIn("en", "/en")).toBe("/en");
    expect(hrefIn("en", "/birth-card/hermit#find")).toBe("/en/birth-card/hermit#find");
  });

  it("passes the API, files, hashes, mail and other sites through unprefixed", () => {
    for (const href of ["/api/version", "/api/og/lucky?lang=en", "/cards/og/rws1909/major-00.webp", "/opengraph-image.png", "#top", "?tab=1", "mailto:a@b.c", "https://example.com/today"]) {
      expect(hrefIn("en", href), href).toBe(href);
    }
  });

  it("throws in dev and tests for an English page outside the scope, prefixed or not", () => {
    for (const href of ["/today", "/guide/tarot", "/pricing?from=en", "/en/today", "/en/pricing#x"]) {
      expect(() => hrefIn("en", href), href).toThrow(/EN_PATHS/);
    }
    vi.stubEnv("NODE_ENV", "development");
    expect(() => hrefIn("en", "/today")).toThrow(/EN_PATHS/);
  });

  it("gives the prefixed path in production, where the /en catch-all answers it with the English 404", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(hrefIn("en", "/today")).toBe("/en/today");
  });

  it("keeps the other locales' prefix as before: they have no scope list yet", () => {
    expect(hrefIn("ja", "/tarot/new")).toBe("/ja/tarot/new");
    expect(hrefIn("zh-hant", "/")).toBe("/zh-hant");
  });
});
