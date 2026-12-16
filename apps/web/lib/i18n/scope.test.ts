import { existsSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EN_COMMERCE_ONLY_PATHS, EN_COMMERCE_PATHS, EN_ONLY_PATHS, EN_PATHS, hasKoreanTwin, hrefIn, inScope } from "./scope";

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
    for (const path of ["/today", "/pricing", "/saju/start", "/login/x", "/help", ""]) expect(inScope("en", path), path).toBe(false);
    for (const path of ["/", "/today", "/guide/tarot", "/pricing"]) expect(inScope("ko", path), path).toBe(true);
  });
});

describe("the English commerce pages behind NEXT_PUBLIC_EN_COMMERCE_PAGES (plan 2026-12-07 task 1.6, design 8)", () => {
  it("are /pricing, /refund, /contact, since task 7.5 the checkout and the two pages a payment comes back to, and since task 8.7 the paid readings (the tarot flow, the chapter, the three premium landings), in a list of their own: EN_PATHS stays as it is (e2e/en.spec.ts opens each of its pages on the default build)", () => {
    expect(EN_COMMERCE_PATHS).toEqual([
      "/pricing",
      "/refund",
      "/contact",
      "/pay/checkout",
      "/pay/success",
      "/pay/fail",
      "/tarot/new",
      "/tarot/draw",
      "/tarot/result",
      "/chapter/:id",
      "/premium/newyear-2027",
      "/premium/match",
      "/premium/deep-tarot",
    ]);
    for (const path of EN_COMMERCE_PATHS) expect(EN_PATHS, path).not.toContain(path);
  });

  it("each have an English page under app/(intl)/en and a Korean one under app/(ko), so the 한국어 link never leads to a 404", () => {
    for (const path of EN_COMMERCE_PATHS) {
      // a ":name" segment is the page's [name] directory (the chapter's [id])
      const dir = path.slice(1).replace(/:(\w+)/g, "[$1]");
      for (const root of ["../../app/(intl)/en/", "../../app/(ko)/"]) expect(existsSync(new URL(`${dir}/page.tsx`, new URL(root, import.meta.url))), `${root}${path}`).toBe(true);
    }
  });

  it("stay outside the English scope while the flag is off, and hrefIn throws for them in dev and tests", () => {
    for (const value of [undefined, "", "0", "true"]) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", value);
      for (const path of EN_COMMERCE_PATHS) {
        expect(inScope("en", path), `${value} ${path}`).toBe(false);
        expect(() => hrefIn("en", path), `${value} ${path}`).toThrow(/EN_PATHS/);
      }
    }
  });

  it("join the scope once the flag is on, under /en; nothing else joins, and every EN_PATHS page stays", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    for (const path of EN_COMMERCE_PATHS) {
      expect(inScope("en", path), path).toBe(true);
      expect(hrefIn("en", path), path).toBe(`/en${path}`);
    }
    for (const path of ["/today", "/pay", "/pay/mock", "/pricing/x", "/refund/", ""]) expect(inScope("en", path), path).toBe(false);
    for (const path of EN_PATHS) expect(inScope("en", path), path).toBe(true);
  });

  it("take in a chapter by any id and the tarot and premium pages as listed, and nothing the Korean site has around them (task 8.7)", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    for (const path of ["/chapter/abc123", "/chapter/r-1", "/tarot/new", "/tarot/draw", "/tarot/result", "/premium/match", "/premium/newyear-2027", "/premium/deep-tarot"]) {
      expect(inScope("en", path), path).toBe(true);
    }
    expect(hrefIn("en", "/chapter/abc123")).toBe("/en/chapter/abc123");
    for (const path of [
      "/chapter",
      "/chapter/",
      "/chapter/abc/x",
      "/tarot",
      "/tarot/start",
      "/tarot/new/situation",
      "/premium",
      "/premium/match/new",
      "/premium/match/preview",
      "/premium/match/sample",
      "/premium/newyear-2027/new",
      "/premium/deep-tarot/result",
      "/premium/other",
    ]) {
      expect(inScope("en", path), path).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    for (const path of ["/chapter/abc123", "/tarot/new", "/premium/match"]) {
      expect(inScope("en", path), path).toBe(false);
      expect(() => hrefIn("en", path), path).toThrow(/EN_PATHS/);
    }
  });

  it("leave out the local test payment page (/pay/mock, task 7.3): no Korean page, no list, in no build's scope, so no English page can link it", () => {
    expect(existsSync(new URL("pay/mock/page.tsx", new URL("../../app/(intl)/en/", import.meta.url)))).toBe(true);
    expect(existsSync(new URL("pay/mock/page.tsx", new URL("../../app/(ko)/", import.meta.url)))).toBe(false);
    for (const value of [undefined, "1"]) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", value);
      expect(inScope("en", "/pay/mock"), String(value)).toBe(false);
    }
    for (const list of [EN_PATHS, EN_COMMERCE_PATHS, EN_ONLY_PATHS, EN_COMMERCE_ONLY_PATHS]) expect(list).not.toContain("/pay/mock");
  });
});

