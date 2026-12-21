// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CARDS, TEMPLATES } from "@starlog/core";
import { refreshAccount, resetAccountForTests } from "@/lib/account/client";
import { FLOW_KEY } from "@/lib/flowState";
import { resetBotCheck } from "@/lib/reading/api";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { clearChapters, listChapters } from "@/lib/storage/chapters";
import { DeepResult } from "./DeepResult";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const bot = vi.hoisted(() => ({ token: vi.fn(async () => "turnstile-token") }));
vi.mock("@/lib/reading/turnstile", () => ({ turnstileToken: bot.token }));

const POSITIONS = TEMPLATES["deep-tarot"].positions;
const DRAWN = POSITIONS.map((position, i) => ({ position, cardId: CARDS[i * 3]!.id, orientation: i % 4 === 1 ? ("reversed" as const) : ("upright" as const) }));
const FLOW = { who: "me", topicId: "money", when: "week", conditions: {}, note: "카드값이 많이 나왔어요", spread: "deep", draw: { templateId: "deep-tarot", drawToken: "signed.deep.draw", cards: DRAWN } };
const ID = "abcdefghij0123456789";
const section = (heading: string) => ({ heading, body: `${heading} 본문이에요.` });
const PREVIEW = {
  cards: DRAWN.map((card) => ({ ...card, keyword: `${card.position} 열쇠` })),
  now: { heading: "지금의 나", body: "지금 당신은 지출을 다시 세는 자리에 서 있어요." },
  lockedToc: ["한 줄 결론", ...POSITIONS.map((p) => `${p} 카드`), "지금과 가로막는 것", "두 갈래", "기둥", "시기", "오늘 해 볼 일", "확인해 볼 신호"],
};
const READING = {
  verdict: "천천히 가도 괜찮아요",
  positions: DRAWN.map((c) => ({ position: c.position, cardId: c.cardId, heading: `${c.position} 카드`, body: "본문이에요." })),
  crossing: section("지금과 가로막는 것"), axes: { heading: "두 갈래", vertical: section("세로"), horizontal: section("가로") },
  staff: section("기둥"), timing: section("시기"), action: section("오늘 해 볼 일"), observation: section("확인해 볼 신호"), followUps: ["다음 달은요?"],
};
const me = (unused: Array<{ orderId: string; productId: string }>) =>
  Response.json({ payments: true, login: true, owner: false, user: { nickname: "별", gift: null, unused, opening: [] } });

type Routes = { teaser?: Array<() => Response>; reading?: Array<() => Response>; readings?: () => Response; unused?: Array<{ orderId: string; productId: string }> };
function stub(routes: Routes) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === "/api/premium/status") return Response.json({ products: [{ id: "tarot-deep", open: true, visible: true, opensAt: null }] });
    if (url === "/api/me") return me(routes.unused ?? [{ orderId: "o-deep", productId: "tarot-deep" }]);
    if (url === "/api/premium/tarot-deep/teaser") return routes.teaser!.shift()!();
    if (url === "/api/premium/tarot-deep/reading") return routes.reading!.shift()!();
    if (url.startsWith("/api/readings")) return routes.readings ? routes.readings() : Response.json({ readings: [], next: null });
    return Response.json({});
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const calls = (fetchMock: ReturnType<typeof stub>, url: string) => fetchMock.mock.calls.filter(([u]) => u === url);

