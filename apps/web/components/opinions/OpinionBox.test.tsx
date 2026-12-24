// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PremiumUnlock } from "@/components/premium/PremiumUnlock";
import { UnlockSheet } from "@/components/tarot/UnlockSheet";
import { CareBanner } from "@/components/ui/CareBanner";
import { opinionDue, opinionSeen } from "@/lib/opinions/mark";
import { OPINION_REASONS, OPINION_REASON_LABEL } from "@/lib/opinions/shared";
import { signalCare } from "@/lib/reading/careSignal";
import { careStore } from "@/lib/reading/careStore";
import { voiceProblems } from "@/lib/voice/banned";
import { OpinionBox } from "./OpinionBox";

const OPENS = Date.parse("2027-01-02T00:00:00+09:00");
const DAY = 24 * 60 * 60 * 1000;
const QUESTION = "전체 풀이를 열지 않는다면, 가장 큰 이유는 뭐예요?";

type Answer = { status?: number; json: unknown };
let answer: (url: string, body: Record<string, unknown>) => Answer;
const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
/** Runs the box's IntersectionObserver as if it came into view. */
let look: () => void;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OPENS);
  localStorage.clear();
  careStore.clear();
  calls.length = 0;
  answer = (url) => ({ json: url === "/api/opinions" ? { ok: true, id: "a".repeat(22) } : { ok: true } });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ url, body });
    const { status = 200, json } = answer(url, body);
    return Response.json(json, { status });
  });
  look = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(seen: (entries: unknown[]) => void) {
        look = () => act(() => seen([{ isIntersecting: true, intersectionRatio: 1, intersectionRect: { height: 300 } }]));
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const box = () => screen.queryByRole("heading", { name: QUESTION });
const show = (owner = false) => render(<OpinionBox place="tarot" owner={owner} />);
const press = async (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

describe("OpinionBox: one question under the pay box, read by the operator only", () => {
  it("appears from 2027-01-02 00:00 KST in the browser only; the owner's device has it before, and says so", () => {
    expect(renderToString(<OpinionBox place="tarot" />)).toBe("");
    vi.setSystemTime(OPENS - 1);
    show();
    expect(box()).toBeNull();
    show(true);
    expect(box()).toBeTruthy();
    expect(screen.getByText("운영자 기기에만 보여요. 모두에게는 2027년 1월 2일부터 보여요.")).toBeTruthy();
    cleanup();
    vi.setSystemTime(OPENS);
    show();
    expect(box()).toBeTruthy();
  });

  it("offers the six reasons with none chosen, 다른 이유 last, and no gold button", () => {
    const { container } = show();
    const names = screen.getAllByRole("button").map((button) => button.textContent);
    expect([...names].sort()).toEqual(OPINION_REASONS.map((reason) => OPINION_REASON_LABEL[reason]).sort());
    expect(names.at(-1)).toBe("다른 이유가 있어요");
    expect(container.querySelector('[class*="primary"], input:checked, [aria-pressed="true"]')).toBeNull();
    expect(voiceProblems(container.textContent!)).toEqual([]);
    // It is no review, and hosting keeps its access log: neither word may promise otherwise.
    expect(container.textContent).not.toMatch(/후기|리뷰|별점|익명/);
  });

  it("one tap sends the reason; the line follows it with the id it got; then the thanks, and 90 days of quiet", async () => {
    show();
    await press("가격이 부담돼요");
    // tapped before half of it was on screen: counted as seen with the answer, once
    look();
    expect(calls.splice(1)).toEqual([{ url: "/api/seen", body: { name: "opinion:tarot" } }]);
    expect(calls).toEqual([{ url: "/api/opinions", body: { place: "tarot", reason: "price" } }]);
    expect(document.activeElement?.textContent).toBe("골라 줘서 고마워요.");
    expect(screen.getByText("이름, 연락처, 고민 내용은 적지 말아 주세요.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("한 줄 더 남겨 주세요 (선택)"), { target: { value: " 조금 비싸요 " } });
    await press("보내기");
    expect(calls[1]).toEqual({ url: "/api/opinions", body: { id: "a".repeat(22), note: "조금 비싸요" } });
    expect(screen.getByText(/잘 받았어요/).textContent).toContain("답장은 드리지 못해요");
    expect(screen.getByRole("link", { name: "문의" }).getAttribute("href")).toBe("/contact");
    cleanup();
    vi.setSystemTime(OPENS + 89 * DAY);
    show();
    expect(box()).toBeNull();
    cleanup();
    vi.setSystemTime(OPENS + 90 * DAY);
    show();
    expect(box()).toBeTruthy();
  });

  it("counts once a day when it is really seen, and stops asking after three days without an answer", () => {
    for (let day = 0; day < 3; day++) {
      vi.setSystemTime(OPENS + day * DAY);
      for (let visit = 0; visit < 2; visit++) {
        show();
        expect(box(), `day ${day}`).toBeTruthy();
        look();
        cleanup();
      }
    }
    expect(calls).toEqual(Array.from({ length: 3 }, () => ({ url: "/api/seen", body: { name: "opinion:tarot" } })));
    vi.setSystemTime(OPENS + 3 * DAY);
    show();
    expect(box()).toBeNull();
  });

  it("the third day's box stays on screen while it is being answered", async () => {
    localStorage.setItem("starlog.opinion", JSON.stringify({ days: 2, last: "2027-01-01" }));
    show();
    look();
    expect(box()).toBeTruthy();
    await press("다른 이유가 있어요");
    expect(screen.getByText("골라 줘서 고마워요.")).toBeTruthy();
  });

  it("the owner's device is never counted or kept quiet", async () => {
    show(true);
    look();
    expect(calls).toEqual([]);
    await press("가격이 부담돼요");
    expect(calls.map((call) => call.url)).toEqual(["/api/opinions"]);
    cleanup();
    show(true);
    expect(box()).toBeTruthy();
  });

  it("says it was not sent and keeps the choices; a contact in the line gets its own words", async () => {
    answer = () => ({ status: 502, json: { code: "UPSTREAM" } });
    show();
    await press("가격이 부담돼요");
    expect(screen.getByRole("alert").textContent).toBe("보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.");
    answer = (_url, body) => ("reason" in body ? { json: { ok: true, id: "a".repeat(22) } } : { status: 400, json: { code: "BAD_REQUEST", reason: "contact", message: "전화번호는 쓸 수 없어요." } });
    await press("가격이 부담돼요");
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "010-1234-5678" } });
    await press("보내기");
    expect(screen.getByRole("alert").textContent).toBe("전화번호는 쓸 수 없어요.");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "비싸요" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("answers a line with crisis words with the helplines", async () => {
    for (const reply of [{ status: 422, json: { code: "REFUSED", care: true } }, { json: { ok: true, care: true } }]) {
      localStorage.clear();
      answer = (_url, body) => ("reason" in body ? { json: { ok: true, id: "a".repeat(22) } } : reply);
      show();
      await press("다른 이유가 있어요");
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "힘들어요" } });
      await press("보내기");
      expect(screen.getAllByText(/109/).length).toBeGreaterThan(0);
      expect(screen.queryByText(/잘 받았어요/)).toBeNull();
      expect(box()).toBeNull();
      cleanup();
    }
  });

  it("asks nothing in a tab where 돌봄 모드 came up: the signal comes before the preview and its box, and the preview is there after a reload", () => {
    render(<CareBanner />); // in the root layout, so it is there before any preview
    act(() => signalCare());
    show();
    expect(box()).toBeNull();
    cleanup();
    show();
    expect(box()).toBeNull();
    cleanup();
    careStore.clear();
    render(<CareBanner />);
    show();
    expect(box()).toBeTruthy();
    act(() => signalCare());
    expect(box()).toBeNull();
  });
});

