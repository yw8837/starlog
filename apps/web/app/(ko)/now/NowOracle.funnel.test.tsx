// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PREMIUM_IDS } from "@/lib/premium/products";
import { resetPremiumStatusForTests } from "@/lib/premium/status";

/** The funnel events of 지금의 한 장 (lib/analytics.ko.ts, mocked: what is sent and when is its own test's). */
const trackKo = vi.hoisted(() => vi.fn((_event: string, _params?: Record<string, unknown>) => true));
const trackKoWhenReady = vi.hoisted(() => vi.fn(() => () => {}));
vi.mock("@/lib/analytics.ko", () => ({ trackKo, trackKoWhenReady, resultEntry: () => "form" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { NowOracle } = await import("./NowOracle");

const tableCards = () => screen.getAllByRole("button", { name: /^카드 \d+$/ });

function premiumStatus(visible: boolean) {
  const fetchMock = vi.fn(async () => Response.json({ products: PREMIUM_IDS.map((id) => ({ id, open: visible, visible, opensAt: null })), set: { open: visible } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  // Only the clock is fixed: the instant draw's zero-length timers run for real.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T12:00:00+09:00"));
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  trackKo.mockClear();
  trackKoWhenReady.mockClear();
  resetPremiumStatusForTests();
  window.localStorage.clear();
});

describe("지금의 한 장: the funnel events", () => {
  it("tool_start on the pick, free_result_view once the answer turns, paid_cta_click on the offer cards", async () => {
    premiumStatus(true);
    render(<NowOracle instant />);
    expect(trackKo).not.toHaveBeenCalled();
    expect(trackKoWhenReady).not.toHaveBeenCalled();

    fireEvent.click(tableCards()[3]!);
    expect(trackKo.mock.calls).toEqual([["tool_start", { tool: "now" }]]);
    await screen.findByRole("button", { name: "한 번 더 뽑기" });
    // The card turns just after the button shows; the event follows the turn, so wait for it rather than race it.
    await waitFor(() => expect(trackKoWhenReady.mock.calls).toEqual([["free_result_view", { tool: "now", entry: "form" }]]));

    // The free next steps stay; the offers come under them.
    expect(screen.getByRole("link", { name: /카드 3장|이어 읽기/ })).toBeTruthy();
    fireEvent.click(await screen.findByRole("link", { name: "2027 신년운세 무료 미리보기와 샘플 보기" }));
    fireEvent.click(screen.getByRole("link", { name: /세트, 무료 미리보기부터 보기$/ }));
    expect(trackKo.mock.calls.slice(1)).toEqual([
      ["paid_cta_click", { tool: "now", item_id: "newyear-2027" }],
      ["paid_cta_click", { tool: "now", item_id: "set-2027" }],
    ]);
  });

  it("each 한 번 더 뽑기 is a new start and a new result", async () => {
    premiumStatus(false);
    render(<NowOracle instant />);
    fireEvent.click(tableCards()[0]!);
    const again = await screen.findByRole("button", { name: "한 번 더 뽑기" });
    // The answer turns in a timer (outside act): its effects run in a later task than the DOM change findByRole sees, so the
    // count is waited for, not read at once.
    await waitFor(() => expect(trackKoWhenReady.mock.calls).toEqual([["free_result_view", { tool: "now", entry: "form" }]]));
    fireEvent.click(again);
    fireEvent.click(tableCards()[1]!);
    await screen.findByRole("button", { name: "한 번 더 뽑기" });
    expect(trackKo.mock.calls.filter(([event]) => event === "tool_start")).toHaveLength(2);
    await waitFor(() =>
      expect(trackKoWhenReady.mock.calls).toEqual([
        ["free_result_view", { tool: "now", entry: "form" }],
        ["free_result_view", { tool: "now", entry: "form" }],
      ]),
    );
  });

  it("no offer beside the care lines", async () => {
    premiumStatus(true);
    render(<NowOracle instant />);
    fireEvent.change(screen.getByLabelText("고민 한 줄"), { target: { value: "죽고 싶어" } });
    fireEvent.click(tableCards()[2]!);
    await screen.findByRole("button", { name: "한 번 더 뽑기" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("link", { name: "2027 신년운세 무료 미리보기와 샘플 보기" })).toBeNull();
    expect(document.querySelector('a[href^="/premium"], a[href^="/pay"]')).toBeNull();
  });
});
