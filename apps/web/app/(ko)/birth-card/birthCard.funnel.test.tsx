// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PREMIUM_IDS } from "@/lib/premium/products";
import { resetPremiumStatusForTests } from "@/lib/premium/status";

/** The funnel events of 나를 닮은 타로 카드 (lib/analytics.ko.ts, mocked: what is sent and when is its own test's). */
const trackKo = vi.hoisted(() => vi.fn(() => true));
const trackKoWhenReady = vi.hoisted(() => vi.fn(() => () => {}));
vi.mock("@/lib/analytics.ko", () => ({ trackKo, trackKoWhenReady, resultEntry: () => "landing" }));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/birth-card",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { default: BirthCardResultPage } = await import("./[card]/page");
const { BirthCardForm } = await import("./BirthCardForm");

const params = (card: string) => ({ params: Promise.resolve({ card }) }) as never;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  trackKo.mockClear();
  trackKoWhenReady.mockClear();
  push.mockClear();
  resetPremiumStatusForTests();
});

describe("나를 닮은 타로 카드: the funnel events", () => {
  it("tool_start on a complete date's submit, with the tool only; nothing for an incomplete one", () => {
    const { container } = render(<BirthCardForm id="t" />);
    fireEvent.click(screen.getByRole("button", { name: "내 카드 찾기" }));
    expect(trackKo).not.toHaveBeenCalled();
    const form = within(container);
    fireEvent.change(form.getByLabelText("태어난 연도"), { target: { value: "1985" } });
    fireEvent.change(form.getByLabelText("태어난 월"), { target: { value: "7" } });
    fireEvent.change(form.getByLabelText("태어난 일"), { target: { value: "23" } });
    fireEvent.click(screen.getByRole("button", { name: "내 카드 찾기" }));
    expect(trackKo.mock.calls).toEqual([["tool_start", { tool: "birth_card" }]]);
    expect(push).toHaveBeenCalledWith("/birth-card/strength");
  });

  it("free_result_view as the card's page mounts; the offer cards and 가족·친구 것도 보기 send theirs", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T12:00:00+09:00"));
    const fetchMock = vi.fn(async () => Response.json({ products: PREMIUM_IDS.map((id) => ({ id, open: true, visible: true, opensAt: null })), set: { open: true } }));
    vi.stubGlobal("fetch", fetchMock);
    render(await BirthCardResultPage(params("hermit")));
    expect(trackKoWhenReady.mock.calls).toEqual([["free_result_view", { tool: "birth_card", entry: "landing" }]]);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    fireEvent.click(await screen.findByRole("link", { name: "2027 신년운세 무료 미리보기와 샘플 보기" }));
    fireEvent.click(screen.getByRole("link", { name: /세트, 무료 미리보기부터 보기$/ }));
    fireEvent.click(screen.getByRole("link", { name: "가족·친구 것도 보기" }));
    expect(trackKo.mock.calls).toEqual([
      ["paid_cta_click", { tool: "birth_card", item_id: "newyear-2027" }],
      ["paid_cta_click", { tool: "birth_card", item_id: "set-2027" }],
      ["family_cta_click", { tool: "birth_card" }],
    ]);
    // The free next steps stay: the reading, 지금의 한 장.
    expect(screen.getByRole("link", { name: /내 고민도 타로로 보기/ }).getAttribute("href")).toBe("/tarot/start");
    expect(screen.getByRole("link", { name: /지금의 한 장/ }).getAttribute("href")).toBe("/now");
  });
});
