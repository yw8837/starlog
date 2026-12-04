import { afterEach, describe, expect, it, vi } from "vitest";
import { EN_PATHS, hrefIn, inScope } from "./scope";

afterEach(() => vi.unstubAllEnvs());

describe("the English scope", () => {
  it("is the Stage 1 pages: the home, sign-in, the account and the two policies", () => {
    expect(EN_PATHS).toEqual(["/", "/login", "/account", "/privacy", "/terms"]);
  });

  it("holds only those paths in English, and every path in Korean", () => {
    for (const path of EN_PATHS) expect(inScope("en", path), path).toBe(true);
    for (const path of ["/today", "/guide/tarot", "/pricing", "/now", "/login/x", "/help", ""]) expect(inScope("en", path), path).toBe(false);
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
    expect(hrefIn("en", "/login?next=%2Fen")).toBe("/en/login?next=%2Fen");
    expect(hrefIn("en", "/privacy#analytics")).toBe("/en/privacy#analytics");
    expect(hrefIn("en", "/en/terms")).toBe("/en/terms");
  });

  it("passes the API, files, hashes, mail and other sites through unprefixed", () => {
    for (const href of ["/api/version", "/api/og/lucky?lang=en", "/cards/og/rws1909/major-00.webp", "/opengraph-image.png", "#top", "?tab=1", "mailto:a@b.c", "https://example.com/today"]) {
      expect(hrefIn("en", href), href).toBe(href);
    }
  });

  it("throws in dev and tests for an English page outside the scope, prefixed or not", () => {
    for (const href of ["/today", "/guide/tarot", "/pricing?from=en", "/en/today", "/en/now#x"]) {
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
