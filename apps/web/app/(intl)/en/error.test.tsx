// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { MESSAGES } from "@/lib/i18n/messages";
import { pickMessages } from "@/lib/i18n/translate";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnPageError from "./error";
import EnRootLayout from "./layout";

// The layout loads its fonts through the Next compiler, which is not running here.
vi.mock("next/font/google", () => ({ Gowun_Batang: () => ({ variable: "" }), Noto_Sans_KR: () => ({ variable: "" }) }));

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
const PROPS = { error: Object.assign(new Error("boom"), { digest: "1" }), retry: () => {} };

/** The error screen as Next shows it: inside the English root layout, which gives (or withholds) the English messages. */
function underLayout() {
  const html = renderToStaticMarkup(EnRootLayout({ params: Promise.resolve({}), children: <EnPageError {...PROPS} /> }));
  const body = document.createElement("div");
  body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  return { html, body };
}

describe("the English error screen (a page under /en that breaks while it is shown)", () => {
  it("is English in a build that routes English: one h1, a retry, one way home in the scope, never indexed", () => {
    for (const [publicFlag, previewFlag] of [[undefined, "en"], ["en", undefined]] as const) {
      build(publicFlag, previewFlag);
      const { html, body } = underLayout();
      expect(body.querySelectorAll("h1")).toHaveLength(1);
      expect(body.querySelector("h1")?.textContent).toBe("We couldn't show this screen");
      expect(body.textContent).toContain("Something went wrong for a moment.");
      expect(body.querySelector("button")?.textContent).toBe("Try again");
      expect([...body.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Go home", "/en"]]);
      expect(html).toContain("<title>Something went wrong · Starlog</title>");
      expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
      expectScopedLinks(body);
      expect(body.innerHTML, `${publicFlag} ${previewFlag}`).not.toMatch(HANGUL);
    }
  });

  it("tries the page again", () => {
    const retry = vi.fn();
    render(
      <LocaleProvider locale="en" messages={pickMessages("en", ["common", "error"])}>
        <EnPageError error={PROPS.error} retry={retry} />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("is the Korean error screen in a build that does not route English, should the /en rewrite ever be bypassed", () => {
    for (const [publicFlag, previewFlag] of [[undefined, undefined], [undefined, "ja"]] as const) {
      build(publicFlag, previewFlag);
      const { html, body } = underLayout();
      expect(body.querySelector("h1")?.textContent).toBe("화면을 보여 드리지 못했어요");
      expect(html).not.toMatch(/couldn't show|Something went wrong|Try again|Go home|Sajuju|told in tarot cards/);
    }
  });

  it("holds no English copy itself, so its client chunk carries none: the words come only through the layout's provider", () => {
    // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
    const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
    const source = readFileSync(join(web, "app/(intl)/en/error.tsx"), "utf8");
    const words = [...Object.values(MESSAGES.en.error), MESSAGES.en.common.site.tagline, MESSAGES.en.common.notFound.home];
    for (const text of words) expect(source, text).not.toContain(text.replace(/\s*·\s*\{site\}$/, ""));
  });
});
