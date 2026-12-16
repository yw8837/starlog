import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import EnRootLayout from "./layout";
import EnHome, { generateMetadata } from "./page";

// The layout loads its fonts through the Next compiler, which is not running here.
vi.mock("next/font/google", () => ({ Gowun_Batang: () => ({ variable: "" }), Noto_Sans_KR: () => ({ variable: "" }) }));

afterEach(() => vi.unstubAllEnvs());

/** What notFound() throws (next/navigation): Next answers it with a 404. */
function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("the English home", () => {
  it("shows the site's English name in a build that previews English", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(thrownBy(() => EnHome())).toBeUndefined();
    expect((await generateMetadata()).title).toBe("Starlog");
  });

  it("renders the hero's headline as its one <h1> in a build that previews English", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const html = renderToStaticMarkup(EnHome());
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toMatch(/<h1\b[^>]*>.*Pull one card\..*Read one line\..*No sign-up\..*<\/h1>/);
  });

  it("is one English document: the layout renders a single <html lang=\"en\"> around it", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const html = renderToStaticMarkup(EnRootLayout({ params: Promise.resolve({}), children: EnHome() }));
    expect(html.match(/<html\b/g)).toHaveLength(1);
    expect(html).toMatch(/^<html lang="en"[\s>]/);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
  });

  it("is a 404 with the not-found title in a build that does not route English, so no English page is built", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(thrownBy(() => EnHome())).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await generateMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});
