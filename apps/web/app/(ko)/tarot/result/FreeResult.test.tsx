// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAccount, resetAccountForTests } from "@/lib/account/client";
import { FLOW_KEY, FLOW_LOGIN_BACKUP_KEY, saveFlow, summarizeFlow, tarotInput, type FlowState } from "@/lib/flowState";
import { saveTeaser } from "@/lib/reading/teaserCache";
import { TAROT_TIPS } from "@/lib/reading/waitingTips";
import { TAROT_SAMPLE } from "@/lib/fixtures";
import { CARE_BODY, CARE_TITLE } from "@/lib/crisis";
import { clearBetaUsage, markFreeUsedUp } from "@/lib/storage/betaUsage";
import { clearChapters, listChapters } from "@/lib/storage/chapters";
import { FreeResult } from "./FreeResult";
import { duringOpening } from "@/lib/testing/clock";

// These tests open the free first tarot reading (오픈 기념 무료), which ends 2026-10-31: pin the clock inside it.
duringOpening();

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
/** 4 s, not the default 1 s: under the full gate run the 오픈 기념 무료 button took 1030 ms once (2026-12-16); under the 5 s test limit. */
const SLOW_RENDER = { timeout: 4000 };

const CARDS = [
  { position: "지금의 나", cardId: "major-09-hermit", orientation: "upright" as const },
  { position: "흐름", cardId: "major-00-fool", orientation: "reversed" as const },
  { position: "조언", cardId: "major-17-star", orientation: "upright" as const },
];
const ID = "abcdefghij0123456789";
const ORDER = "Ab3_dEf-Gh5iJk7Lm9No1Pq2";

/** A question with dealt cards and its teaser (with `extra` fields), as the draw left them; returns the question. */
let seededTeaser: Record<string, unknown> = {};
function seed(extra: Record<string, unknown> = {}): string {
  const base: FlowState = { who: "me", topicId: "money", when: "week", conditions: {}, note: "" };
  const summary = summarizeFlow(base)!;
  const flow = { ...base, draw: { templateId: summary.template, drawToken: "signed.draw.token", cards: CARDS } };
  saveFlow(flow);
  const input = tarotInput(flow, summary);
  seededTeaser = {
    firstCard: { heading: "첫 장", body: "첫 카드 풀이" },
    lockedToc: ["흐름", "조언"],
    cards: CARDS.map((card) => ({ position: card.position, cardId: card.cardId, keyword: "열쇠" })),
    ...extra,
  };
  saveTeaser("tarot", `${flow.draw.drawToken}|${JSON.stringify(input)}`, seededTeaser as never);
  return summary.question;
}

const user = (over: Record<string, unknown> = {}) => ({ nickname: "별", gift: null, unused: [], opening: [], ...over });
const meBody = (over: Record<string, unknown> = {}) => ({ payments: true, login: true, owner: false, user: user(over) });
const GIFT = { status: "unused", until: "2026-12-30T14:59:59.999Z" };

/** The account's copy of this flow's reading, as GET /api/readings lists it. */
const savedReading = (question: string) => ({
  id: ID,
  createdAt: Date.now(),
  chapter: {
    kind: "tarot", question, conditions: [], note: "", cards: CARDS, chapterToken: "t0", createdAt: 1, turns: [], followUpsLeft: 3,
    reading: { verdict: "결론", cards: [], action: { heading: "오늘", body: "해 볼 일" } },
  },
});

type Routes = { me: Array<() => Response>; reading?: () => Response | Promise<Response>; readings?: () => Response };

function stub(routes: Routes) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === "/api/me") return (routes.me.length > 1 ? routes.me.shift()! : routes.me[0]!)();
    if (url === "/api/tarot/reading") return routes.reading ? routes.reading() : Promise.reject(new TypeError("offline"));
    if (url.startsWith("/api/readings")) return routes.readings ? routes.readings() : Response.json({ readings: [], next: null });
    // Asked for when nothing is kept, or for a guest; a guest's is hidden behind the login whatever comes back (owner 2026-11-05).
    if (url === "/api/tarot/teaser") return Response.json(seededTeaser);
    return Response.json({});
  }));
}

beforeEach(() => {
  window.scrollTo = vi.fn() as never;
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAccountForTests();
  sessionStorage.clear();
  clearChapters();
  router.push.mockClear();
  router.replace.mockClear();
});

