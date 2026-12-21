// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PREMIUM_IDS } from "@/lib/premium/products";
import { resetPremiumStatusForTests } from "@/lib/premium/status";

/** The funnel events of 2027 키워드 (lib/analytics.ko.ts, mocked: what is sent and when is its own test's). */
const trackKo = vi.hoisted(() => vi.fn(() => true));
const trackKoWhenReady = vi.hoisted(() => vi.fn(() => () => {}));
vi.mock("@/lib/analytics.ko", () => ({ trackKo, trackKoWhenReady, resultEntry: () => "landing" }));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/2027-keyword",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { default: KeywordResultPage } = await import("./[ilju]/page");
const { KeywordForm } = await import("./KeywordForm");

const params = (ilju: string) => ({ params: Promise.resolve({ ilju }) }) as never;

function premiumStatus(visible: boolean) {
  const fetchMock = vi.fn(async () => Response.json({ products: PREMIUM_IDS.map((id) => ({ id, open: visible, visible, opensAt: null })), set: { open: visible } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  trackKo.mockClear();
  trackKoWhenReady.mockClear();
  push.mockClear();
  resetPremiumStatusForTests();
});

describe("2027 키워드: the funnel events", () => {
  it("tool_start on a complete date's submit, with the tool only (never the date); nothing for an incomplete one", () => {
    render(<KeywordForm />);
    fireEvent.click(screen.getByRole("button", { name: "내 키워드 보기" }));
    expect(trackKo).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("태어난 연도"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("태어난 월"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("태어난 일"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "내 키워드 보기" }));
    expect(trackKo.mock.calls).toEqual([["tool_start", { tool: "keyword_2027" }]]);
    expect(push).toHaveBeenCalledWith("/2027-keyword/mu-o");
  });

  it("free_result_view as a result page mounts; paid_cta_click on the offer cards; family_cta_click on 가족·친구 것도 보기", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T12:00:00+09:00"));
    const fetchMock = premiumStatus(true);
    render(await KeywordResultPage(params("gap-ja")));
    expect(trackKoWhenReady.mock.calls).toEqual([["free_result_view", { tool: "keyword_2027", entry: "landing" }]]);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {});
    fireEvent.click(await screen.findByRole("link", { name: "2027 신년운세 무료 미리보기와 샘플 보기" }));
    fireEvent.click(screen.getByRole("link", { name: /세트, 무료 미리보기부터 보기$/ }));
    const family = screen.getByRole("link", { name: "가족·친구 것도 보기" });
    expect(family.getAttribute("href")).toBe("#find");
    fireEvent.click(family);
    expect(trackKo.mock.calls).toEqual([
      ["paid_cta_click", { tool: "keyword_2027", item_id: "newyear-2027" }],
      ["paid_cta_click", { tool: "keyword_2027", item_id: "set-2027" }],
      ["family_cta_click", { tool: "keyword_2027" }],
    ]);
    // The form below keeps no birth date: the line under the link says so.
    expect(document.body.textContent).toContain("생년월일은 저장하지 않아요");
  });
});