describe("the mark a device keeps", () => {
  it("adds a day at most once, starts over after the quiet, and reads as due by the same rule", () => {
    const first = opinionSeen(null, "2027-01-02");
    expect(first).toEqual({ days: 1, last: "2027-01-02" });
    expect(opinionSeen(first, "2027-01-02")).toBe(first);
    const third = opinionSeen(opinionSeen(first, "2027-01-05"), "2027-02-01");
    expect(third).toEqual({ days: 3, last: "2027-02-01" });
    expect(opinionDue(third, "2027-02-01")).toBe(true);
    expect(opinionDue(third, "2027-02-02")).toBe(false);
    expect(opinionSeen({ ...third, answered: true }, "2027-05-02")).toEqual({ days: 1, last: "2027-05-02" });
  });
});

describe("where it shows", () => {
  const sheet = { kind: "tarot" as const, onUnlock: () => {}, loginHref: "/login", payHref: "/pay/checkout" };
  const pay = { mode: "pay" as const, priceKrw: 2900 };

  it("under the free preview's pay box while there is something to pay for, and not once it is opened, being checked or in error", () => {
    render(<UnlockSheet {...sheet} offer={pay} />);
    expect(box()).toBeTruthy();
    cleanup();
    render(<UnlockSheet {...sheet} offer={{ mode: "login", priceKrw: 2900 }} />);
    expect(box()).toBeTruthy();
    for (const props of [
      { offer: pay, openedHref: "/chapter/x" },
      { offer: pay, checking: true },
      { offer: pay, error: { title: "문제가 생겼어요", body: "다시 시도해 주세요." } as never },
      { offer: { mode: "closed" as const } as never },
      { offer: { mode: "gift" as const } as never },
    ]) {
      cleanup();
      render(<UnlockSheet {...sheet} {...props} />);
      expect(box(), JSON.stringify(props)).toBeNull();
    }
  });

  it("under a premium preview's too, for a visitor who has to log in to pay", () => {
    const premium = { id: "match" as const, status: { open: true, opensAt: null }, returnTo: "/premium/match/preview", onOpen: () => {} };
    render(<PremiumUnlock {...premium} account={null} />);
    expect(box()).toBeTruthy();
    for (const props of [{ openedHref: "/chapter/x" }, { checking: true }, { error: { title: "실패", action: "retry" as const } }, { status: { open: false, opensAt: null } }]) {
      cleanup();
      render(<PremiumUnlock {...premium} account={null} {...props} />);
      expect(box(), JSON.stringify(props)).toBeNull();
    }
  });
});
