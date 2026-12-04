import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertEnglishRouted, unroutedEnglishMetadata } from "./enRouted";

afterEach(() => vi.unstubAllEnvs());

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

/** What notFound() throws (next/navigation): Next answers it with a 404. */
function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("the English pages' own guard (the second one: next.config.ts rewrites /en to the Korean 404 first)", () => {
  it("is a 404 with the not-found title and noindex in a build that does not route English", () => {
    build(undefined, undefined);
    expect(thrownBy(assertEnglishRouted)).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(unroutedEnglishMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });

  it("lets the page and its own metadata through in a build that previews English or makes it public", () => {
    for (const [publicFlag, previewFlag] of [
      [undefined, "en"],
      ["en", undefined],
    ] as const) {
      build(publicFlag, previewFlag);
      expect(thrownBy(assertEnglishRouted), `${publicFlag} ${previewFlag}`).toBeUndefined();
      expect(unroutedEnglishMetadata(), `${publicFlag} ${previewFlag}`).toBeUndefined();
    }
  });
});

/** Every page.tsx under app/(intl)/en, as a path relative to it with "/" separators. */
const EN_DIR = new URL("../../app/(intl)/en/", import.meta.url);
const pages = readdirSync(EN_DIR, { recursive: true })
  .map((path) => String(path).replaceAll("\\", "/"))
  .filter((path) => path === "page.tsx" || path.endsWith("/page.tsx"));

describe("every page under app/(intl)/en", () => {
  it("is found on disk (the English home at least)", () => {
    expect(pages).toContain("page.tsx");
  });

  it("calls assertEnglishRouted(), so a page added later cannot render English in a build that does not route it", () => {
    for (const page of pages) expect(readFileSync(new URL(page, EN_DIR), "utf8"), page).toMatch(/\bassertEnglishRouted\(\)/);
  });

  it("has no static metadata, and its generateMetadata starts from unroutedEnglishMetadata(): a 404 keeps the 404's title", () => {
    for (const page of pages) {
      const source = readFileSync(new URL(page, EN_DIR), "utf8");
      expect(source, page).not.toMatch(/export\s+const\s+metadata\b/);
      if (/\bgenerateMetadata\b/.test(source)) expect(source, page).toMatch(/\bunroutedEnglishMetadata\(\)/);
    }
  });
});
