// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { assertVoice } from "@/lib/voice/banned";
import { HomeSetLine, HomeYearBanner, OpeningNotice } from "./HomeYearBanner";

const NOV = Date.parse("2026-11-10T12:00:00+09:00");
const LAST = Date.parse("2026-11-30T23:59:59+09:00");
const DEC = Date.parse("2026-12-01T00:00:00+09:00");

function stub(visible: boolean, open: boolean = visible, setOpen = false) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ products: [
    { id: "tarot-deep", open, visible, opensAt: null },
    { id: "match", open, visible, opensAt: null },
    { id: "newyear-2027", open, visible, opensAt: null },
  ], set: { open: setOpen, opensAt: DEC } })));
}

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetPremiumStatusForTests();
});

describe("the home's 2027 banner (sales 2026-11-10 item 5)", () => {
  it("leads to the 2027 신년운세 product at its price where it is on sale", async () => {
    vi.setSystemTime(NOV);
    stub(true);
    render(<HomeYearBanner />);
    const link = await screen.findByRole("link", { name: /2027 신년운세/ });
    expect(link.getAttribute("href")).toBe("/premium/newyear-2027");
    expect(link.textContent).toContain("14,900원");
    expect(link.textContent).not.toMatch(/지금만|마감|할인|첫 풀이/);
    // One line under the hook (spec 2026-11-11 3.1, Q3 default): what a login shows for free, never as if it needed none.
    // and that the twelve months are paid: never both read as free (review 2026-12-22).
    expect(link.textContent).toContain("한 해 요약은 로그인하면 무료, 열두 달은 유료");
    expect(link.className).toMatch(/compact/);
    assertVoice(link.textContent ?? "");
  });

  it("keeps its room in the server's HTML, naming no product, and in the same box once the status answers with it on sale", async () => {
    const EMPTY = /^<div class="[^"]*room[^"]*"><\/div>$/;
    for (const Line of [HomeYearBanner, HomeSetLine]) expect(renderToStaticMarkup(<Line />)).toMatch(EMPTY);
    vi.setSystemTime(DEC);
    stub(true, true, true);
    const { container } = render(<HomeYearBanner />);
    const link = await screen.findByRole("link", { name: /2027 신년운세/ });
    expect(container.firstElementChild!.className).toMatch(/room/);
    expect(container.firstElementChild!.contains(link)).toBe(true);
  });

  // Review 2026-12-22 round 2 #1: the room is held only until the status answers; a closed sale or a failed status leaves no gap.
  it("folds its room away once the status says it is not on sale, or cannot be read", async () => {
    vi.setSystemTime(DEC);
    stub(true, false, false);
    const closed = render(<><HomeYearBanner /><HomeSetLine /></>);
    await act(async () => {});
    expect(closed.container.innerHTML).toBe("");
    cleanup();
    resetPremiumStatusForTests();
    stub(true, true, false);
    const noSet = render(<HomeSetLine />);
    await act(async () => {});
    expect(noSet.container.innerHTML).toBe("");
    cleanup();
    resetPremiumStatusForTests();
    const failing = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", failing);
    const failed = render(<><HomeYearBanner /><HomeSetLine /></>);
    await act(async () => {});
    expect(failing).toHaveBeenCalled();
    expect(failed.container.innerHTML).toBe("");
  });

  it("leaves the 2027 신년운세 + 프리미엄 궁합 set to its own line (from 12월 1일), to the free preview's form, with the real saving only", async () => {
    vi.setSystemTime(DEC);
    stub(true, true, true);
    render(<HomeYearBanner />);
    render(<HomeSetLine />);
    const set = await screen.findByRole("link", { name: /2027 신년운세 \+ 프리미엄 궁합/ });
    expect(set.getAttribute("href")).toBe("/premium/newyear-2027/new?set=1");
    expect(set.textContent).toContain("18,900원");
    expect(set.textContent).toContain("따로 사면 22,800원, 3,900원 아껴요 · 무료 미리보기부터");
    assertVoice(set.textContent ?? "");
    expect(set.textContent).not.toMatch(/지금만|마감|할인|첫 풀이|남은/);
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/premium/newyear-2027", "/premium/newyear-2027/new?set=1"]);
  });

  it("offers no set before the server sells it", async () => {
    vi.setSystemTime(NOV);
    stub(true, true, false);
    render(<HomeYearBanner />);
    const { container } = render(<HomeSetLine />);
    await screen.findByRole("link", { name: /2027 신년운세/ });
    expect(container.textContent).toBe("");
    expect(container.querySelector("a")).toBeNull();
  });

  it("shows nothing where premium is off", async () => {
    vi.setSystemTime(NOV);
    stub(false);
    const { container } = render(<HomeYearBanner />);
    await act(async () => {});
    expect(container.textContent).toBe("");
    expect(container.querySelector("a")).toBeNull();
  });

  // Review MED-3: visible but not on sale (sales mode off, or past closesAt 2027-12-01): the server's `open` is false.
  for (const [label, at] of [["sales mode off", NOV], ["after closesAt", Date.parse("2027-12-01T00:00:00+09:00")]] as const) {
    it(`shows nothing where the product is visible but not on sale (${label})`, async () => {
      vi.setSystemTime(at);
      stub(true, false);
      const { container } = render(<HomeYearBanner />);
      await act(async () => {});
      expect(container.textContent).toBe("");
      expect(container.querySelector("a")).toBeNull();
    });
  }
});

describe("the 오픈 기념 무료 notice, by the date", () => {
  for (const [label, at] of [["11월 10일", NOV], ["the last second, 11월 30일 23:59:59 KST", LAST]] as const) {
    it(`says it runs until 11월 30일 for a logged-in account on ${label}`, async () => {
      vi.setSystemTime(at);
      render(<OpeningNotice />);
      await act(async () => {});
      expect(screen.getByText("오픈 기념 타로 전체 풀이 무료는 11월 30일까지예요. 로그인하면 계정마다 한 번 받을 수 있어요.")).toBeTruthy();
    });
  }

  it("is gone from 12월 1일 00:00 KST, with no deploy", async () => {
    vi.setSystemTime(DEC);
    const { container } = render(<OpeningNotice />);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
  });
});
