// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import EnGuideLayout from "./layout";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

const ROUTED = [[undefined, "en"], ["en", undefined]] as const;

describe("the English guide's layout", () => {
  it("adds only its children in a build that does not route English: no English site data, no font mark", () => {
    build(undefined, undefined);
    const { container } = render(<EnGuideLayout><p>child</p></EnGuideLayout>);
    expect(screen.getByText("child")).toBeTruthy();
    expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
    expect(container.querySelector("[data-guide-fonts]")).toBeNull();
    expect(container.innerHTML).toBe("<p>child</p>");
  });

  it("names the English guide's site and marks the fonts in a build that routes English", () => {
    for (const [publicFlag, previewFlag] of ROUTED) {
      build(publicFlag, previewFlag);
      const { container } = render(<EnGuideLayout><p>child</p></EnGuideLayout>);
      expect(screen.getByText("child")).toBeTruthy();
      expect(container.querySelector("[data-guide-fonts]"), `${publicFlag} ${previewFlag}`).not.toBeNull();
      const script = container.querySelector('script[type="application/ld+json"]');
      expect(script, `${publicFlag} ${previewFlag}`).not.toBeNull();
      expect(JSON.parse(script?.textContent ?? "null")).toBeTruthy();
      cleanup();
    }
  });
});
