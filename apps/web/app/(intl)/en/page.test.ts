import { afterEach, describe, expect, it, vi } from "vitest";
import EnHome, { generateMetadata } from "./page";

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

  it("is a 404 with the not-found title in a build that does not route English, so no English page is built", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(thrownBy(() => EnHome())).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await generateMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});
