// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOT_FOUND_METADATA } from "@/lib/seo";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnNotFound, { generateMetadata } from "./not-found";

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", ""));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const ROUTED = [[undefined, "en"], ["en", undefined]] as const;

describe("the English 404 (every notFound() under /en, the /en/… catch-all's included)", () => {
  it("is English with one way home, in the scope, in a build that routes English", () => {
    for (const [publicFlag, previewFlag] of ROUTED) {
      build(publicFlag, previewFlag);
      const { container } = render(<EnNotFound />);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("We couldn't find that page");
      expect(screen.getByText("The address may have changed, or the page isn't open yet.")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe("/en");
      expect(screen.getByRole("img", { name: "Sajuju, the white rabbit librarian" })).toBeTruthy();
      expectScopedLinks(container);
      expect(container.innerHTML, `${publicFlag} ${previewFlag}`).not.toMatch(HANGUL);
      cleanup();
    }
  });

  it("has an English title and stays out of search there", async () => {
    for (const [publicFlag, previewFlag] of ROUTED) {
      build(publicFlag, previewFlag);
      expect(await generateMetadata()).toEqual({ title: "We couldn't find that page · Starlog", robots: { index: false, follow: false } });
    }
  });

  it("is the Korean 404, title included, in a build that does not route English, should the /en rewrite ever be bypassed", async () => {
    for (const [publicFlag, previewFlag] of [[undefined, undefined], [undefined, "ja"]] as const) {
      build(publicFlag, previewFlag);
      const { container } = render(<EnNotFound />);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("찾는 페이지가 없어요");
      expect(screen.getByRole("link", { name: "홈으로" }).getAttribute("href")).toBe("/");
      expect(container.innerHTML).not.toMatch(/couldn't find|Go home|Sajuju|told in tarot cards/);
      expect(await generateMetadata()).toEqual(NOT_FOUND_METADATA);
      cleanup();
    }
  });
});
