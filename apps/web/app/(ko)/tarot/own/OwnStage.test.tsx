// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TEMPLATES } from "@starlog/core";
import { FLOW_KEY } from "@/lib/flowState";
import type { CardNotes } from "@/lib/ownCards/types";
import { CARD_NOTES } from "@/lib/ownCards/notes";
import { OwnStage } from "./OwnStage";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

// jsdom has no <dialog> methods. Like a browser's, close() says so only after the current work is done.
beforeAll(() => {
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    if (!this.open) return;
    this.open = false;
    setTimeout(() => this.dispatchEvent(new Event("close")));
  };
});

const FLOW = { who: "me", topicId: "money", when: "week", conditions: {}, note: "", own: "rws1909" };
const stored = () => JSON.parse(sessionStorage.getItem(FLOW_KEY) ?? "{}");
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 5))));
const click = async (name: string | RegExp, scope: { getByRole: typeof screen.getByRole } = screen) => {
  fireEvent.click(scope.getByRole("button", { name }));
  await settle();
};
const start = (flow: object = {}) => {
  sessionStorage.setItem(FLOW_KEY, JSON.stringify({ savedAt: Date.now(), ...FLOW, ...flow }));
  return render(<OwnStage notes={CARD_NOTES as CardNotes} />);
};
/** Names a card in the open list. */
const name = async (typed: string, card: RegExp) => {
  const list = screen.getByRole("dialog");
  fireEvent.change(within(list).getByRole("searchbox"), { target: { value: typed } });
  await click(card, within(list));
};

let sent: Array<{ url: string; body: unknown }>;
beforeEach(() => {
  sent = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { templateId: keyof typeof TEMPLATES; own: Array<{ cardId: string; orientation: string }> };
    sent.push({ url, body });
    return Response.json({ drawToken: "own.draw.token", cards: body.own.map((card, i) => ({ ...card, position: TEMPLATES[body.templateId].positions[i] })) });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  router.push.mockReset();
  router.replace.mockReset();
  sessionStorage.clear();
});

