// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GA_MEASUREMENT_ID, gaDisableKey } from "@/lib/analytics";
import { chooseAnalytics } from "@/lib/analyticsConsent";
import EnHome from "./page";

/**
 * Review S3 (design 11): following a reading's sample link on the English home (the product row → /en/pricing#sample-<id>)
 * sends `sample_open` with the reading as item_id, only once the visitor allowed analytics. The samples printed in a lock or a
 * landing have no step of their own: they send nothing beyond the lock's lock_view (./SampleLink.tsx).
 */

/** next/link as a plain <a> that keeps its onClick, as the real one calls it. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});

const IDS = ["tarot", "saju", "tarot-deep", "match", "newyear-2027", "set-2027"];

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
});
afterEach(() => {
  cleanup();
  chooseAnalytics("denied", false);
  delete (window as unknown as Record<string, unknown>)[gaDisableKey(GA_MEASUREMENT_ID)];
  delete window.gtag;
  window.localStorage.clear();
  vi.unstubAllEnvs();
});

/** Follows every product row's link (the navigation itself stopped), in order. */
function followAll(container: HTMLElement) {
  container.addEventListener("click", (event) => event.preventDefault());
  const links = within(screen.getByRole("list", { name: "Readings and prices" })).getAllByRole("link");
  expect(links.map((a) => a.getAttribute("href"))).toEqual(IDS.map((id) => `/en/pricing#sample-${id}`));
  for (const link of links) fireEvent.click(link);
}

describe("sample_open on the English home (review S3)", () => {
  it("sends nothing before the visitor allowed analytics", () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    chooseAnalytics("denied", false);
    followAll(render(<EnHome />).container);
    expect(gtag).not.toHaveBeenCalled();
  });

  it("with consent, each sample link sends sample_open with its reading, no address", () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    chooseAnalytics("granted", false);
    followAll(render(<EnHome />).container);
    expect(gtag.mock.calls).toEqual(IDS.map((id) => ["event", "sample_open", { item_id: id, locale: "en" }]));
    expect(JSON.stringify(gtag.mock.calls)).not.toMatch(/pricing|#|@/);
  });
});
