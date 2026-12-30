// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests } from "@/lib/account/client";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import HomePage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

const OCT = Date.parse("2026-10-20T12:00:00+09:00");
function stub(visible: boolean | "fail", setOpen = false) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url === "/api/premium/status") {
      if (visible === "fail") throw new TypeError("offline");
      return Response.json({
        products: [
          { id: "tarot-deep", open: visible, visible, opensAt: null },
          { id: "match", open: visible, visible, opensAt: null },
          // On sale with no opening date (owner 2026-10-20); the banner needs `open` (review MED-3).
          { id: "newyear-2027", open: visible, visible, opensAt: null },
        ],
        set: { open: setOpen },
      });
    }
    return Response.json({});
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OCT);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetPremiumStatusForTests();
  resetAccountForTests();
  localStorage.clear();
});

describe("the home's 더 깊게 보기 (plan-reconciled §4.1)", () => {
  for (const state of [false, "fail"] as const) {
    it(`shows nothing new while premium is ${state === false ? "off" : "unknown (status failed)"}: today's home`, async () => {
      const fetchMock = stub(state);
      const { container } = render(<HomePage />);
      await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === "/api/premium/status")).toBe(true));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(screen.queryByText("더 깊게 보기")).toBeNull();
      expect(container.querySelector('a[href^="/premium/"]')).toBeNull();
      expect(screen.getByRole("link", { name: /타로 3장 보기/ }).getAttribute("href")).toBe("/tarot/new");
    });
  }

  it("shows one premium row where premium is visible: the 2027 신년운세 banner (owner 2026-11-10; the rest is entered from the tarot bridge and the saju list)", async () => {
    const fetchMock = stub(true);
    const { container } = render(<HomePage />);
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === "/api/premium/status")).toBe(true));
    // The tarot entry goes on to the bridge once the status says premium is visible here.
    await waitFor(() => expect(screen.getByRole("link", { name: /타로 3장 보기/ }).getAttribute("href")).toBe("/tarot/start"));
    const main = screen.getByRole("main");
    expect(screen.queryByText("더 깊게 보기")).toBeNull();
    await waitFor(() => expect([...main.querySelectorAll('a[href^="/premium/"]')].map((a) => a.getAttribute("href"))).toEqual(["/premium/newyear-2027"]));
    expect(within(main).queryByText(/켈틱 크로스 10장|프리미엄 궁합/)).toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
  });

  it("puts the 2027 line above the 고민 판 and the set's line under it, the hook's button still the one gold one (2026-12-22)", async () => {
    stub(true, true);
    render(<HomePage />);
    const main = screen.getByRole("main");
    const set = await within(main).findByRole("link", { name: /2027 신년운세 \+ 프리미엄 궁합/ });
    const year = main.querySelector('a[href="/premium/newyear-2027"]')!;
    const hook = within(main).getByRole("link", { name: /한 장 뽑기/ });
    const board = within(main).getByRole("region", { name: "지금 무슨 고민이야?" });
    const grade = within(main).getByRole("link", { name: /올해 내 사주 등급은\?/ });
    const keyword = within(main).getByRole("link", { name: /2027년 내 키워드는\?/ });
    const order = [hook, year, board, set, grade, keyword];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(set.getAttribute("href")).toBe("/premium/newyear-2027/new?set=1");
    expect([...main.querySelectorAll("a, button")].filter((el) => /(^|_|\s)(primary|entryPrimary)(_|\s|$)/.test(el.className))).toEqual([hook]);
  });
});