beforeEach(() => {
  window.scrollTo = vi.fn() as never;
  Element.prototype.scrollIntoView = vi.fn();
  sessionStorage.setItem(FLOW_KEY, JSON.stringify({ ...FLOW, savedAt: Date.now() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAccountForTests();
  resetPremiumStatusForTests();
  resetBotCheck();
  bot.token.mockClear();
  sessionStorage.clear();
  clearChapters();
  router.push.mockReset();
  router.replace.mockReset();
});

describe("켈틱 크로스 10장's result screen (Task 19)", () => {
  it("shows the free preview: the ten cards laid out and listed with keywords, 지금의 나, the locked contents and the open panel", async () => {
    stub({ teaser: [() => Response.json({ preview: PREVIEW })] });
    render(<DeepResult instant />);
    expect(await screen.findByText(PREVIEW.now.body)).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "카드 10장 배치" })).getAllByRole("listitem")).toHaveLength(10);
    const list = screen.getByRole("list", { name: "카드 10장" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(10);
    expect(within(list).getByText("지금의 나 열쇠")).toBeTruthy();
    expect(screen.getByText(`소제목 ${PREVIEW.lockedToc.length}개 · 3,000자 이상`)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "켈틱 크로스 10장에 담긴 것" })).toBeTruthy();
    expect(screen.getByText("켈틱 크로스 10장")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/베타|Claude|Anthropic/);
    // 신고 on the AI-written preview, the Starlog app only (W2 follow-up 3)
    expect(screen.getByRole("button", { name: "신고" }).closest(".app-only")).toBeTruthy();
  });

  it("writes the reading in its two parts, keeps it on this device with the cards' keywords and design, and opens its chapter", async () => {
    const fetchMock = stub({
      teaser: [() => Response.json({ preview: PREVIEW })],
      reading: [
        () => Response.json({ status: "continue", resume: "r1", done: 1, of: 2 }),
        () => Response.json({ status: "done", reading: READING, chapterToken: "c1", readingId: ID }),
      ],
    });
    render(<DeepResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
    const sent = calls(fetchMock, "/api/premium/tarot-deep/reading").map(([, init]) => JSON.parse(String(init!.body)));
    expect(sent[0]).toMatchObject({ drawToken: "signed.deep.draw", unlock: { method: "paid" }, input: { topicId: "money", note: "카드값이 많이 나왔어요" } });
    expect(sent[1]).toMatchObject({ resume: "r1", unlock: { method: "paid" } });
    const [chapter] = listChapters();
    expect(chapter).toMatchObject({ kind: "tarot-deep", serverId: ID, followUpsLeft: 3, deck: sent[0].input.deck });
    expect(chapter && "cards" in chapter ? chapter.cards?.[0]?.keyword : null).toBe("지금의 나 열쇠");
    expect(JSON.parse(sessionStorage.getItem(FLOW_KEY)!).draw.chapterId).toBe(chapter!.id);
  });

  it("asks for the browser check like the free previews do: a 403 BOT_CHECK runs Turnstile and sends the preview again with its token", async () => {
    const fetchMock = stub({
      teaser: [() => Response.json({ code: "BOT_CHECK", siteKey: "site-key" }, { status: 403 }), () => Response.json({ preview: PREVIEW })],
    });
    render(<DeepResult instant />);
    expect(await screen.findByText(PREVIEW.now.body)).toBeTruthy();
    expect(bot.token).toHaveBeenCalledWith("site-key", expect.anything());
    const [, second] = calls(fetchMock, "/api/premium/tarot-deep/teaser");
    expect(new Headers(second![1]!.headers).get("x-turnstile-token")).toBe("turnstile-token");
  });

  it("opens the account's copy when the reading was already written and saved (409 opened), never writing it again", async () => {
    const saved = { id: ID, createdAt: Date.now(), chapter: { kind: "tarot-deep", question: "q", conditions: [], note: "", cards: DRAWN, reading: READING, chapterToken: "c", createdAt: 1, turns: [], followUpsLeft: 5 } };
    stub({
      teaser: [() => Response.json({ preview: PREVIEW })],
      reading: [() => Response.json({ code: "NOT_AVAILABLE", reason: "opened", readingId: ID, message: "이미 다 적어서 저장한 풀이예요." }, { status: 409 })],
      readings: () => Response.json({ readings: [saved], next: null }),
    });
    render(<DeepResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
    expect(listChapters().map((c) => c.serverId)).toEqual([ID]);
  });

  it("after a part is cut off, checks the account first; with the purchase kept it offers 이어서 받기 from the part written", async () => {
    stub({
      teaser: [() => Response.json({ preview: PREVIEW })],
      reading: [() => Response.json({ status: "continue", resume: "r1", done: 1, of: 2 }), () => Response.json({ code: "UPSTREAM" }, { status: 502 })],
    });
    render(<DeepResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    expect(await screen.findByText(/결제한 풀이는 그대로 남아 있어요/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "이어서 받기" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "환불받기" }).getAttribute("href")).toBe("/me#purchases");
  });

  it("lets a buyer open the purchase when the free preview cannot be written (day's previews used, browser check refused): kept without keywords", async () => {
    stub({
      teaser: [() => Response.json({ code: "BETA_LIMIT", resetsAt: Date.now() + 3_600_000 }, { status: 429 })],
      reading: [
        () => Response.json({ status: "continue", resume: "r1", done: 1, of: 2 }),
        () => Response.json({ status: "done", reading: READING, chapterToken: "c1", readingId: ID }),
      ],
    });
    render(<DeepResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
    const [chapter] = listChapters();
    expect(chapter && "cards" in chapter ? chapter.cards?.map((card) => "keyword" in card) : null).toEqual(Array(10).fill(false));
  });

  it("offers no open panel without a purchase when the preview fails: the preview's error and its retry", async () => {
    stub({ teaser: [() => Response.json({ code: "BETA_LIMIT", resetsAt: Date.now() + 3_600_000 }, { status: 429 })], unused: [] });
    render(<DeepResult instant />);
    await waitFor(() => expect(document.body.textContent).toMatch(/오늘|내일|다시/));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("heading", { name: "켈틱 크로스 10장에 담긴 것" })).toBeNull();
  });

  it("binds the draw to the reading on both recovery paths (cut off but delivered, 409 opened), so it is never offered for sale again", async () => {
    let question = "";
    const saved = () => ({ id: ID, createdAt: Date.now(), chapter: { kind: "tarot-deep", question, conditions: [], note: "", cards: DRAWN, reading: READING, chapterToken: "c", createdAt: 1, turns: [], followUpsLeft: 5 } });
    stub({
      teaser: [() => Response.json({ preview: PREVIEW })],
      reading: [() => Response.json({ code: "UPSTREAM" }, { status: 502 })],
      readings: () => Response.json({ readings: [saved()], next: null }),
    });
    render(<DeepResult instant />);
    const open = await screen.findByRole("button", { name: "결제한 풀이 열기" });
    question = screen.getByRole("heading", { level: 1 }).textContent ?? "";
    fireEvent.click(open);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
    expect(JSON.parse(sessionStorage.getItem(FLOW_KEY)!).draw.chapterId).toBe(ID);
    cleanup();
    resetAccountForTests();

    // Back on the preview: the reading it holds, not a second sale.
    stub({ teaser: [() => Response.json({ preview: PREVIEW })], unused: [] });
    render(<DeepResult instant />);
    expect((await screen.findByRole("link", { name: /열어 둔 풀이 보기/ })).getAttribute("href")).toBe(`/chapter/${ID}`);
    expect(screen.queryByRole("link", { name: /결제하고 보기/ })).toBeNull();
  });

  it("recognises its reading in the account by the ten cards and their directions, whatever question text the copy carries (review 2026-10-16 #8)", async () => {
    const copy = (cards: typeof DRAWN) => ({ id: ID, createdAt: Date.now(), chapter: { kind: "tarot-deep", question: "계정 쪽에서 다르게 적힌 질문", conditions: [], note: "", cards, reading: READING, chapterToken: "c", createdAt: 1, turns: [], followUpsLeft: 5 } });
    stub({
      teaser: [() => Response.json({ preview: PREVIEW })],
      reading: [() => Response.json({ code: "UPSTREAM" }, { status: 502 })],
      readings: () => Response.json({ readings: [copy(DRAWN)], next: null }),
    });
    render(<DeepResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
  });

  it("binds the draw on 409 opened too", async () => {
    const saved = { id: ID, createdAt: Date.now(), chapter: { kind: "tarot-deep", question: "q", conditions: [], note: "", cards: DRAWN, reading: READING, chapterToken: "c", createdAt: 1, turns: [], followUpsLeft: 5 } };
    stub({
      teaser: [() => Response.json({ preview: PREVIEW })],
      reading: [() => Response.json({ code: "NOT_AVAILABLE", reason: "opened", readingId: ID }, { status: 409 })],
      readings: () => Response.json({ readings: [saved], next: null }),
    });
    render(<DeepResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
    expect(JSON.parse(sessionStorage.getItem(FLOW_KEY)!).draw.chapterId).toBe(ID);
  });

  it("sends a flow without its ten cards to the draw, one without a question to the ten-card builder, and a standard flow to the standard screen", async () => {
    stub({});
    sessionStorage.setItem(FLOW_KEY, JSON.stringify({ ...FLOW, draw: undefined, savedAt: Date.now() }));
    const { unmount } = render(<DeepResult instant />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tarot/draw?instant=1"));
    unmount();
    sessionStorage.setItem(FLOW_KEY, JSON.stringify({ conditions: {}, note: "", spread: "deep", savedAt: Date.now() }));
    const second = render(<DeepResult instant />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tarot/new?spread=deep"));
    second.unmount();
    sessionStorage.setItem(FLOW_KEY, JSON.stringify({ ...FLOW, spread: undefined, savedAt: Date.now() }));
    render(<DeepResult instant />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tarot/result?instant=1"));
  });
});

describe("켈틱 크로스 10장's preview for a visitor (owner 2026-11-04: the previews need a login)", () => {
  it("says why when the login came back cancelled or failed, and nothing otherwise", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: null });
      if (url === "/api/premium/tarot-deep/teaser") return Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "x" }, { status: 401 });
      if (url === "/api/premium/status") return Response.json({ products: [{ id: "tarot-deep", open: true, visible: true, opensAt: null }] });
      return Response.json({ readings: [], next: null });
    }));
    const panel = async (loginFlag?: string) => {
      render(<DeepResult instant loginFlag={loginFlag} />);
      const text = (await screen.findByRole("region", { name: "미리보기는 로그인하고 볼 수 있어요" })).textContent;
      cleanup();
      return text;
    };
    expect(await panel("failed")).toContain("로그인하지 못했어요. 다시 시도해 주세요.");
    expect(await panel("cancel")).toContain("로그인을 취소했어요");
    expect(await panel()).not.toMatch(/못했어요|취소/);
  });

  it("asks for the login in place of the preview, back to these very cards", async () => {
    stub({ unused: [], teaser: [() => Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "맛보기 풀이는 로그인하고 볼 수 있어요." }, { status: 401 })] });
    render(<DeepResult instant />);
    const panel = await screen.findByRole("region", { name: "미리보기는 로그인하고 볼 수 있어요" });
    expect(panel.textContent).toContain("고른 카드와 질문은 그대로 있어요");
    expect(within(panel).getByRole("link", { name: "로그인하고 미리보기 보기" }).getAttribute("href")).toBe("/login?next=%2Fpremium%2Fdeep-tarot%2Fresult%3Finstant%3D1");
  });
});

