// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatIsoDate } from "@/lib/i18n/isoDate";
import { legalEffectiveDate } from "@/lib/legal";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnContactPage, { generateMetadata as contactMetadata } from "./contact/page";
import EnRefundPage, { generateMetadata as refundMetadata } from "./refund/page";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is, so a test tells them apart by the tag. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

/** connection() needs Next's request scope, which a test has not: it resolves here. */
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));

/** The two locale flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}
const pages = (value: string | undefined) => vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", value);

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
  pages(undefined);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse("2026-12-05T12:00:00+09:00"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const HANGUL = /\p{Script=Hangul}/u;
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const NOTICE = "An English translation is in preparation; the Korean original governs.";

/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const PAGES = [
  // governs: a policy, whose Korean original governs; the contact page is no policy (review fix of 2026-12-07)
  { name: "refund", path: "/refund", heading: "Refund Policy", Page: EnRefundPage, metadata: refundMetadata, governs: true },
  { name: "contact", path: "/contact", heading: "Contact", Page: EnContactPage, metadata: contactMetadata, governs: false },
] as const;

describe.each(PAGES)("the English $name page (plan 2026-12-07 task 1.6)", ({ path, heading, Page, metadata, governs }) => {
  it("is the English 404 while NEXT_PUBLIC_EN_COMMERCE_PAGES is off, titled as one and noindex", async () => {
    for (const value of [undefined, "", "0"]) {
      pages(value);
      await expect(Page(), String(value)).rejects.toHaveProperty("digest", NOT_FOUND);
      expect(await metadata(), String(value)).toEqual({ title: "We couldn't find that page · Starlog", robots: { index: false, follow: false } });
    }
  });

  it("is still a 404 in a build that does not route English, the flag on or not", async () => {
    build(undefined, undefined);
    for (const value of [undefined, "1"]) {
      pages(value);
      await expect(Page(), String(value)).rejects.toHaveProperty("digest", NOT_FOUND);
    }
  });

  it("is PolicyShell's heading, the notice with the Korean original as a policy exit on the refund policy only (contact is no policy), and no body while no legal unit is reviewed (1.7)", async () => {
    pages("1");
    render(await Page());
    const main = screen.getByRole("main");
    expect(within(main).getAllByRole("heading").map((h) => h.textContent)).toEqual([heading]);
    expect(within(main).queryAllByText(NOTICE, { exact: false })).toHaveLength(governs ? 1 : 0);
    const original = within(main).queryByRole("link", { name: "Read the Korean original" });
    expect(original ? [original.getAttribute("href"), original.getAttribute("hreflang"), original.hasAttribute("data-locale-exit")] : null).toEqual(governs ? [path, "ko", true] : null);
    if (!governs) expect(main.textContent).not.toMatch(/Korean original|governs/);
    expect(main.querySelectorAll("section, h2, ol, ul, table")).toHaveLength(0);
  });

  it("shows no email address of its own: the support address waits for the owner (O2)", async () => {
    pages("1");
    render(await Page());
    const main = screen.getByRole("main");
    expect(main.querySelectorAll('a[href^="mailto:"]')).toHaveLength(0);
    expect(main.textContent).not.toMatch(/@/);
  });

  it("has no Hangul outside the parts marked Korean, only links in the English scope, and the footer's Pricing, Refunds and Contact", async () => {
    pages("1");
    const { container } = render(await Page());
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
    const site = within(screen.getByRole("contentinfo")).getByRole("navigation", { name: "About this site" });
    expect([...within(site).getAllByRole("link")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual(
      expect.arrayContaining([
        ["Pricing", "/en/pricing"],
        ["Refunds", "/en/refund"],
        ["Contact", "/en/contact"],
      ]),
    );
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe(path);
  });

  it("titles itself in English and leaves robots to the layout (noindex while English is a preview)", async () => {
    pages("1");
    expect(await metadata()).toEqual({ title: `${heading} · Starlog` });
  });
});

describe("the effective dates", () => {
  it("refund: the Korean refund page's 시행일 (lib/legal.ts legalEffectiveDate) at the time of the request, in English", async () => {
    pages("1");
    const { container } = render(await EnRefundPage());
    const time = container.querySelector("main time");
    expect([time?.parentElement?.textContent, time?.getAttribute("dateTime")]).toEqual([`Effective ${formatIsoDate("en", legalEffectiveDate(Date.now()))}`, legalEffectiveDate(Date.now())]);
  });

  it("contact: none, as the Korean contact page has none", async () => {
    pages("1");
    const { container } = render(await EnContactPage());
    expect(container.querySelector("main time")).toBeNull();
    expect(screen.getByRole("main").textContent).not.toMatch(/Effective/);
  });
});
