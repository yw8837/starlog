// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE, won } from "@/lib/config";
import { PREMIUM_IDS } from "@/lib/premium/products";
import { SET_START_HREF } from "@/lib/premium/setStart";
import { resetPremiumStatusForTests } from "@/lib/premium/status";

const trackKo = vi.hoisted(() => vi.fn((_event: string, _params?: Record<string, unknown>) => true));
vi.mock("@/lib/analytics.ko", () => ({ trackKo }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { NewYearOfferCards } = await import("./NewYearOfferCards");

/**
 * GET /api/premium/status as the server answers it: every product visible (or not), open for purchase as visible unless
 * `open` says otherwise, the set open (or not, or absent).
 */
function premiumStatus(visible: boolean, set?: boolean, open = visible) {
  const body = { products: PREMIUM_IDS.map((id) => ({ id, open, visible, opensAt: null })), ...(set === undefined ? {} : { set: { open: set } }) };
  const fetchMock = vi.fn(async () => Response.json(body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const at = (iso: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};

/** Renders, waits for the status request and its answer. */
async function show(fetchMock: ReturnType<typeof vi.fn>) {
  const view = render(<NewYearOfferCards tool="now" />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  await act(async () => {});
  return view;
}

beforeEach(() => at("2026-12-16T12:00:00+09:00"));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  trackKo.mockClear();
  resetPremiumStatusForTests();
});

describe("NewYearOfferCards: the paid offers under a free result", () => {
  it("shows 2027 신년운세 and the set, names and prices from the config, the saving as the two apart minus the set (3,900원)", async () => {
    await show(premiumStatus(true, true));
    const newyear = SITE.price.premium.find((p) => p.id === "newyear-2027")!;
    const match = SITE.price.premium.find((p) => p.id === "match")!;
    const saving = newyear.krw + match.krw - SITE.price.set.krw;
    expect(saving).toBe(3900);

    const one = screen.getByRole("region", { name: `${newyear.name} 전체 풀이` });
    expect(one.textContent).toContain(won(newyear.krw));
    expect(one.querySelector("a")!.getAttribute("href")).toBe("/premium/newyear-2027");

    const set = screen.getByRole("region", { name: `${SITE.price.set.name} 세트` });
    expect(set.textContent).toContain(won(SITE.price.set.krw));
    expect(set.textContent).toContain(`따로 사면 ${won(newyear.krw + match.krw)}, ${won(saving)} 아껴요`);
    expect(set.querySelector("a")!.getAttribute("href")).toBe(SET_START_HREF);
    // The free preview first, never straight to the checkout; the preview offers the set (components/premium/PremiumUnlock.tsx).
    expect(SET_START_HREF).toBe("/premium/newyear-2027/new?set=1");
    expect(set.textContent).toContain("신년운세 미리보기를 본 뒤 세트로 결제할 수 있어요");
    expect(one.textContent).toContain("제목과 한 해 요약은 로그인하면 무료예요");
    expect(document.querySelector('a[href^="/pay"]')).toBeNull();
    // No hype, no counters: the cards say what and how much only.
    expect(document.body.textContent).not.toMatch(/베타|마감|남았|한정|%|점수/);
  });

  it("sends paid_cta_click with the tool and the product on a tap", async () => {
    await show(premiumStatus(true, true));
    fireEvent.click(screen.getByRole("link", { name: "2027 신년운세 무료 미리보기와 샘플 보기" }));
    fireEvent.click(screen.getByRole("link", { name: `${SITE.price.set.name} 세트, 무료 미리보기부터 보기` }));
    expect(trackKo.mock.calls).toEqual([
      ["paid_cta_click", { tool: "now", item_id: "newyear-2027" }],
      ["paid_cta_click", { tool: "now", item_id: "set-2027" }],
    ]);
  });

  it("renders nothing before the status answers, nor when it could not be read", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    const { container } = render(<NewYearOfferCards tool="now" />);
    expect(container.innerHTML).toBe("");
    cleanup();
    resetPremiumStatusForTests();
    const failing = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", failing);
    const view = await show(failing);
    expect(view.container.innerHTML).toBe("");
  });

  it("names each link by its product, for a screen reader's list of links", async () => {
    await show(premiumStatus(true, true));
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("aria-label"))).toEqual([
      "2027 신년운세 무료 미리보기와 샘플 보기",
      `${SITE.price.set.name} 세트, 무료 미리보기부터 보기`,
    ]);
  });

  it("leaves 2027 신년운세 out while it is visible but not open for purchase here (no tap into a 준비 중 page)", async () => {
    const { container } = await show(premiumStatus(true, false, false));
    expect(container.innerHTML).toBe("");
    cleanup();
    resetPremiumStatusForTests();
    await show(premiumStatus(true, true, false));
    expect(screen.queryByRole("region", { name: "2027 신년운세 전체 풀이" })).toBeNull();
    expect(screen.getByRole("region", { name: `${SITE.price.set.name} 세트` })).toBeTruthy();
  });

  it("renders nothing while premium is not visible here", async () => {
    const { container } = await show(premiumStatus(false, true));
    expect(container.innerHTML).toBe("");
    expect(document.querySelector('a[href^="/premium"], a[href^="/pay"]')).toBeNull();
  });

  it("renders nothing once 2027 신년운세's sales window has closed (2027-12-01 KST)", async () => {
    at("2027-12-01T00:00:00+09:00");
    const { container } = await show(premiumStatus(true, true));
    expect(container.innerHTML).toBe("");
  });

  it("leaves the set out while the server does not sell it (closed, or an older answer without it)", async () => {
    await show(premiumStatus(true, false));
    expect(screen.getByRole("region", { name: "2027 신년운세 전체 풀이" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: `${SITE.price.set.name} 세트` })).toBeNull();
    cleanup();
    resetPremiumStatusForTests();
    await show(premiumStatus(true));
    expect(screen.queryByRole("region", { name: `${SITE.price.set.name} 세트` })).toBeNull();
  });

  it("leaves the set out before its opening moment, even where the status says open", async () => {
    at(new Date(Date.parse(SITE.price.set.opensAt) - 1).toISOString());
    await show(premiumStatus(true, true));
    expect(screen.getByRole("region", { name: "2027 신년운세 전체 풀이" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: `${SITE.price.set.name} 세트` })).toBeNull();
  });
});