describe("DeepResult with a preview kept in this tab (owner 2026-11-05)", () => {
  it("without a session: hidden behind the login and kept; with a session it shows again", async () => {
    const preview = "지금 당신은 지출을 다시 세는 자리에 서 있어요.";
    stub({ unused: [], teaser: [() => Response.json({ preview: PREVIEW })] });
    render(<DeepResult instant />);
    await screen.findByText(preview);
    const kept = sessionStorage.getItem("starlog.teaser.premium");
    expect(kept).toContain(preview);
    cleanup();
    resetAccountForTests();
    resetPremiumStatusForTests();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: null });
      if (url === "/api/premium/tarot-deep/teaser") return Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "x" }, { status: 401 });
      if (url === "/api/premium/status") return Response.json({ products: [{ id: "tarot-deep", open: true, visible: true, opensAt: null }] });
      return Response.json({ readings: [], next: null });
    }));
    render(<DeepResult instant />);
    await screen.findByRole("region", { name: "미리보기는 로그인하고 볼 수 있어요" });
    expect(document.body.textContent).not.toContain(preview);
    expect(sessionStorage.getItem("starlog.teaser.premium")).toBe(kept);
    cleanup();
    resetAccountForTests();
    resetPremiumStatusForTests();
    stub({ unused: [] });
    render(<DeepResult instant />);
    await screen.findByText(preview);
  });
});

