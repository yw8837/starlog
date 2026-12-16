// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const trackKo = vi.hoisted(() => vi.fn(() => true));
const trackKoWhenReady = vi.hoisted(() => vi.fn(() => () => {}));
/** free_result_view's entry (lib/analytics.ko.ts resultEntry, its own test's): whatever it answers goes along. */
const resultEntry = vi.hoisted(() => vi.fn((_tool: string) => "landing"));
vi.mock("@/lib/analytics.ko", () => ({ trackKo, trackKoWhenReady, resultEntry }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { FamilyLink } = await import("./FamilyLink");
const { FreeResultView } = await import("./FreeResultView");

afterEach(() => {
  cleanup();
  trackKo.mockClear();
  trackKoWhenReady.mockClear();
});

describe("FamilyLink: 가족·친구 것도 보기", () => {
  it("opens the given start and sends family_cta_click with its tool (never paid_cta_click)", () => {
    render(<FamilyLink href="/saju/start?new=1" tool="saju" />);
    const link = screen.getByRole("link", { name: "가족·친구 것도 보기" });
    expect(link.getAttribute("href")).toBe("/saju/start?new=1");
    fireEvent.click(link);
    expect(trackKo.mock.calls).toEqual([["family_cta_click", { tool: "saju" }]]);
  });

  it("says the birth date is not saved only where the flow keeps none", () => {
    const { container, rerender } = render(<FamilyLink href="#find" tool="keyword_2027" keepsNoBirth />);
    expect(container.textContent).toContain("생년월일은 저장하지 않아요");
    rerender(<FamilyLink href="/premium/match/new" tool="match" />);
    expect(container.textContent).not.toContain("저장하지 않아요");
  });
});

describe("FreeResultView", () => {
  it("sends free_result_view for its tool as it mounts, once, with its entry, and renders nothing", () => {
    const { container, rerender } = render(<FreeResultView tool="birth_card" />);
    rerender(<FreeResultView tool="birth_card" />);
    expect(container.innerHTML).toBe("");
    expect(resultEntry).toHaveBeenCalledWith("birth_card");
    expect(trackKoWhenReady.mock.calls).toEqual([["free_result_view", { tool: "birth_card", entry: "landing" }]]);
    cleanup();
    trackKoWhenReady.mockClear();
    resultEntry.mockReturnValueOnce("form");
    render(<FreeResultView tool="keyword_2027" />);
    expect(trackKoWhenReady.mock.calls).toEqual([["free_result_view", { tool: "keyword_2027", entry: "form" }]]);
  });
});
