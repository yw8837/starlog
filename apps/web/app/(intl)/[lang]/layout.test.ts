import { afterEach, describe, expect, it, vi } from "vitest";
import { generateStaticParams } from "./layout";

afterEach(() => vi.unstubAllEnvs());

describe("the locales the second root layout builds", () => {
  it("is none when the build names no locale: Korean has its own root layout, app/(ko)", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(generateStaticParams()).toEqual([]);
  });

  it("is a preview locale the build names", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(generateStaticParams()).toEqual([{ lang: "en" }]);
  });
});