describe("DeepResult when the session could not be checked and a preview is kept (code review 2026-11-05)", () => {
  it("shows no preview, spends none, and 다시 시도 asks again", async () => {
    stub({ unused: [], teaser: [() => Response.json({ preview: PREVIEW })] });
    render(<DeepResult instant />);
    await screen.findByText("지금 당신은 지출을 다시 세는 자리에 서 있어요.");
    cleanup();
    resetAccountForTests();
    resetPremiumStatusForTests();
    let me: () => Response = () => new Response("", { status: 503 });
    const asked = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return me();
      if (url === "/api/premium/tarot-deep/teaser") asked();
      if (url === "/api/premium/status") return Response.json({ products: [{ id: "tarot-deep", open: true, visible: true, opensAt: null }] });
      return Response.json({ readings: [], next: null });
    }));
    render(<DeepResult instant />);
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    expect(document.body.textContent).not.toContain("지금 당신은 지출을 다시 세는 자리에 서 있어요.");
    expect(asked).not.toHaveBeenCalled();
    me = () => Response.json({ payments: true, login: true, owner: false, user: { nickname: "별", gift: null, unused: [], opening: [] } });
    fireEvent.click(retry);
    await screen.findByText("지금 당신은 지출을 다시 세는 자리에 서 있어요.");
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("DeepResult once the viewer is confirmed a visitor, after its preview was written here (code review 2026-11-06)", () => {
  const written = async () => {
    let me: () => Response = () => Response.json({ payments: true, login: true, owner: false, user: { nickname: "별", gift: null, unused: [], opening: [] } });
    const base = stub({ unused: [], teaser: [() => Response.json({ preview: PREVIEW })] });
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => (url === "/api/me" ? me() : base(url, init))));
    render(<DeepResult instant />);
    await screen.findByText("지금 당신은 지출을 다시 세는 자리에 서 있어요.");
    return { answer: (next: () => Response) => (me = next), asks: () => base.mock.calls.filter(([url]) => url === "/api/premium/tarot-deep/teaser").length };
  };

  it("hides it behind the login and asks nothing again; a login brings the same one back", async () => {
    const { answer, asks } = await written();
    answer(() => Response.json({ payments: true, login: true, owner: false, user: null }));
    await act(async () => {
      await refreshAccount();
    });
    await screen.findByRole("region", { name: "미리보기는 로그인하고 볼 수 있어요" });
    expect(document.body.textContent).not.toContain("지금 당신은 지출을 다시 세는 자리에 서 있어요.");
    answer(() => Response.json({ payments: true, login: true, owner: false, user: { nickname: "별", gift: null, unused: [], opening: [] } }));
    await act(async () => {
      await refreshAccount();
    });
    await screen.findByText("지금 당신은 지출을 다시 세는 자리에 서 있어요.");
    expect(asks()).toBe(1);
  });

  it("keeps what was just received when /api/me failed: only a real answer changes what shows", async () => {
    const { answer, asks } = await written();
    answer(() => new Response("", { status: 503 }));
    await act(async () => {
      await refreshAccount();
    });
    expect(document.body.textContent).toContain("지금 당신은 지출을 다시 세는 자리에 서 있어요.");
    expect(asks()).toBe(1);
  });
});