describe("내 카드 놓기", () => {
  it("lays three cards named by hand, one after another, and reads those very cards", async () => {
    start();
    await click("이름으로 고르기");
    await name("마법사", /^마법사/);
    await click("역방향");
    await click("다음 카드");
    await name("컵3", /^컵 3/);
    await click("다음 카드");
    await name("star", /^별/);
    await click("확인");
    expect(screen.queryByRole("dialog")).toBeNull();
    await click("이 카드로 풀이 보기");
    const own = [
      { cardId: "major-01-magician", orientation: "reversed" },
      { cardId: "cups-03", orientation: "upright" },
      { cardId: "major-17-star", orientation: "upright" },
    ];
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ url: "/api/tarot/draw", body: { own } });
    expect(stored().draw).toMatchObject({ drawToken: "own.draw.token", cards: own });
    expect(router.push).toHaveBeenCalledWith("/tarot/result");
  });

  it("lays Starlog cards by hand: their own pictures, no camera and nothing about the 1909 picture", async () => {
    start({ own: "starlog" });
    expect(screen.queryByRole("button", { name: "카메라로 비추기" })).toBeNull();
    expect(document.body.textContent).not.toMatch(/1909|라이더|카메라|비춰/);
    fireEvent.click(screen.getAllByRole("button", { name: /비어 있음\. 카드 고르기/ })[0]!);
    await settle();
    const list = screen.getByRole("dialog");
    expect(list.querySelector('img[src^="/cards/starlog/major-17-star"]')).toBeTruthy();
    await name("17", /^별/);
    expect(screen.getByRole("dialog").textContent).toContain("조용한 희망");
    expect(screen.getByRole("dialog").textContent).not.toMatch(/1909|웨이트/);
    expect(stored().laid[0]).toEqual({ cardId: "major-17-star", orientation: "upright" });
    await click("다른 카드로 바꾸기");
    expect(screen.getByRole("searchbox")).toBeTruthy();
  });

  it("gives the keyboard its place back: the way on once all are laid, else the place just filled", async () => {
    start({ laid: [{ cardId: "cups-01", orientation: "upright" }, { cardId: "cups-02", orientation: "upright" }, null] });
    await click(/컵 2 정방향/);
    fireEvent(screen.getByRole("dialog"), new Event("close"));
    await settle();
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/컵 2 정방향/);
    await click("이름으로 고르기");
    await name("컵3", /^컵 3/);
    await click("확인");
    expect(document.activeElement?.textContent).toContain("이 카드로 풀이 보기");
  });

  it("clears the table in one tap", async () => {
    start({ laid: [{ cardId: "cups-03", orientation: "upright" }, null, null] });
    await click("모두 비우고 다시 놓기");
    expect(stored().laid).toBeUndefined();
    expect(screen.queryByRole("button", { name: "모두 비우고 다시 놓기" })).toBeNull();
  });

  it("does not offer a card that is on the table already", async () => {
    start({ laid: [{ cardId: "cups-03", orientation: "upright" }, null, null] });
    await click("이름으로 고르기");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "컵3" } });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /^컵 3/ }).disabled).toBe(true);
  });

  it("keeps the cards laid through a refresh, and drops the old draw when one is changed", async () => {
    const laid = [
      { cardId: "cups-03", orientation: "upright" },
      { cardId: "swords-01", orientation: "reversed" },
      { cardId: "major-19-sun", orientation: "upright" },
    ];
    start({ laid });
    expect(screen.getByRole("button", { name: /검 에이스 역방향/ })).toBeTruthy();
    await click(/태양 정방향/);
    await click("역방향");
    expect(stored().laid[2]).toEqual({ cardId: "major-19-sun", orientation: "reversed" });
    expect(stored().draw).toBeUndefined();
  });

  it("says what went wrong and keeps the cards when the server does not answer", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: { code: "UPSTREAM", message: "x" } }, { status: 502 }));
    start({ laid: ["cups-01", "cups-02", "cups-03"].map((cardId) => ({ cardId, orientation: "upright" })) });
    await click("이 카드로 풀이 보기");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    expect(stored().laid).toHaveLength(3);
  });

  it("sends a flow without own cards to the screen's draw, and one without a question to the builder", async () => {
    start({ own: undefined });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tarot/draw"));
    cleanup();
    start({ who: undefined, topicId: undefined });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tarot/new?own=1"));
  });

  describe("while the cards are on their way", () => {
    const laid = ["cups-01", "cups-02", "cups-03"].map((cardId) => ({ cardId, orientation: "upright" }));
    /** The server answers only when told to. */
    const held = () => {
      const fetched = globalThis.fetch;
      let answer!: () => void;
      const gate = new Promise<void>((done) => (answer = done));
      vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (await gate, fetched(url, init)));
      return answer;
    };

    it("lets none be changed or cleared, so what is read is what lies there", async () => {
      start({ laid });
      const answer = held();
      await click("이 카드로 풀이 보기");
      await click(/컵 2 정방향/);
      expect(screen.queryByRole("dialog")).toBeNull();
      await click("모두 비우고 다시 놓기");
      expect(stored().laid).toEqual(laid);
      answer();
      await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
      expect(stored().draw.cards.map(({ cardId }: { cardId: string }) => cardId)).toEqual(["cups-01", "cups-02", "cups-03"]);
    });

    it("does not pull a visitor who has left to the result", async () => {
      const { unmount } = start({ laid });
      const answer = held();
      await click("이 카드로 풀이 보기");
      unmount();
      answer();
      await settle();
      expect(router.push).not.toHaveBeenCalled();
      expect(stored().draw).toBeUndefined();
    });
  });

  it("starts empty when the cards were laid for a spread of another size", async () => {
    start({ laid: Array.from({ length: 10 }, (_, i) => ({ cardId: `cups-${String(i + 1).padStart(2, "0")}`, orientation: "upright" })) });
    expect(screen.getAllByRole("button", { name: /비어 있음/ })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "이 카드로 풀이 보기" })).toBeNull();
  });
});