describe("FreeResult and sharing (owner 2026-10-23: \"무료풀이에서도 공유가 가능하게\")", () => {
  beforeEach(() => {
    const proto = (window.HTMLDialogElement ?? window.HTMLElement).prototype as HTMLElement & { showModal?: () => void; close?: () => void };
    proto.showModal ??= function (this: HTMLElement) {
      this.setAttribute("open", "");
    };
  });

  it("shares the free part only: 공유하기 sends the teaser's sealed share, never its text, and the link is the free reading's own page", async () => {
    seed({ share: "sealed.free.share" });
    const posted: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/me") return Response.json(meBody());
      if (url === "/api/share/free") {
        posted.push({ url, body: JSON.parse(String(init?.body)) });
        return Response.json({ id: "freeshare001", path: "/s/freeshare001" });
      }
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    await screen.findByRole("region", { name: "전체 풀이에 담긴 것" });
    fireEvent.click(screen.getByRole("button", { name: "공유하기" }));
    const sheet = screen.getByRole("dialog", { name: "결과 공유하기", hidden: true });
    expect(sheet.textContent).toContain("뽑은 카드와 무료로 본 맛보기가 보여요");
    expect(sheet.textContent).toContain("결제해야 보이는 뒷부분은 담지 않아요");
    await act(async () => {
      fireEvent.click(within(sheet).getByRole("button", { name: "공유 링크 만들기", hidden: true }));
    });
    expect(posted).toEqual([{ url: "/api/share/free", body: { share: "sealed.free.share" } }]);
    expect(sheet.textContent).toContain("/s/freeshare001");
    // Back later, the device remembers the link: 공유 그만하기 shows without making another (review 2026-10-23).
    cleanup();
    render(<FreeResult instant />);
    await screen.findByRole("region", { name: "전체 풀이에 담긴 것" });
    fireEvent.click(screen.getByRole("button", { name: "공유하기" }));
    const again = screen.getByRole("dialog", { name: "결과 공유하기", hidden: true });
    expect(again.textContent).toContain("/s/freeshare001");
    expect(within(again).getByRole("button", { name: "공유 그만하기", hidden: true })).toBeTruthy();
    expect(posted).toHaveLength(1);
  });

  it("still shows 공유하기 on a teaser kept from before shares were sealed, and says how to share", async () => {
    seed();
    stub({ me: [() => Response.json(meBody())] });
    render(<FreeResult instant />);
    await screen.findByRole("region", { name: "전체 풀이에 담긴 것" });
    fireEvent.click(screen.getByRole("button", { name: "공유하기" }));
    expect(screen.getByRole("dialog", { name: "결과 공유하기", hidden: true }).textContent).toContain("카드를 다시 뽑으면 공유할 수 있어요");
  });

  it("on a question answered with the helplines, keeps 공유하기 and says there is no reading to send, not that one is coming", async () => {
    const base: FlowState = { who: "me", topicId: "money", when: "week", conditions: {}, note: "요즘 죽고 싶다는 생각이 들어요" };
    const summary = summarizeFlow(base)!;
    saveFlow({ ...base, draw: { templateId: summary.template, drawToken: "signed.draw.token", cards: CARDS } });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json(meBody());
      if (url === "/api/tarot/teaser") return Response.json({ code: "REFUSED", care: true, message: CARE_BODY }, { status: 422 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    await screen.findByRole("heading", { name: CARE_TITLE });
    fireEvent.click(screen.getByRole("button", { name: "공유하기" }));
    const sheet = screen.getByRole("dialog", { name: "결과 공유하기", hidden: true });
    expect(sheet.textContent).toContain("이 질문에는 풀이를 적지 않아서 함께 보낼 내용이 없어요");
    expect(sheet.textContent).not.toContain("다 적으면");
  });
});

describe("FreeResult after a paid opening was cut off", () => {
  it("offers nothing to press while it checks whether the reading opened", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }] })), () => Response.json(meBody({ opening: [{ productId: "tarot", currency: "paid", orderId: ORDER }] }))] });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    expect(await screen.findByText("풀이가 열렸는지 확인하고 있어요", { selector: "#unlock-error" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "결제한 풀이 열기" })).toBeNull();
    expect(screen.queryByRole("link", { name: /결제하고 보기/ })).toBeNull();
  });

  it("once the check finds the purchase kept, 환불받기 goes to 결제한 풀이 in 내 정보, where its button is", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }] }))] });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    expect(await screen.findByText(/결제한 풀이는 그대로 남아 있어요/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "환불받기" }).getAttribute("href")).toBe("/me#purchases");
  });

  it("checking again on a reading being opened that turns out kept offers it again with the refund link", async () => {
    seed();
    stub({
      me: [
        () => Response.json(meBody({ opening: [{ productId: "tarot", currency: "paid", orderId: ORDER }] })),
        () => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }] })),
      ],
    });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "다시 확인하기" }));
    expect(await screen.findByText(/결제한 풀이는 그대로 남아 있어요/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "환불받기" }).getAttribute("href")).toBe("/me#purchases");
    expect(await screen.findByRole("button", { name: "결제한 풀이 열기" })).toBeTruthy();
  });

  it("with two purchases of the same reading, the other one still unused does not count as the one used being kept", async () => {
    seed();
    const OTHER = "Zz9_yXw-Vu8tSr7Qp6On5Ml4";
    stub({
      me: [
        () => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }, { orderId: OTHER, productId: "tarot" }] })),
        () => Response.json(meBody({ unused: [{ orderId: OTHER, productId: "tarot" }] })),
      ],
    });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).startsWith("/api/readings"))).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText(/결제한 풀이는 그대로 남아 있어요/)).toBeNull();
    expect(screen.getByText("풀이가 열렸는지 확인하고 있어요", { selector: "#unlock-error" })).toBeTruthy();
  });

  it("when the server refuses because the purchase is still taken, checks and opens the delivered reading instead of offering to pay", async () => {
    const question = seed();
    stub({
      me: [() => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }] })), () => Response.json(meBody())],
      reading: () => Response.json({ code: "NO_CREDIT" }, { status: 402 }),
      readings: () => Response.json({ readings: [savedReading(question)], next: null }),
    });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
  });

  it("binds a reading the check found delivered to these cards, so coming back offers it instead of a payment", async () => {
    const question = seed();
    stub({
      me: [() => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }] })), () => Response.json(meBody())],
      readings: () => Response.json({ readings: [savedReading(question)], next: null }),
    });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
    expect(JSON.parse(sessionStorage.getItem(FLOW_KEY) ?? "{}").draw.chapterId).toBe(ID);
    expect((await screen.findByRole("link", { name: /열어 둔 풀이 보기/ })).getAttribute("href")).toBe(`/chapter/${ID}`);
    expect(screen.queryByRole("link", { name: /결제하고 보기/ })).toBeNull();
  });

  it("when the check finds nothing held, opened or saved, says there is nothing to use and offers to pay", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }] })), () => Response.json(meBody())], reading: () => Response.json({ code: "NO_CREDIT" }, { status: 402 }) });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    expect(await screen.findByText("열 수 있는 결제한 풀이가 없어요", { selector: "#unlock-error" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: "2,900원 결제하고 보기" })).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("while the account is opening a tarot reading, says so, and checking again opens it once saved", async () => {
    const question = seed();
    stub({
      me: [() => Response.json(meBody({ gift: GIFT, opening: [{ productId: "tarot", currency: "paid", orderId: ORDER }] })), () => Response.json(meBody({ gift: GIFT }))],
      readings: () => Response.json({ readings: [savedReading(question)], next: null }),
    });
    render(<FreeResult instant />);
    expect(await screen.findByText("열고 있는 풀이가 있어요")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /가입 선물로 무료로 보기|결제한 풀이 열기/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /결제하고 보기/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "다시 확인하기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
  });
});

