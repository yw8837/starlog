// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnPrivacyPage, { generateMetadata as privacyMetadata } from "./privacy/page";
import EnTermsPage, { generateMetadata as termsMetadata } from "./terms/page";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is, so a test tells them apart by the tag. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

/** connection() needs Next's request scope, which a test has not: it resolves here. */
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

/** A KST instant, on the browser-independent clock the pages read (Date.now()). */
const at = (iso: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse(iso));
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
  at("2026-12-05T12:00:00+09:00");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const NOTICE = "An English translation is in preparation; the Korean original governs.";

/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const POLICIES = [
  { name: "privacy", path: "/privacy", heading: "Privacy Policy", Page: EnPrivacyPage, metadata: privacyMetadata },
  { name: "terms", path: "/terms", heading: "Terms of Service", Page: EnTermsPage, metadata: termsMetadata },
] as const;

describe.each(POLICIES)("the English $name page (plan 2026-12-02 Stage 1.7)", ({ path, heading, Page, metadata }) => {
  it("is the policy's heading, its effective date and the notice that the Korean original governs", async () => {
    render(await Page());
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([heading]);
    expect(screen.getAllByText(NOTICE, { exact: false })).toHaveLength(1);
  });

  it("links the Korean original: a plain <a> (a full page load into the Korean root layout), hrefLang=\"ko\", data-locale-exit, English words so no lang", async () => {
    render(await Page());
    const original = within(screen.getByRole("main")).getByRole("link", { name: "Read the Korean original" });
    expect([original.getAttribute("href"), original.getAttribute("hreflang"), original.hasAttribute("data-locale-exit"), original.getAttribute("lang")]).toEqual([path, "ko", true, null]);
    expect(original.hasAttribute("data-next-link")).toBe(false);
  });

  it("renders no policy body while no legal unit is reviewed in the ledger: the notice alone, no section or second heading", async () => {
    render(await Page());
    const main = screen.getByRole("main");
    expect(within(main).getAllByRole("heading").map((h) => h.textContent)).toEqual([heading]);
    expect(main.querySelectorAll("section, h2, ol, ul, table")).toHaveLength(0);
    expect(main.querySelectorAll("p")).toHaveLength(2);
  });

  it("has the English tab bar and footer for this page: the 한국어 link goes to the Korean policy, the footer links both English policies", async () => {
    render(await Page());
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe(path);
    const site = within(footer).getByRole("navigation", { name: "About this site" });
    expect([...within(site).getAllByRole("link")].slice(0, 2).map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Privacy", "/en/privacy"],
      ["Terms", "/en/terms"],
    ]);
  });

  it("has no Hangul outside the parts marked Korean, and only links in the English scope (its Korean original as a policy exit)", async () => {
    const { container } = render(await Page());
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("titles itself in English and leaves robots to the layout (noindex while English is a preview)", async () => {
    expect(await metadata()).toEqual({ title: `${heading} · Starlog` });
  });

  it("is still a 404 in a build that does not route English", async () => {
    build(undefined, undefined);
    await expect(Page()).rejects.toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
  });
});

/**
 * The two pages as a build with `pixel` as NEXT_PUBLIC_META_PIXEL_ID has them: lib/metaPixel.ts reads it once, on import, so
 * fresh modules (as components/legal/metaPrivacy.test.tsx does), whatever the environment running the tests holds.
 */
async function builtWithPixel(pixel: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", pixel);
  return [(await import("./privacy/page")).default, (await import("./terms/page")).default] as const;
}
const PIXEL = "123456789012345";

describe("the effective date: the Korean page's, from the same lib/legal.ts source at the time of the request, in English (formatIsoDate)", () => {
  const shown = async (Page: typeof EnPrivacyPage) => {
    const { container } = render(await Page());
    const time = container.querySelector("main time");
    const line = [time?.parentElement?.textContent, time?.getAttribute("dateTime")];
    cleanup();
    return line;
  };

  it("today, no Meta pixel id built in: both policies in force from 2026-10-31 (the sync revision)", { timeout: 30_000 }, async () => {
    const [privacy, terms] = await builtWithPixel("");
    expect(await shown(privacy)).toEqual(["Effective October 31, 2026", "2026-10-31"]);
    expect(await shown(terms)).toEqual(["Effective October 31, 2026", "2026-10-31"]);
  });

  it("today, a Meta pixel id built in: the privacy policy from the Meta revision (2026-11-17), the terms as without one", { timeout: 30_000 }, async () => {
    const [privacy, terms] = await builtWithPixel(PIXEL);
    expect(await shown(privacy)).toEqual(["Effective November 17, 2026", "2026-11-17"]);
    expect(await shown(terms)).toEqual(["Effective October 31, 2026", "2026-10-31"]);
  });

  it("on 2026-10-30, before it, with and without a Meta pixel id (its revision not yet in force): the privacy policy's GA revision, the terms' premium clauses", { timeout: 30_000 }, async () => {
    at("2026-10-30T12:00:00+09:00");
    for (const pixel of ["", PIXEL]) {
      const [privacy, terms] = await builtWithPixel(pixel);
      expect(await shown(privacy), pixel).toEqual(["Effective October 30, 2026", "2026-10-30"]);
      expect(await shown(terms), pixel).toEqual(["Effective October 20, 2026", "2026-10-20"]);
    }
  });
});
