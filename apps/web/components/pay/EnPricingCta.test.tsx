// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import pricing from "@/lib/i18n/messages/en/pricing.json";

const trackEn = vi.hoisted(() => vi.fn(() => true));
const trackEnWhenReady = vi.hoisted(() => vi.fn(() => () => {}));
vi.mock("@/lib/analytics.en", () => ({ trackEn, trackEnWhenReady, resultEntryEn: () => "form" }));
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});

const { EnPricingCta } = await import("./EnPricingCta");
const { EnFreeResultView } = await import("./EnFunnel");

const HANGUL = /\p{Script=Hangul}/u;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  trackEn.mockClear();
  trackEnWhenReady.mockClear();
});

describe("EnPricingCta: an English free result's way to /en/pricing", () => {
  it("is nothing while the commerce pages are off (/en/pricing is a 404 then)", () => {
    const { container } = render(<EnPricingCta tool="now" />);
    expect(container.innerHTML).toBe("");
  });

  it("with the commerce pages on: one line and the link to /en/pricing, in English, from the pricing copy", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    const { container } = render(<EnPricingCta tool="birth_card" />);
    expect(container.textContent).toContain(pricing.toolCta.line);
    const link = screen.getByRole("link", { name: pricing.toolCta.link });
    expect(link.getAttribute("href")).toBe("/en/pricing");
    expect(container.textContent).not.toMatch(HANGUL);
    expect(container.querySelectorAll("a")).toHaveLength(1);
  });

  it("sends paid_cta_click with the tool and item_id pricing when followed", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    render(<EnPricingCta tool="saju_grade" />);
    fireEvent.click(screen.getByRole("link", { name: pricing.toolCta.link }));
    expect(trackEn).toHaveBeenCalledWith("paid_cta_click", { tool: "saju_grade", item_id: "pricing" });
  });
});

describe("EnFreeResultView", () => {
  it("sends free_result_view for its tool as it mounts, with its entry, and renders nothing", () => {
    const { container } = render(<EnFreeResultView tool="birth_card" />);
    expect(container.innerHTML).toBe("");
    expect(trackEnWhenReady).toHaveBeenCalledWith("free_result_view", { tool: "birth_card", entry: "form" });
  });
});
