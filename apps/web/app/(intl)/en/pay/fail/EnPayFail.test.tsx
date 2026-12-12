// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import pay from "@/lib/i18n/messages/en/pay.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnPayFailPage, { generateMetadata } from "./page";

const ORDER = "ord_abcdef123456";
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  window.history.replaceState(null, "", `/en/pay/fail?order=${ORDER}&email=buyer%40example.com&status=failed`);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const page = (query: Record<string, string>) => EnPayFailPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as PageProps<"/en/pay/fail">);

describe("/en/pay/fail (plan 2026-12-07 task 7.2)", () => {
  it("is the English 404 while NEXT_PUBLIC_EN_COMMERCE_PAGES is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    await expect(page({ order: ORDER })).rejects.toHaveProperty("digest", NOT_FOUND);
  });

  it("keeps only ?order= in the address, says it was not completed (never that nothing was charged: Dodo returns here on cancel) and links back to the order's reading and to the account", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url !== `/api/pay/orders?id=${ORDER}`) throw new TypeError(`unexpected fetch ${url}`);
      return Response.json({ orderId: ORDER, productId: "tarot", status: "failed", returnTo: "/en/now", signedIn: true });
    });
    const { container } = render(await page({ order: ORDER, email: "buyer@example.com" }));
    expect(window.location.search).toBe(`?order=${ORDER}`);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(pay.fail.title);
    expect(pay.fail.body).toBe("The payment wasn't completed. Your purchases are listed in your account.");
    expect(container.textContent).toContain(pay.fail.body);
    expect(container.textContent).not.toMatch(/charged/i);
    await waitFor(() => expect(screen.getByRole("link", { name: pay.fail.back }).getAttribute("href")).toBe("/en/now"));
    expect(screen.getByRole("link", { name: pay.fail.account }).getAttribute("href")).toBe("/en/me");
    expect(container.innerHTML).not.toContain("buyer");
    expectScopedLinks(container);
  });

  it("no link back for a returnTo outside the English pages", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ orderId: ORDER, productId: "tarot", status: "failed", returnTo: "/tarot", signedIn: false }));
    render(await page({ order: ORDER }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole("link", { name: pay.fail.back })).toBeNull();
  });

  it("is out of search and sends no referrer", async () => {
    expect(await generateMetadata()).toEqual({ title: "Payment cancelled · Starlog", robots: { index: false, follow: false }, referrer: "no-referrer" });
  });
});
