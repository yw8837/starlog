// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleEn } from "@/lib/i18n/samples.en";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnPricingPage, { generateMetadata } from "./page";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

/** The two locale flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

/** The English launch's build flags (lib/enFlags.ts). */
function flags({ pages, notify = "", sales = "" }: { pages: string | undefined; notify?: string; sales?: string }) {
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", pages);
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", notify);
  vi.stubEnv("NEXT_PUBLIC_EN_SALES", sales);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
  flags({ pages: undefined });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const HANGUL = /\p{Script=Hangul}/u;
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const rows = () => within(screen.getByRole("list", { name: "Readings and prices" })).getAllByRole("listitem");

describe("/en/pricing (plan 2026-12-07 task 1.6)", () => {
  it("is the English 404 while NEXT_PUBLIC_EN_COMMERCE_PAGES is off, titled as one and noindex", async () => {
    for (const value of [undefined, "", "0", "true"]) {
      flags({ pages: value, notify: "1", sales: "1" });
      await expect(EnPricingPage(), String(value)).rejects.toHaveProperty("digest", NOT_FOUND);
      expect(await generateMetadata(), String(value)).toEqual({ title: "We couldn't find that page · Starlog", robots: { index: false, follow: false } });
    }
  });

  it("is still a 404 in a build that does not route English, the flag on or not", async () => {
    build(undefined, undefined);
    for (const value of [undefined, "1"]) {
      flags({ pages: value });
      await expect(EnPricingPage(), String(value)).rejects.toHaveProperty("digest", NOT_FOUND);
    }
  });

  it("lists the six readings in the dollar table's order, each with its name, a line on what it is, and its price; each row is the sample anchor 8.1 fills", async () => {
    flags({ pages: "1" });
    render(await EnPricingPage());
    expect(rows().map((row) => row.id)).toEqual(Object.keys(INTL_USD_CENTS).map((id) => `sample-${id}`));
    // the row's own lines; its sample reading (task 8.1) is a figure of its own, below
    expect(rows().map((row) => [row.querySelector("h2")?.textContent, row.querySelectorAll(":scope > p").length, row.querySelector(":scope > p:last-of-type")?.textContent])).toEqual([
      ["Tarot reading", 2, "$3.99"],
      ["Four Pillars (Saju) reading", 2, "$9.99"],
      ["Deep tarot (10-card Celtic Cross)", 2, "$7.99"],
      ["Compatibility: how you two work together", 2, "$9.99"],
      ["Your 2027: themes to watch", 2, "$12.99"],
      ["2027 + Compatibility set", 2, "$19.99"],
    ]);
    expect(screen.getByRole("main").textContent).toContain("$19.99");
  });

  it("fills each row's anchor with its sample reading after the price (task 8.1), labelled Sample reading; the set, two of the others, has none", async () => {
    flags({ pages: "1" });
    render(await EnPricingPage());
    for (const row of rows()) {
      const id = row.id.replace(/^sample-/, "");
      const sample = sampleEn(id);
      const figure = row.querySelector("figure");
      if (!sample) {
        expect(id).toBe("set-2027");
        expect(figure).toBeNull();
        continue;
      }
      expect(figure?.querySelector("figcaption")?.textContent, id).toBe("Sample reading");
      expect([...figure!.querySelectorAll("p")].map((p) => p.textContent), id).toEqual([sample.setup, ...sample.paragraphs]);
      expect(row.lastElementChild, id).toBe(figure);
    }
    expect(rows().filter((row) => row.querySelector("figure"))).toHaveLength(5);
  });

  it("takes its prices from INTL_USD_CENTS through formatMoney: no amount, won(), ₩ or SITE.price of its own", async () => {
    const source = readFileSync(join(WEB, "app/(intl)/en/pricing/page.tsx"), "utf8");
    expect(source).toMatch(/\bINTL_USD_CENTS\b/);
    expect(source).toMatch(/\bformatMoney\(/);
    expect(source).not.toMatch(/\$\d|\b(?:399|999|799|1299|1999)\b|\bwon\s*\(|SITE\.price|₩/);
    flags({ pages: "1" });
    render(await EnPricingPage());
    expect(screen.getByRole("main").textContent).not.toMatch(/₩|\bwon\b|\bKRW\b|원/);
  });

  it("says each reading is paid once and carries the disclaimer, with no countdown, scarcity, discount or score", async () => {
    flags({ pages: "1", notify: "1" });
    render(await EnPricingPage());
    const main = screen.getByRole("main");
    expect(main.textContent).toContain("Each reading is a one-time payment, not a subscription.");
    expect(within(main).getAllByText("For entertainment and self-reflection.")).toHaveLength(1);
    expect(main.textContent).not.toMatch(/\b(?:countdown|timer|only|left|hurry|limited|save|saving|discount|deal|was|score)\b|%/i);
  });

  it("has no buy button and no way to checkout, even in a build with NEXT_PUBLIC_EN_SALES on", async () => {
    for (const sales of ["", "1"]) {
      flags({ pages: "1", notify: "1", sales });
      const { container } = render(await EnPricingPage());
      const main = screen.getByRole("main");
      expect(within(main).getAllByRole("button").map((button) => button.textContent), sales).toEqual(["Notify me"]);
      expect([...container.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((href) => /pay|checkout|order/i.test(href ?? "")), sales).toEqual([]);
      expect(main.textContent, sales).not.toMatch(/\b(?:buy|purchase|checkout|add to cart|pay now)\b/i);
      cleanup();
    }
  });

  it("shows no refund summary while the refund policy has no reviewed legal unit (task 1.7 waits for the owner)", async () => {
    flags({ pages: "1", notify: "1" });
    render(await EnPricingPage());
    expect(screen.getByRole("main").textContent).not.toMatch(/refund|7 days|seven days/i);
  });

  it("has the launch-notify form only when NEXT_PUBLIC_EN_NOTIFY is on: the email, the reading, the consent box", async () => {
    flags({ pages: "1" });
    render(await EnPricingPage());
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.queryByLabelText("Email")).toBeNull();
    cleanup();

    flags({ pages: "1", notify: "1" });
    render(await EnPricingPage());
    const form = screen.getByRole("form", { name: "Get one email when English readings open" });
    expect(within(form).getByLabelText("Email").getAttribute("type")).toBe("email");
    const reading = within(form).getByRole("combobox", { name: "Which reading are you interested in?" });
    expect([...reading.querySelectorAll("option")].map((option) => [option.getAttribute("value"), option.textContent])).toEqual([
      ["", "Choose one"],
      ["tarot", "Tarot reading"],
      ["saju", "Four Pillars (Saju) reading"],
      ["tarot-deep", "Deep tarot (10-card Celtic Cross)"],
      ["match", "Compatibility: how you two work together"],
      ["newyear-2027", "Your 2027: themes to watch"],
      ["set-2027", "2027 + Compatibility set"],
    ]);
    expect((within(form).getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });

  it("has no Hangul outside the parts marked Korean, only links in the English scope, and the footer's Pricing, Refunds and Contact", async () => {
    flags({ pages: "1", notify: "1" });
    const { container } = render(await EnPricingPage());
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
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe("/pricing");
  });

  it("titles itself in English and leaves robots to the layout (noindex while English is a preview)", async () => {
    flags({ pages: "1" });
    expect(await generateMetadata()).toEqual({ title: "Pricing · Starlog" });
  });
});