describe("the English-only pages: no Korean page by design (plan 2026-12-07 task 1.3b)", () => {
  it("are /notify/unsubscribe alone, outside EN_PATHS and EN_COMMERCE_PATHS (both of those require a Korean page: LangSwitch.test.tsx, the case above)", () => {
    expect(EN_ONLY_PATHS).toEqual(["/notify/unsubscribe"]);
    for (const path of EN_ONLY_PATHS) {
      expect(EN_PATHS, path).not.toContain(path);
      expect(EN_COMMERCE_PATHS, path).not.toContain(path);
    }
  });

  it("each have an English page under app/(intl)/en and no Korean one under app/(ko): a Korean page joining makes it an EN_PATHS entry instead", () => {
    for (const path of EN_ONLY_PATHS) {
      expect(existsSync(new URL(`${path.slice(1)}/page.tsx`, new URL("../../app/(intl)/en/", import.meta.url))), `en ${path}`).toBe(true);
      expect(existsSync(new URL(`${path.slice(1)}/page.tsx`, new URL("../../app/(ko)/", import.meta.url))), `ko ${path}`).toBe(false);
    }
  });

  it("are in the English scope in every build, whatever the commerce and notify flags (an address once given can always be taken off)", () => {
    for (const value of [undefined, "", "1"]) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", value);
      vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", value);
      for (const path of EN_ONLY_PATHS) {
        expect(inScope("en", path), `${value} ${path}`).toBe(true);
        expect(hrefIn("en", path), `${value} ${path}`).toBe(`/en${path}`);
      }
      for (const path of ["/notify", "/notify/unsubscribe/x", "/notify/unsubscribe/"]) expect(inScope("en", path), `${value} ${path}`).toBe(false);
    }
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
    for (const href of ["/today", "/pricing?from=en", "/en/today", "/en/pricing#x"]) {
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

describe("the English commerce pages with no Korean page (task 8.7: where the saju locks send a purchase back)", () => {
  it("are /saju/reading alone, in no other list", () => {
    expect(EN_COMMERCE_ONLY_PATHS).toEqual(["/saju/reading"]);
    for (const path of EN_COMMERCE_ONLY_PATHS) {
      for (const list of [EN_PATHS, EN_COMMERCE_PATHS, EN_ONLY_PATHS]) expect(list, path).not.toContain(path);
    }
  });

  it("each have an English page under app/(intl)/en and no Korean one under app/(ko)", () => {
    for (const path of EN_COMMERCE_ONLY_PATHS) {
      expect(existsSync(new URL(`${path.slice(1)}/page.tsx`, new URL("../../app/(intl)/en/", import.meta.url))), `en ${path}`).toBe(true);
      expect(existsSync(new URL(`${path.slice(1)}/page.tsx`, new URL("../../app/(ko)/", import.meta.url))), `ko ${path}`).toBe(false);
    }
  });

  it("are in the English scope only with NEXT_PUBLIC_EN_COMMERCE_PAGES on", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    for (const path of EN_COMMERCE_ONLY_PATHS) {
      expect(inScope("en", path), path).toBe(true);
      expect(hrefIn("en", path), path).toBe(`/en${path}`);
    }
    expect(inScope("en", "/saju/reading/x")).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    for (const path of EN_COMMERCE_ONLY_PATHS) {
      expect(inScope("en", path), path).toBe(false);
      expect(() => hrefIn("en", path), path).toThrow(/EN_PATHS/);
    }
  });
});

describe("hrefIn with the English host (lib/i18n/enHost.ts)", () => {
  const on = () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  };

  it("gives an English page its bare path on that host, query and hash kept", () => {
    on();
    expect(hrefIn("en", "/")).toBe("/");
    expect(hrefIn("en", "/?next=%2Fnow")).toBe("/?next=%2Fnow");
    expect(hrefIn("en", "/birth-card/hermit#find")).toBe("/birth-card/hermit#find");
    expect(hrefIn("en", "/saju/grade/how")).toBe("/saju/grade/how");
    for (const href of ["/api/version", "/cards/og/rws1909/major-00.webp", "#top", "mailto:a@b.c", "https://example.com/today"]) expect(hrefIn("en", href), href).toBe(href);
  });

  it("still throws in dev and tests for a page outside the English scope, bare or prefixed", () => {
    on();
    for (const href of ["/today", "/pricing?from=en", "/en/today"]) expect(() => hrefIn("en", href), href).toThrow(/EN_PATHS/);
    expect(hrefIn("ko", "/today")).toBe("/today");
  });

  it("with the English host named but split hosts off: /en as before", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(hrefIn("en", "/")).toBe("/en");
    expect(hrefIn("en", "/now")).toBe("/en/now");
  });
});

describe("hasKoreanTwin: the English pages whose Korean page is on the same path (lib/i18n/enAlternates.ts)", () => {
  it("is every EN_PATHS and EN_COMMERCE_PATHS page but the share page and a reading's chapter, whatever the commerce flag", () => {
    for (const path of ["/", "/now", "/birth-card", "/birth-card/hermit", "/saju/new", "/saju/grade", "/saju/grade/2026-a", "/saju/grade/how", "/pricing", "/tarot/result"]) {
      expect(hasKoreanTwin(path), path).toBe(true);
    }
  });

  it("is never an English-only page, a share page, a chapter, the guide or a path no English page has", () => {
    for (const path of [...EN_ONLY_PATHS, ...EN_COMMERCE_ONLY_PATHS, "/s/abcdefghijkl", "/chapter/abc", "/guide", "/guide/tarot", "/guide/about", "/guide/what-is-saju", "/pay/mock", "/today", "/birth-card/a/b"]) {
      expect(hasKoreanTwin(path), path).toBe(false);
    }
  });
});