describe("FreeResult and a signup gift held from before its removal", () => {
  it("asks a guest to log in, promising no signup gift (removed, owner 2026-10-14 evening)", async () => {
    seed();
    stub({ me: [() => Response.json({ payments: true, login: true, owner: false, user: null })] });
    const { container } = render(<FreeResult instant />);
    expect(await screen.findByRole("link", { name: "로그인하고 맛보기 보기" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/가입 선물|무료로 드려요/);
  });

  it("offers the unused gift first and paying second; once used, only paying", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ gift: GIFT }))] });
    render(<FreeResult instant />);
    expect(await screen.findByRole("button", { name: "가입 선물로 무료로 보기" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "2,900원 결제하고 보기" })).toBeTruthy();
    expect(screen.getByText("가입 선물은 12월 30일까지 쓸 수 있어요")).toBeTruthy();
    cleanup();
    resetAccountForTests();
    stub({ me: [() => Response.json(meBody({ gift: { status: "used" } }))] });
    render(<FreeResult instant />);
    expect(await screen.findByRole("link", { name: "2,900원 결제하고 보기" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "가입 선물로 무료로 보기" })).toBeNull();
  });

  it("opens with the gift, and when the reading breaks off says the gift is still there once the account shows it", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ gift: GIFT }))] });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "가입 선물로 무료로 보기" }));
    expect(await screen.findByText("가입 선물은 그대로예요. 한 번 더 시도해 주세요.")).toBeTruthy();
    const sent = vi.mocked(fetch).mock.calls.find(([url]) => url === "/api/tarot/reading");
    expect(JSON.parse(String((sent?.[1] as RequestInit | undefined)?.body))).toMatchObject({ unlock: { method: "free" } });
    expect(screen.queryByRole("link", { name: "환불받기" })).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("FreeResult after a reading opens", () => {
  it("goes to a reading saved in the account by its account id, the address it has on every device (QA-02)", async () => {
    seed();
    stub({
      me: [() => Response.json(meBody({ unused: [{ orderId: ORDER, productId: "tarot" }] }))],
      reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1", readingId: ID }),
    });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: "결제한 풀이 열기" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/chapter/${ID}`));
    expect(listChapters()).toMatchObject([{ serverId: ID }]);
    expect(listChapters()[0]).not.toHaveProperty("opening");
  });
});

describe("FreeResult and 오픈 기념 무료 (the free first tarot reading)", () => {
  const GUEST = () => Response.json({ payments: false, login: false, owner: false, user: null });
  /** 오픈 기념 무료 opens for a logged-in account (owner 2026-10-27): logged in while sales are closed here. */
  const MEMBER = () => Response.json({ payments: false, login: true, owner: false, user: user() });
  afterEach(() => clearBetaUsage());

  it("opens it with the one button that names it, says first that it is read and keep only, keeps it marked so, and the device then knows it is used", async () => {
    seed();
    stub({ me: [MEMBER], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    render(<FreeResult instant />);
    expect(await screen.findByText("11월 30일까지 로그인한 계정마다 타로 전체 풀이 한 번을 무료로 열 수 있어요(오픈 기념 무료, 같은 기기에서는 한 번). 내 기록에 보관돼요(이어서 물어보기 제외).")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    // Read and kept on this device only: the record shows no follow-up box or share button.
    expect(listChapters()).toMatchObject([{ opening: true }]);
    cleanup();
    seed();
    render(<FreeResult instant />);
    expect(((await screen.findByRole("button", { name: "전체 풀이 보기" })) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("이 기기에서는 오픈 기념 무료 풀이를 이미 열었어요")).toBeTruthy();
  });

  it("offers nothing free from 12월 1일 0시 KST: with sales closed there is nothing to open, with sales open it is paying", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.parse("2026-11-30T15:00:00Z"));
    try {
      seed();
      stub({ me: [MEMBER] });
      let { container } = render(<FreeResult instant />);
      expect(((await screen.findByRole("button", { name: "전체 풀이 보기" })) as HTMLButtonElement).disabled).toBe(true);
      expect(screen.getByText("전체 풀이는 결제하고 열 수 있어요")).toBeTruthy();
      expect(container.textContent).not.toMatch(/오픈 기념|무료로 열 수 있어요/);
      cleanup();
      resetAccountForTests();
      stub({ me: [() => Response.json(meBody())] });
      ({ container } = render(<FreeResult instant />));
      expect((await screen.findByRole("link", { name: "2,900원 결제하고 보기" })).className).toMatch(/primary/);
      expect(container.textContent).not.toMatch(/오픈 기념|무료로 열 수 있어요/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("takes the server's word that it is used, but never a network's day limit for it", async () => {
    seed();
    let answer = Response.json({ code: "BETA_LIMIT", scope: "network", resetsAt: "2099-01-01T15:00:00.000Z", message: "x" }, { status: 429 });
    stub({ me: [MEMBER], reading: () => answer });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    expect(await screen.findAllByText("같은 네트워크(와이파이·회사·학교)에서 오늘 열 수 있는 횟수를 다 썼어요")).not.toHaveLength(0);
    answer = Response.json({ code: "BETA_LIMIT", scope: "first", message: "x" }, { status: 429 });
    fireEvent.click(screen.getByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }));
    expect(await screen.findAllByText("오픈 기념 무료 풀이를 이미 열었어요")).not.toHaveLength(0);
    expect(((await screen.findByRole("button", { name: "전체 풀이 보기" })) as HTMLButtonElement).disabled).toBe(true);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("says when the account took it already (on another device), then offers it no more, and leaves this device's free reading as it is", async () => {
    seed();
    const USED = () => Response.json({ payments: true, login: true, owner: false, user: user({ openingUsed: true }) });
    stub({ me: [() => Response.json(meBody()), USED], reading: () => Response.json({ code: "BETA_LIMIT", scope: "account", message: "x" }, { status: 429 }) });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    expect(await screen.findAllByText("이 계정으로는 오픈 기념 무료 풀이를 이미 받았어요")).not.toHaveLength(0);
    // The account is asked again and now says it took it: the free button goes, paying is the gold choice.
    await waitFor(() => expect(screen.queryByRole("button", { name: /오픈 기념 무료/ })).toBeNull());
    expect(screen.getByRole("link", { name: "2,900원 결제하고 보기" }).className).toMatch(/primary/);
    expect(screen.queryByText("이 기기에서는 오픈 기념 무료 풀이를 이미 열었어요")).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows no free button to an account that took it on another device (/api/me openingUsed)", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ openingUsed: true }))] });
    render(<FreeResult instant />);
    expect((await screen.findByRole("link", { name: "2,900원 결제하고 보기" })).className).toMatch(/primary/);
    expect(screen.queryByRole("button", { name: /오픈 기념 무료/ })).toBeNull();
    // and says why (walkthrough 2026-10-28: the free choice was simply gone)
    expect(screen.getByText("이 계정으로는 오픈 기념 무료 풀이를 이미 받았어요. 결제하면 바로 열려요")).toBeTruthy();
  });

  it("says plainly when it cannot be checked now (fails closed), with a way to try again", async () => {
    seed();
    stub({ me: [MEMBER], reading: () => Response.json({ code: "NOT_AVAILABLE", reason: "opening", message: "x" }, { status: 409 }) });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    expect(await screen.findAllByText("지금은 오픈 기념 무료를 열 수 없어요")).not.toHaveLength(0);
    expect(screen.getByText("잠시 뒤에 다시 시도해 주세요.")).toBeTruthy();
  });

  it("says another screen is opening it when the account's claim is held right now (review 2026-10-28), not that it was taken", async () => {
    seed();
    stub({ me: [MEMBER], reading: () => Response.json({ code: "NOT_AVAILABLE", reason: "opening-busy", message: "x" }, { status: 409 }) });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    expect(await screen.findAllByText("다른 화면에서 오픈 기념 무료 풀이를 열고 있어요")).not.toHaveLength(0);
    expect(screen.queryByText("이 계정으로는 오픈 기념 무료 풀이를 이미 받았어요")).toBeNull();
  });

  it("gives a visitor the login in place of the offer (owner 2026-11-05); nothing is asked of the reading", async () => {
    seed();
    stub({ me: [GUEST], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    render(<FreeResult instant />);
    await screen.findByRole("link", { name: "로그인하고 맛보기 보기" });
    expect(screen.queryByRole("button", { name: /오픈 기념 무료/ })).toBeNull();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url === "/api/tarot/reading")).toBe(false);
  });

  it("follows the server to the login when it answers LOGIN_REQUIRED (the account could not be read here)", async () => {
    seed();
    sessionStorage.removeItem("starlog.teaser.tarot"); // nothing kept: with /api/me failing, the server is asked
    stub({ me: [() => new Response("", { status: 503 })], reading: () => Response.json({ code: "LOGIN_REQUIRED", reason: "opening", message: "x" }, { status: 401 }) });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/login?next=%2Ftarot%2Fresult%3Funlock%3Dopening%26instant%3D1"));
  });

  it("back from the login (?unlock=opening), opens it once by itself as 오픈 기념 무료, on a clean address", async () => {
    seed();
    stub({ me: [MEMBER], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    render(<FreeResult instant autoUnlock="opening" loginFlag="ok" />);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/chapter\//)));
    expect(router.replace).toHaveBeenCalledWith("/tarot/result?instant=1");
    const sent = vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/tarot/reading");
    expect(sent).toHaveLength(1);
    expect(JSON.parse(String((sent[0]?.[1] as RequestInit | undefined)?.body))).not.toHaveProperty("unlock");
    expect(listChapters()).toMatchObject([{ opening: true }]);
  });

  it("back from the login on an account that took it already (another device): says why nothing opened, and paying is the choice", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ openingUsed: true }))], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    render(<FreeResult instant autoUnlock="opening" loginFlag="ok" />);
    expect(await screen.findByText("이 계정으로는 오픈 기념 무료 풀이를 이미 받았어요. 결제하면 바로 열려요")).toBeTruthy();
    expect(screen.getByRole("link", { name: "2,900원 결제하고 보기" })).toBeTruthy();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url === "/api/tarot/reading")).toBe(false);
  });

  it("back from the login, opens nothing by itself when the login did not happen, or this device used it already", async () => {
    seed();
    stub({ me: [GUEST], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    render(<FreeResult instant autoUnlock="opening" loginFlag="cancel" />);
    await screen.findByRole("link", { name: "로그인하고 맛보기 보기" });
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url === "/api/tarot/reading")).toBe(false);
    cleanup();
    resetAccountForTests();
    stub({ me: [MEMBER], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    markFreeUsedUp();
    render(<FreeResult instant autoUnlock="opening" loginFlag="ok" />);
    expect(((await screen.findByRole("button", { name: "전체 풀이 보기" })) as HTMLButtonElement).disabled).toBe(true);
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url === "/api/tarot/reading")).toBe(false);
  });
});

describe("FreeResult and 오픈 기념 무료 once sales are open (owner 2026-10-14)", () => {
  afterEach(() => clearBetaUsage());

  it("asks a guest to log in first; logged in, it opens as 오픈 기념 무료 (no unlock sent)", async () => {
    seed();
    stub({ me: [() => Response.json({ payments: true, login: true, owner: false, user: null })] });
    render(<FreeResult instant />);
    await screen.findByRole("link", { name: "로그인하고 맛보기 보기" });
    cleanup();
    resetAccountForTests();
    stub({ me: [() => Response.json(meBody())], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    render(<FreeResult instant />);
    const first = await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER);
    expect(first.className).toMatch(/primary/);
    fireEvent.click(first);
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    const sent = vi.mocked(fetch).mock.calls.find(([url]) => url === "/api/tarot/reading");
    expect(JSON.parse(String((sent?.[1] as RequestInit | undefined)?.body))).not.toHaveProperty("unlock");
    // a teaser without a seal (kept before 감질맛) sends none
    expect(JSON.parse(String((sent?.[1] as RequestInit | undefined)?.body))).not.toHaveProperty("seal");
  });

  it("once the server says it is used, a gift held is the gold choice again and 오픈 기념 무료 is no longer offered", async () => {
    seed();
    stub({ me: [() => Response.json(meBody({ gift: GIFT }))], reading: () => Response.json({ code: "BETA_LIMIT", scope: "first", message: "x" }, { status: 429 }) });
    render(<FreeResult instant />);
    expect((await screen.findByRole("button", { name: "가입 선물로 무료로 보기" })).className).toMatch(/secondary/);
    expect(screen.getByRole("link", { name: "2,900원 결제하고 보기" }).className).toMatch(/secondary/);
    fireEvent.click(screen.getByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }));
    expect(await screen.findAllByText("오픈 기념 무료 풀이를 이미 열었어요")).not.toHaveLength(0);
    expect((await screen.findByRole("button", { name: "가입 선물로 무료로 보기" })).className).toMatch(/primary/);
    expect(screen.queryByRole("button", { name: /오픈 기념 무료/ })).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("FreeResult after the free teaser", () => {
  it("puts a small way to the unlock sheet right after the first card, before the locked contents (QA-05)", async () => {
    seed();
    stub({ me: [() => Response.json(meBody())] });
    render(<FreeResult instant />);
    const jump = await screen.findByRole("link", { name: "전체 풀이 보러 가기" });
    expect(jump.getAttribute("href")).toBe("#unlock-title");
    expect(document.getElementById("unlock-title")).toBeTruthy();
    const firstCard = screen.getByText("첫 카드 풀이");
    expect(firstCard.compareDocumentPosition(jump) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(jump.compareDocumentPosition(screen.getByText(/^소제목 2개/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("FreeResult and the 감질맛 teaser (owner 2026-10-14)", () => {
  afterEach(() => clearBetaUsage());
  const SECOND = { heading: "흐름 · 바보", body: "둘째 카드 앞부분이에요.", cut: true };

  it("shows the second card's first part as real text ending in a decorative …, the nudge, then the way down and the locked contents", async () => {
    seed({ secondCard: SECOND, seal: "SEALED_teaser-1" });
    stub({ me: [() => Response.json(meBody())] });
    render(<FreeResult instant />);
    const second = await screen.findByRole("article", { name: "흐름 · 바보" });
    expect(second.textContent).toContain("둘째 카드 앞부분이에요.");
    const dots = [...second.querySelectorAll('[aria-hidden="true"]')].map((el) => el.textContent?.trim());
    expect(dots).toContain("…");
    const nudge = screen.getByText("이어지는 이야기는 전체 풀이에서 열려요");
    expect(second.contains(nudge)).toBe(true);
    const first = screen.getByText("첫 카드 풀이");
    const jump = screen.getByRole("link", { name: "전체 풀이 보러 가기" });
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(second.compareDocumentPosition(jump) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(jump.compareDocumentPosition(screen.getByText(/^소제목 2개/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("says the lock's real counts from the server (spec 2026-11-11 3.6 T13), and a kept teaser without them as before", async () => {
    seed({ secondCard: SECOND, seal: "SEALED_teaser-1", lockedToc: ["흐름 · 바보", "조언"], tocTotal: 3, tocOpen: 1, tocPartial: 1 });
    stub({ me: [() => Response.json(meBody())] });
    render(<FreeResult instant />);
    expect(await screen.findByText("소제목 3개 중 1개 공개 · 1개는 앞부분만 · 전체 약 2,000자")).toBeTruthy();
    cleanup();
    seed({ secondCard: SECOND, seal: "SEALED_teaser-1" });
    stub({ me: [() => Response.json(meBody())] });
    render(<FreeResult instant />);
    expect(await screen.findByText("소제목 2개 · 약 2,000자")).toBeTruthy();
  });

  it("sends the teaser's seal with the unlock, so the reading reads on from the cut", async () => {
    seed({ secondCard: SECOND, seal: "SEALED_teaser-1" });
    stub({ me: [() => Response.json(meBody())], reading: () => Response.json({ reading: TAROT_SAMPLE.paid, chapterToken: "t1" }) });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    const sent = vi.mocked(fetch).mock.calls.find(([url]) => url === "/api/tarot/reading");
    expect(JSON.parse(String((sent?.[1] as RequestInit | undefined)?.body))).toMatchObject({ seal: "SEALED_teaser-1" });
  });

  it("while the full reading is written, deals its cards: the step being written (by card position), then 타로 상식", async () => {
    seed();
    stub({ me: [() => Response.json(meBody())], reading: () => new Promise<Response>(() => {}) });
    render(<FreeResult instant />);
    fireEvent.click(await screen.findByRole("button", { name: /^전체 풀이 보기\s*·\s*오픈 기념 무료$/ }, SLOW_RENDER));
    const cards = await screen.findByRole("region", { name: "기다리는 동안 읽을거리" });
    const shown = () => within(cards).getByRole("group");
    expect(within(shown()).getByText("지금 적는 중")).toBeTruthy();
    expect(within(shown()).getByText("지금의 나 카드")).toBeTruthy();
    expect(within(shown()).getByText("1 / 7")).toBeTruthy();
    const dots = within(cards).getAllByRole("button");
    expect(dots).toHaveLength(1 + TAROT_TIPS.length);
    fireEvent.click(dots[1]!);
    await waitFor(() => expect(within(shown()).getByText(TAROT_TIPS[0]!)).toBeTruthy());
    expect(within(shown()).getByText("타로 상식")).toBeTruthy();
    expect(screen.getByText("보통 1분 안팎")).toBeTruthy();
    expect(screen.getByText("이 화면을 열어 둔 채로 기다려 주세요.")).toBeTruthy();
    clearBetaUsage();
  });

  it("shows no second card for a teaser kept before it", async () => {
    seed();
    stub({ me: [() => Response.json(meBody())] });
    render(<FreeResult instant />);
    await screen.findByRole("link", { name: "전체 풀이 보러 가기" });
    expect(screen.queryByText("이어지는 이야기는 전체 풀이에서 열려요")).toBeNull();
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });
});

describe("FreeResult for a visitor (owner 2026-11-04: the 맛보기 needs a login)", () => {
  /** The question and the dealt cards as the draw left them, with no teaser kept: the reading step comes next. */
  function dealtOnly(): string {
    const base: FlowState = { who: "me", topicId: "money", when: "week", conditions: {}, note: "" };
    const summary = summarizeFlow(base)!;
    saveFlow({ ...base, draw: { templateId: summary.template, drawToken: "signed.draw.token", cards: CARDS } });
    return summary.question;
  }

  it("asks a visitor to log in where the reading would show, once the server says so: the question and the cards stay", async () => {
    const question = dealtOnly();
    const fetched: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      fetched.push(url);
      if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: null });
      // The server writes nothing for a visitor: it answers the login (lib/api/member.ts).
      if (url === "/api/tarot/teaser") return Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "맛보기 풀이는 로그인하고 볼 수 있어요." }, { status: 401 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    const panel = await screen.findByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" });
    expect(panel.textContent).toContain("고른 카드와 질문은 그대로 있어요");
    // The way back carries the login trip's one-time mark (code review 2026-11-05).
    expect(within(panel).getByRole("link", { name: "로그인하고 맛보기 보기" }).getAttribute("href")).toMatch(/^\/login\?next=%2Ftarot%2Fresult%3Finstant%3D1%26resume%3D[0-9a-f]{24}$/);
    expect(screen.getByRole("heading", { level: 1, name: question })).toBeTruthy();
    expect(screen.getByText("은둔자")).toBeTruthy();
    expect(fetched.filter((url) => url === "/api/tarot/teaser")).toHaveLength(1);
  });

  it("gives a visitor whose words state a thought of dying the care screen, not the login (owner 2026-10-31 comes first)", async () => {
    const base: FlowState = { who: "me", topicId: "money", when: "week", conditions: {}, note: "요즘 죽고 싶다는 생각이 들어요" };
    const summary = summarizeFlow(base)!;
    saveFlow({ ...base, draw: { templateId: summary.template, drawToken: "signed.draw.token", cards: CARDS } });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: null });
      if (url === "/api/tarot/teaser") return Response.json({ code: "REFUSED", care: true, message: CARE_BODY }, { status: 422 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    expect(await screen.findByRole("heading", { name: CARE_TITLE })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" })).toBeNull();
  });

  it("after the login, reads the very same cards: the teaser is asked for with the draw the visitor dealt", async () => {
    dealtOnly();
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/me") return Response.json(meBody());
      if (url === "/api/tarot/teaser") {
        sent.push(JSON.parse(String(init?.body)));
        return Response.json({ firstCard: { heading: "지금의 나 · 은둔자", body: "첫 카드 풀이" }, lockedToc: ["흐름", "조언"], cards: CARDS.map((card) => ({ position: card.position, cardId: card.cardId, keyword: "열쇠" })) });
      }
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant loginFlag="ok" />);
    await screen.findByText("첫 카드 풀이");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ drawToken: "signed.draw.token", input: { topicId: "money" } });
    expect(screen.queryByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" })).toBeNull();
  });

  it("shows the login panel when the server says LOGIN_REQUIRED (a session that ended), and the login's own note", async () => {
    dealtOnly();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json(meBody());
      if (url === "/api/tarot/teaser") return Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "맛보기 풀이는 로그인하고 볼 수 있어요." }, { status: 401 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant loginFlag="cancel" />);
    const panel = await screen.findByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" });
    expect(panel.textContent).toContain("로그인을 취소했어요");
  });

  it("says plainly when the cards outlived their token during the login, and keeps the question for a new draw", async () => {
    dealtOnly();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json(meBody());
      if (url === "/api/tarot/teaser") return Response.json({ code: "BAD_TOKEN", message: "카드 정보가 만료됐거나 맞지 않아요." }, { status: 400 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    const title = await screen.findByRole("heading", { name: "카드 정보가 오래됐어요" });
    expect(title.parentElement!.textContent).toContain("질문은 그대로 있어요. 카드를 다시 뽑아 주세요.");
    expect(screen.getByRole("link", { name: "카드 다시 뽑기" }).getAttribute("href")).toBe("/tarot/draw?instant=1");
    expect(sessionStorage.getItem(FLOW_KEY)).toContain("\"topicId\":\"money\"");
  });
});

describe("FreeResult when a login comes back in another tab (code review 2026-11-04 #9, 2026-11-05)", () => {
  const base: FlowState = { who: "me", topicId: "money", when: "week", conditions: {}, note: "" };
  const flow = () => ({ ...base, draw: { templateId: summarizeFlow(base)!.template, drawToken: "signed.draw.token", cards: CARDS } });
  const teaserBody = { firstCard: { heading: "지금의 나 · 은둔자", body: "첫 카드 풀이" }, lockedToc: ["흐름", "조언"], cards: CARDS.map((card) => ({ position: card.position, cardId: card.cardId, keyword: "열쇠" })) };
  const backup = (nonce: string, age = 0) => localStorage.setItem(FLOW_LOGIN_BACKUP_KEY, JSON.stringify({ flow: flow(), savedAt: Date.now() - age, nonce }));

  afterEach(() => {
    localStorage.removeItem(FLOW_LOGIN_BACKUP_KEY);
    window.history.replaceState(null, "", "/");
  });

  it("back in the tab that holds its draw, drops the copy kept for another tab at once, before the 맛보기 comes (code review 2026-11-05)", async () => {
    saveFlow(flow());
    backup("a1b2c3");
    window.history.replaceState(null, "", "/tarot/result?instant=1&resume=a1b2c3&login=ok");
    vi.stubGlobal("fetch", vi.fn((url: string) => (url === "/api/tarot/teaser" ? new Promise<Response>(() => {}) : Promise.resolve(url === "/api/me" ? Response.json(meBody()) : Response.json({ readings: [], next: null })))));
    render(<FreeResult instant loginFlag="ok" resume="a1b2c3" />);
    await waitFor(() => expect(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY)).toBeNull());
    expect(JSON.parse(sessionStorage.getItem(FLOW_KEY)!).draw.drawToken).toBe("signed.draw.token");
    // The way back's marks leave the address too: this history entry reads no login again (another person, a new tab).
    expect(`${window.location.pathname}${window.location.search}`).toBe("/tarot/result?instant=1");
  });

  it("takes ?resume= and ?login= off the address once the return is read, and keeps the login's note on screen", async () => {
    saveFlow(flow());
    window.history.replaceState(null, "", "/tarot/result?instant=1&resume=a1b2c3&login=cancel");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: null });
      if (url === "/api/tarot/teaser") return Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "x" }, { status: 401 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant loginFlag="cancel" resume="a1b2c3" />);
    const panel = await screen.findByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" });
    expect(panel.textContent).toContain("로그인을 취소했어요");
    await waitFor(() => expect(`${window.location.pathname}${window.location.search}`).toBe("/tarot/result?instant=1"));
  });

  it("keeps nothing while the login panel only shows; the login button backs the draw up with a one-time mark its way back carries", async () => {
    saveFlow(flow());
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: null });
      if (url === "/api/tarot/teaser") return Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "x" }, { status: 401 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    await screen.findByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" });
    expect(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY)).toBeNull();
    const go = screen.getByRole("link", { name: /로그인하고 맛보기 보기/ });
    const back = new URLSearchParams(new URL(go.getAttribute("href")!, "http://localhost").searchParams.get("next")!.split("?")[1]);
    expect(back.get("instant")).toBe("1");
    expect(back.get("resume")).toMatch(/^[0-9a-f]{24}$/);
    fireEvent.click(go);
    const kept = JSON.parse(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY)!);
    expect(kept.flow.draw.drawToken).toBe("signed.draw.token");
    expect(kept.nonce).toBe(back.get("resume"));
  });

  it("reads the same draw in a new tab of this browser only when its login came back (login=ok) with the same mark, then forgets it", async () => {
    backup("a1b2c3", 30 * 60_000);
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/me") return Response.json(meBody());
      if (url === "/api/tarot/teaser") {
        sent.push(JSON.parse(String(init?.body)));
        return Response.json(teaserBody);
      }
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant loginFlag="ok" resume="a1b2c3" />);
    await screen.findByText("첫 카드 풀이");
    expect(sent[0]).toMatchObject({ drawToken: "signed.draw.token" });
    expect(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY)).toBeNull();
  });

  it("never hands the draw to anyone else on this device: no login, a cancelled one, or another mark only forget it", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === "/api/me" ? Response.json(meBody()) : Response.json({ readings: [], next: null }))));
    for (const props of [{}, { loginFlag: "cancel", resume: "a1b2c3" }, { loginFlag: "ok", resume: "ffff00" }, { loginFlag: "ok" }]) {
      backup("a1b2c3");
      router.replace.mockClear();
      render(<FreeResult instant {...props} />);
      await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tarot/new"));
      expect(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY), JSON.stringify(props)).toBeNull();
      expect(sessionStorage.getItem(FLOW_KEY) ?? "", JSON.stringify(props)).not.toContain("signed.draw.token");
      cleanup();
    }
  });

  it("forgets a backup over an hour old, and never takes one over a draw this tab already holds", async () => {
    backup("a1b2c3", 61 * 60_000);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === "/api/me" ? Response.json(meBody()) : Response.json({ readings: [], next: null }))));
    render(<FreeResult instant loginFlag="ok" resume="a1b2c3" />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tarot/new"));
    expect(localStorage.getItem(FLOW_LOGIN_BACKUP_KEY)).toBeNull();
    cleanup();
    const own = { ...flow(), draw: { ...flow().draw, drawToken: "this.tab.token" } };
    saveFlow(own);
    backup("a1b2c3");
    render(<FreeResult instant loginFlag="ok" resume="a1b2c3" />);
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(FLOW_KEY)!).draw.drawToken).toBe("this.tab.token"));
  });
});

describe("FreeResult with a 맛보기 kept on this device (owner 2026-11-05)", () => {
  it("without a session: hidden, the server is asked and answers the login; kept, not deleted; with a session it shows, with no request", async () => {
    seed();
    const kept = sessionStorage.getItem("starlog.teaser.tarot");
    expect(kept).toContain("첫 카드 풀이");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: null });
      if (url === "/api/tarot/teaser") return Response.json({ code: "LOGIN_REQUIRED", reason: "teaser", message: "x" }, { status: 401 });
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    await screen.findByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" });
    expect(document.body.textContent).not.toContain("첫 카드 풀이");
    expect(screen.queryByRole("region", { name: "전체 풀이에 담긴 것" })).toBeNull();
    expect(sessionStorage.getItem("starlog.teaser.tarot")).toBe(kept);
    cleanup();
    resetAccountForTests();
    const asked = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return Response.json(meBody());
      if (url === "/api/tarot/teaser") asked();
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    await screen.findByText("첫 카드 풀이");
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("FreeResult when the session could not be checked and a 맛보기 is kept (code review 2026-11-05)", () => {
  it("shows no 맛보기, spends none, and 다시 시도 asks again", async () => {
    seed();
    let me: () => Response = () => new Response("", { status: 503 });
    const asked = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return me();
      if (url === "/api/tarot/teaser") asked();
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    expect(document.body.textContent).not.toContain("첫 카드 풀이");
    expect(asked).not.toHaveBeenCalled();
    me = () => Response.json(meBody());
    fireEvent.click(retry);
    await screen.findByText("첫 카드 풀이");
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("FreeResult once the viewer is confirmed a visitor, after a 맛보기 was written here (code review 2026-11-06)", () => {
  const written = async () => {
    seed();
    sessionStorage.removeItem("starlog.teaser.tarot");
    let me: () => Response = () => Response.json(meBody());
    const asked = vi.fn(() => Response.json(seededTeaser));
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/me") return me();
      if (url === "/api/tarot/teaser") return asked();
      return Response.json({ readings: [], next: null });
    }));
    render(<FreeResult instant />);
    await screen.findByText("첫 카드 풀이");
    return { asked, answer: (next: () => Response) => (me = next) };
  };

  it("a logout seen on return hides it behind the login and asks nothing again; a login brings the same one back", async () => {
    const { asked, answer } = await written();
    answer(() => Response.json({ ...meBody(), user: null }));
    await act(async () => {
      await refreshAccount();
    });
    await screen.findByRole("region", { name: "맛보기 풀이는 로그인하고 볼 수 있어요" });
    expect(document.body.textContent).not.toContain("첫 카드 풀이");
    answer(() => Response.json(meBody()));
    await act(async () => {
      await refreshAccount();
    });
    await screen.findByText("첫 카드 풀이");
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("keeps what was just received when /api/me failed: only a real answer changes what shows", async () => {
    const { asked, answer } = await written();
    answer(() => new Response("", { status: 503 }));
    await act(async () => {
      await refreshAccount();
    });
    expect(document.body.textContent).toContain("첫 카드 풀이");
    expect(asked).toHaveBeenCalledTimes(1);
  });
});
