// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OwnerOpinions } from "@/lib/opinions/shared";
import { OpinionDesk } from "./OpinionDesk";

const { account } = vi.hoisted(() => ({ account: { current: null as null | { owner: boolean } } }));
vi.mock("@/lib/account/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/account/client")>()), useAccount: () => account.current }));

const DATA: OwnerOpinions = {
  counts: [{ place: "tarot", reason: "price", n: 3 }, { place: "tarot", reason: "trust", n: 1 }],
  notes: [{ id: "n1", place: "tarot", reason: "price", note: "조금 비싸요", day: "2027-01-03" }],
  moreNotes: false,
  seen: { "opinion:tarot": 120, "deck-form": 512 },
  deckNews: 41,
};
const calls: Array<{ url: string; body: unknown }> = [];
const serve = (json: unknown, status = 200) =>
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
    return Response.json(init.method === "POST" ? { ok: true } : json, { status });
  });

afterEach(() => {
  cleanup();
  calls.length = 0;
  vi.unstubAllGlobals();
});

describe("OpinionDesk", () => {
  it("shows nothing to anyone but the owner, and asks the server for nothing", () => {
    account.current = { owner: false };
    serve(DATA);
    expect(render(<OpinionDesk />).container.innerHTML).toBe("");
    expect(calls).toEqual([]);
  });

  it("shows sign-ups beside how many saw the form, the answers of each preview, and the lines; a line is deleted after a second tap", async () => {
    account.current = { owner: true };
    serve(DATA);
    const { container } = render(<OpinionDesk />);
    expect((await screen.findByText("41명")).parentElement!.textContent).toBe("덱 소식 신청 41명 · 신청 칸을 본 기기 512대");
    expect(screen.getByText(/질문이 보인 횟수/).textContent).toBe("전체 풀이를 열지 않는 이유 4개 · 질문이 보인 횟수 120번");
    expect(screen.getByText("답 4개")).toBeTruthy();
    expect(screen.getAllByText("답 0개")).toHaveLength(4);
    expect([...container.querySelectorAll("dl")].map((list) => list.textContent)).toEqual(["가격이 부담돼요3믿고 결제해도 될지 모르겠어요1"]);
    const line = screen.getByText("조금 비싸요").closest("li")!;
    fireEvent.click(within(line).getByRole("button", { name: "지우기" }));
    expect(calls).toHaveLength(1);
    await act(async () => void fireEvent.click(within(line).getByRole("button", { name: "정말 지우기" })));
    expect(calls[1]).toEqual({ url: "/api/owner/opinions", body: { id: "n1" } });
    expect(screen.queryByText("조금 비싸요")).toBeNull();
    expect(screen.getByText("답 3개")).toBeTruthy();
  });

  it("says so when it cannot be read", async () => {
    account.current = { owner: true };
    serve({ code: "UPSTREAM" }, 502);
    render(<OpinionDesk />);
    expect(await screen.findByText("의견을 불러오지 못했어요. 새로 고쳐 주세요.")).toBeTruthy();
  });
});
