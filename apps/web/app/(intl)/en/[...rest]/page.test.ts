import { afterEach, describe, expect, it, vi } from "vitest";
import EnOutsideScope from "./page";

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

describe("any /en path no English page has (plan 2026-12-02 R8)", () => {
  it("is the English 404 in a build that routes English, so a hidden feature is unreachable by URL", () => {
    for (const [publicFlag, previewFlag] of [[undefined, "en"], ["en", undefined]] as const) {
      vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
      vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
      expect(thrownBy(() => EnOutsideScope()), `${publicFlag} ${previewFlag}`).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    }
  });
});
