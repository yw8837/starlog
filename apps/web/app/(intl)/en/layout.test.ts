import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useLocale, useT } from "@/components/i18n/LocaleProvider";
import koCommon from "@/lib/i18n/messages/ko/common.json";
import EnRootLayout, { generateMetadata, viewport } from "./layout";

// The fonts load through the Next compiler, which is not running here. The calls are kept as the modules make them (on import).
const fontCalls = vi.hoisted(() => [] as Array<[string, unknown]>);
vi.mock("next/font/google", () => ({
  Gowun_Batang: (options: unknown) => (fontCalls.push(["Gowun_Batang", options]), { variable: "display-font" }),
  Noto_Sans_KR: (options: unknown) => (fontCalls.push(["Noto_Sans_KR", options]), { variable: "body-font" }),
}));

// The route tracker as a marker in the markup: the real one renders nothing and does its work in effects (RouteTracker.en.test.tsx).
vi.mock("@/components/layout/RouteTracker.en", () => ({ EnRouteTracker: () => "[route tracker]" }));
// The consent banner and GA as markers with what they are given: the real ones render nothing on the server
// (ConsentBanner.en.test.tsx, GoogleAnalytics.test.tsx).
vi.mock("@/components/seo/ConsentBanner.en", () => ({ EnConsentBanner: ({ copy }: { copy: { allow: string } }) => `[consent ${copy.allow}]` }));
vi.mock("@/components/seo/GoogleAnalytics", () => ({ GoogleAnalytics: ({ locale }: { locale?: string }) => `[ga ${locale}]` }));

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

/** A client component of an English page: the layout's locale and a common message (Korean JSON as the fallback, as Korean pages give). */
function Probe() {
  const name = useT("common", koCommon)("site.name");
  return createElement("p", { "data-locale": useLocale() }, name);
}
const rendered = () => renderToStaticMarkup(EnRootLayout({ params: Promise.resolve({}), children: createElement(Probe) }));

describe("the English document", () => {
  it("is <html lang=\"en\"> with the Korean pages' two fonts on the same CSS variables, none preloaded", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(rendered()).toMatch(/^<html lang="en" class="display-font body-font">/);
    // the English layout's own calls, made when this file imported it (the Korean layout's come later, in the viewport case)
    expect(fontCalls.slice(0, 2)).toEqual([
      ["Gowun_Batang", { weight: ["400", "700"], variable: "--font-display", display: "swap", preload: false }],
      ["Noto_Sans_KR", { weight: ["400", "500", "700"], variable: "--font-body", display: "swap", preload: false }],
    ]);
  });

  it("calls them exactly as the Korean layout does: with subsets: [\"latin\"] the loader preloaded 94 Korean slices of Gowun Batang (layout.tsx)", async () => {
    await import("../../(ko)/layout");
    expect(fontCalls.slice(2, 4)).toEqual(fontCalls.slice(0, 2));
    // Loading the Korean layout's modules from this disk can take several seconds when other test files read it too.
  }, 60_000);

  it("is <html lang=\"ko\"> in a build that does not route English, should the /en rewrite ever be bypassed: what it shows there is Korean", () => {
    for (const [publicFlag, previewFlag] of [[undefined, undefined], [undefined, "ja"]] as const) {
      build(publicFlag, previewFlag);
      expect(rendered(), `${publicFlag} ${previewFlag}`).toMatch(/^<html lang="ko" class="display-font body-font">/);
    }
  });

  it("holds the characters' SVG defs (the cat and the rabbit need them) and no script", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const html = rendered();
    expect(html).toContain('id="sl-cat-fur"');
    expect(html).not.toContain("<script");
  });

  it("hands its client components the English common messages in a build that routes English", () => {
    for (const [publicFlag, previewFlag] of [[undefined, "en"], ["en", undefined]] as const) {
      vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
      vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
      expect(rendered(), `${publicFlag} ${previewFlag}`).toContain('<p data-locale="en">Starlog</p>');
    }
  });

  it("hands them no English in a build that does not route it, should the /en rewrite ever be bypassed: they stay Korean", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(rendered()).toContain('<p data-locale="ko">스타로그</p>');
  });

  it("mounts its own route tracker once, like the Korean layout's RouteTracker, whether or not the build routes English", () => {
    for (const [publicFlag, previewFlag] of [[undefined, "en"], [undefined, undefined]] as const) {
      build(publicFlag, previewFlag);
      expect(rendered().split("[route tracker]"), `${publicFlag} ${previewFlag}`).toHaveLength(2);
    }
  });

  it("has the Korean pages' viewport", async () => {
    const { viewport: koViewport } = await import("../../(ko)/layout");
    expect(viewport).toEqual(koViewport);
  });

  it("loads no app-mode script, no Meta pixel (off on English pages until the owner says, plan 7.4) and not the Korean consent banner", () => {
    const source = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
    expect(source).not.toMatch(/APP_MODE_SCRIPT|lib\/app\/mode|AppMode|MetaPixel|metaPixel|components\/seo\/ConsentBanner["']/);
  });

  it("mounts the English consent banner with the English copy and GA4 with locale en, once each, in a build that routes English (plan 7.4)", () => {
    for (const [publicFlag, previewFlag] of [[undefined, "en"], ["en", undefined]] as const) {
      build(publicFlag, previewFlag);
      const html = rendered();
      expect(html.split("[consent Allow]"), `${publicFlag} ${previewFlag}`).toHaveLength(2);
      expect(html.split("[ga en]"), `${publicFlag} ${previewFlag}`).toHaveLength(2);
    }
  });

  it("mounts neither in a build that does not route English, should the /en rewrite ever be bypassed: no English copy, no hit counted as English", () => {
    build(undefined, undefined);
    expect(rendered()).not.toMatch(/\[consent|\[ga/);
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

describe("metadataBase and the English host (lib/i18n/enHost.ts)", () => {
  it("is starlog with the flag unset (as before), or without split hosts", async () => {
    build(undefined, "en");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", undefined);
    expect((await generateMetadata()).metadataBase?.toString()).toBe("https://starlog.yeolmaeapps.kr/");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
    expect((await generateMetadata()).metadataBase?.toString()).toBe("https://starlog.yeolmaeapps.kr/");
  });

  it("is the English host in a build that has one, so canonicals and Open Graph URLs resolve there", async () => {
    build(undefined, "en");
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    expect((await generateMetadata()).metadataBase?.toString()).toBe("https://starlog.studioyeolmae.com/");
  });
});
