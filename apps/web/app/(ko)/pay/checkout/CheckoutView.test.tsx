// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutView } from "./CheckoutView";

const ORDER = "Ab3_dEf-Gh5iJk7Lm9No1Pq2";
let calls: Array<{ url: string; init?: RequestInit }> = [];

function stubFetch(checkout: Response, order: Record<string, unknown> = {}) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.startsWith("/api/pay/checkout")) return checkout.clone();
    if (url === "/api/pay/orders") {
      return Response.json({ orderId: ORDER, orderName: "스타로그 타로 전체 풀이", amount: 2900, successUrl: "http://localhost/pay/success", failUrl: "http://localhost/pay/fail", ...order });
    }
    return new Response(null, { status: 404 });
  }));
}

// jsdom has no <dialog> methods; Modal calls showModal()/close().
beforeAll(() => {
  const proto = (window.HTMLDialogElement ?? window.HTMLElement).prototype as HTMLElement & { showModal?: () => void; close?: () => void };
  proto.showModal ??= function (this: HTMLElement) {
    this.setAttribute("open", "");
  };
  proto.close ??= function (this: HTMLElement) {
    this.removeAttribute("open");
  };
});

/** The hint by the pay button: [what the screen shows, what a screen reader hears]. */
const hintSaid = () => {
  const hint = screen.getByRole("status");
  return [hint.querySelector('[aria-hidden="true"]')?.textContent ?? hint.textContent, hint.querySelector(".sr-only")?.textContent ?? null];
};
const SHOWN = "결제하려면 위의 스타로그 동의 칸을 체크해 주세요";

beforeEach(() => stubFetch(Response.json({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "mock", clientKey: null })));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CheckoutView", () => {
  it("shows the product, the price and the 청약철회 notice, and pays only after the check", async () => {
    const navigate = vi.fn();
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={navigate} />);
    expect(await screen.findByText("2,900원")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "타로 전체 풀이" })).toBeTruthy();
    expect(screen.getByText(/청약철회가 제한돼요/)).toBeTruthy();
    expect(screen.getByText(/열기 전에는 결제일로부터 7일 안에 내 정보에서 전액 환불받을 수 있어요/)).toBeTruthy();
    expect(screen.getByText("만 19세 미만이 법정대리인의 동의 없이 결제하면 본인이나 법정대리인이 결제를 취소할 수 있어요.")).toBeTruthy();
    expect(screen.getByText("내 기록에 계속 보관")).toBeTruthy();
    const pay = screen.getByRole("button", { name: "2,900원 결제하기" }) as HTMLButtonElement;
    expect(pay.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "위 내용을 확인했어요" }));
    fireEvent.click(pay);
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(`http://localhost/pay/success?paymentType=NORMAL&orderId=${ORDER}&paymentKey=mock_${ORDER}&amount=2900`),
    );
    expect(JSON.parse(String(calls.find((c) => c.url === "/api/pay/orders")!.init!.body))).toEqual({ productId: "tarot", returnTo: "/tarot/result", ack: true });
  });

  it("says right by the pay button that the reading opens on payment, and how a refund works", async () => {
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
    const actions = (await screen.findByRole("button", { name: "2,900원 결제하기" })).closest("div")!;
    expect(actions.textContent).toContain("서비스 제공 기간: 결제 즉시 · 결제하면 바로 풀이가 열리는 디지털 콘텐츠예요.");
    expect(actions.textContent).toContain("열기 전에는 결제일로부터 7일 안에 전액 환불받을 수 있어요.");
    // F2-a: 제공 starts when the reading starts being written, which follows the payment by itself.
    expect(screen.getByText(/결제하면 바로 풀이를 적기 시작해요\. 풀이를 적기 시작하면 제공이 시작된 것이라 청약철회가 제한돼요/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("화면에 나오기");
    // F2-b: the "3번까지" promise says what happens after the third.
    expect(screen.getByText(/다 받기 전에 화면을 닫거나 연결이 끊겨도 3번까지 다시 열어 받을 수 있어요\. 네 번째로 끊기면 그 결제는 쓴 것으로 처리돼요\./)).toBeTruthy();
    expect(within(actions).getByRole("link", { name: "환불 정책" }).getAttribute("href")).toBe("/refund");
    // F3: some card companies may refuse for now; no list of them, only what to do.
    expect(actions.textContent).toContain("결제가 안 되면 다른 카드나 간편결제로 해 보세요.");
  });

  it("says above the pay button why it is off until the box is ticked, and to a screen reader from the box too", async () => {
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
    const pay = await screen.findByRole("button", { name: "2,900원 결제하기" });
    // short on screen; the box's own words only to a screen reader
    await waitFor(() => expect(hintSaid()).toEqual([SHOWN, "결제하려면 ‘위 내용을 확인했어요’ 칸을 체크해 주세요"]));
    const hint = screen.getByRole("status");
    expect(hint.querySelector(".sr-only")!.className).toBe("sr-only");
    expect(hint.compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const box = screen.getByRole("checkbox", { name: "위 내용을 확인했어요" });
    expect(box.getAttribute("aria-describedby")).toBe(hint.id);
    fireEvent.click(box);
    expect(hint.textContent).toBe("");
    expect(box.getAttribute("aria-describedby")).toBeNull();
    expect((pay as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("button", { name: "동의 칸으로 가기" })).toBeNull();
    fireEvent.click(box);
    expect(hintSaid()[0]).toBe(SHOWN);
  });

  it("says the payment methods are loading while Toss draws them, then asks for the tick; a failed load says only its error", async () => {
    const toss = () => Response.json({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "toss", clientKey: "test_gck_x" });
    let drawn = () => {};
    let failed = () => {};
    const widgets = {
      setAmount: async () => {},
      renderPaymentMethods: () => new Promise<void>((done, fail) => { drawn = done; failed = () => fail(new Error("blocked")); }),
      renderAgreement: async () => {},
    };
    vi.stubGlobal("TossPayments", () => ({ widgets: () => widgets }));
    for (const end of ["drawn", "failed"] as const) {
      stubFetch(toss());
      const drawing = vi.spyOn(widgets, "renderPaymentMethods");
      render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
      await screen.findByText("2,900원");
      await waitFor(() => expect(drawing).toHaveBeenCalled());
      expect(screen.getByRole("status").textContent).toBe("결제 수단을 불러오고 있어요");
      if (end === "drawn") {
        drawn();
        await waitFor(() => expect(hintSaid()[0]).toBe(SHOWN));
      } else {
        failed();
        const alert = await screen.findByRole("alert");
        expect(within(alert).getByText("결제창을 불러오지 못했어요")).toBeTruthy();
        expect(within(alert).getByText("잠시 뒤에 다시 시도해 주세요.")).toBeTruthy();
        expect(within(alert).getByRole("button", { name: "다시 시도" })).toBeTruthy();
        expect(alert.textContent).not.toContain("Safari");
        expect(screen.getByRole("status").textContent).toBe("");
        expect(screen.queryByRole("button", { name: "동의 칸으로 가기" })).toBeNull();
      }
      drawing.mockRestore();
      cleanup();
    }
  });

  it("names our own box in the hint (Toss draws a consent box of its own under it), and its button goes to that box", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    try {
      stubFetch(Response.json({ productId: "match", name: "프리미엄 궁합", amount: 7900, customerKey: "c_x", provider: "mock", clientKey: null }));
      render(<CheckoutView productId="match" returnTo="/premium/match/preview" navigate={vi.fn()} />);
      const box = await screen.findByRole("checkbox", { name: "위 내용과 이용약관 제7조의3, 환불 정책의 프리미엄 풀이 항목에 동의해요" });
      expect(hintSaid()).toEqual([SHOWN, "결제하려면 ‘위 내용과 이용약관 제7조의3, 환불 정책의 프리미엄 풀이 항목에 동의해요’ 칸을 체크해 주세요"]);
      const go = screen.getByRole("button", { name: "동의 칸으로 가기" });
      expect(go.textContent).toBe("칸으로 가기");
      fireEvent.click(go);
      expect(document.activeElement).toBe(box);
      expect(scrolled.mock.contexts).toEqual([box]);
      // going there ticks nothing by itself
      expect((box as HTMLInputElement).checked).toBe(false);
      fireEvent.click(box);
      expect(screen.queryByRole("button", { name: "동의 칸으로 가기" })).toBeNull();
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("다시 시도 after Toss's script failed to load asks for it again and pays with one order; an app's browser is sent to Safari or Chrome", async () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0" });
    stubFetch(Response.json({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "toss", clientKey: "test_gck_x" }));
    const scripts: HTMLScriptElement[] = [];
    const append = vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
      scripts.push(node as unknown as HTMLScriptElement);
      return node;
    });
    const widgets = {
      setAmount: vi.fn(async () => {}),
      renderPaymentMethods: vi.fn(async () => {}),
      renderAgreement: vi.fn(async () => {}),
      requestPayment: vi.fn(async () => {}),
    };
    try {
      render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
      await waitFor(() => expect(scripts).toHaveLength(1));
      const drawnIn = document.getElementById("payment-methods");
      scripts[0]!.onerror!(new Event("error"));
      const alert = await screen.findByRole("alert");
      expect(within(alert).getByText("앱 안 브라우저에서 계속 안 되면 Safari·Chrome에서 열어 주세요. 그때는 로그인하고 앞에서 넣은 내용도 다시 넣어야 해요.")).toBeTruthy();
      fireEvent.click(screen.getByRole("checkbox", { name: "위 내용을 확인했어요" }));
      fireEvent.click(within(alert).getByRole("button", { name: "다시 시도" }));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByRole("status").textContent).toBe("결제 수단을 불러오고 있어요");
      await waitFor(() => expect(scripts).toHaveLength(2));
      expect(document.getElementById("payment-methods")).not.toBe(drawnIn);
      // The script came but set nothing up: 다시 시도 asks for the script again (never the failed answer kept, review 2 코드3).
      scripts[1]!.onload!(new Event("load"));
      const again = await screen.findByRole("alert");
      expect(within(again).getByText("결제창을 불러오지 못했어요")).toBeTruthy();
      fireEvent.click(within(again).getByRole("button", { name: "다시 시도" }));
      await waitFor(() => expect(scripts).toHaveLength(3));
      vi.stubGlobal("TossPayments", () => ({ widgets: () => widgets }));
      scripts[2]!.onload!(new Event("load"));
      const pay = screen.getByRole("button", { name: "2,900원 결제하기" }) as HTMLButtonElement;
      await waitFor(() => expect(pay.disabled).toBe(false));
      expect(widgets.renderPaymentMethods).toHaveBeenCalledTimes(1);
      // no order until the button is pressed, and one for one press
      expect(calls.filter((c) => c.url === "/api/pay/orders")).toHaveLength(0);
      fireEvent.click(pay);
      fireEvent.click(pay);
      await waitFor(() => expect(widgets.requestPayment).toHaveBeenCalledTimes(1));
      expect(calls.filter((c) => c.url === "/api/pay/orders")).toHaveLength(1);
    } finally {
      append.mockRestore();
    }
  });

  it("says the payment window could not load when the server has no Toss client key (never loading forever), and sends no one in KakaoTalk to Safari", async () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.8.0" });
    stubFetch(Response.json({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "toss", clientKey: null }));
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("결제창을 불러오지 못했어요")).toBeTruthy();
    expect(alert.textContent).not.toContain("Safari");
    expect(screen.getByRole("status").textContent).toBe("");
    expect((screen.getByRole("button", { name: "2,900원 결제하기" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(alert).getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith("/api/pay/checkout"))).toHaveLength(2));
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("sends a guest whose login did not happen back to it with the reason, and only a reason it knows", async () => {
    const NEXT = "/login?next=%2Fpay%2Fcheckout%3Fproduct%3Dtarot%26returnTo%3D%252Ftarot%252Fresult";
    for (const [flag, to] of [["cancel", `${NEXT}&login=cancel`], ["failed", `${NEXT}&login=failed`], ["busy", `${NEXT}&login=busy`], ["ok", NEXT], ["x&next=%2Fme", NEXT], [null, NEXT]] as const) {
      stubFetch(Response.json({ code: "LOGIN_REQUIRED", message: "로그인이 필요해요." }, { status: 401 }));
      const navigate = vi.fn();
      render(<CheckoutView productId="tarot" returnTo="/tarot/result" loginFlag={flag} navigate={navigate} />);
      await waitFor(() => expect(navigate).toHaveBeenCalledWith(to));
      expect(navigate).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it("sends a guest to login and back to this page", async () => {
    stubFetch(Response.json({ code: "LOGIN_REQUIRED", message: "로그인이 필요해요." }, { status: 401 }));
    const navigate = vi.fn();
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={navigate} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/login?next=%2Fpay%2Fcheckout%3Fproduct%3Dtarot%26returnTo%3D%252Ftarot%252Fresult"));
  });

  it("when the payment details cannot be loaded, says so in payment words (never a reading error) and tries again (F-03)", async () => {
    stubFetch(new Response("<html>bad gateway</html>", { status: 502 }));
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
    expect(await screen.findByText("결제 정보를 불러오지 못했어요")).toBeTruthy();
    expect(screen.getByText("청구된 금액은 없어요. 다시 시도해 주세요.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/풀이를 다 적지 못했어요|횟수/);
    expect(within(screen.getByRole("alert")).getByRole("link", { name: "풀이로 돌아가기" }).getAttribute("href")).toBe("/tarot/result");
    stubFetch(Response.json({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "mock", clientKey: null }));
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("2,900원")).toBeTruthy();
  });

  it("has a premium buyer agree to the premium clauses (이용약관 제7조의3, the refund policy's premium part), linked, in the one check before the one pay button (review 2026-10-20 A1)", async () => {
    stubFetch(Response.json({ productId: "match", name: "프리미엄 궁합", amount: 7900, customerKey: "c_x", provider: "mock", clientKey: null }));
    render(<CheckoutView productId="match" returnTo="/premium/match/preview" navigate={vi.fn()} />);
    expect(await screen.findByText("7,900원")).toBeTruthy();
    expect(screen.getByRole("link", { name: "이용약관 제7조의3" }).getAttribute("href")).toBe("/terms#premium");
    expect(screen.getByRole("link", { name: "환불 정책의 프리미엄 풀이" }).getAttribute("href")).toBe("/refund#premium");
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    const check = screen.getByRole("checkbox", { name: "위 내용과 이용약관 제7조의3, 환불 정책의 프리미엄 풀이 항목에 동의해요" });
    const pay = screen.getByRole("button", { name: "7,900원 결제하기" }) as HTMLButtonElement;
    expect(screen.getAllByRole("button", { name: /결제하기/ })).toHaveLength(1);
    expect(pay.disabled).toBe(true);
    fireEvent.click(check);
    expect(pay.disabled).toBe(false);
  });

  it("shows what the reading holds before paying: its sections, titles only, and one line on no automatic payment and the refund (sales 2026-11-10)", async () => {
    stubFetch(Response.json({ productId: "newyear-2027", name: "2027 신년운세", amount: 14900, customerKey: "c_x", provider: "mock", clientKey: null }));
    render(<CheckoutView productId="newyear-2027" returnTo="/premium/newyear-2027/preview" navigate={vi.fn()} />);
    const toc = await screen.findByRole("region", { name: "풀이 목차" });
    const items = within(toc).getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toBe("2027 정미년과 나의 명식");
    expect(items).toContain("1월부터 12월까지 달마다");
    expect(screen.getByText("한 번 결제로 풀이 하나가 열려요. 자동결제는 없어요. 연 풀이는 글로 남아서 내 기록에서 다시 볼 수 있어요. 열기 전에는 결제일로부터 7일 안에 전액 환불받을 수 있어요.")).toBeTruthy();
  });

  it("shows the 2027 신년운세 + 프리미엄 궁합 set: both readings' tables of contents, the real saving, the premium clauses, and the set's refund rule everywhere it is said (owner 2026-11-10)", async () => {
    stubFetch(Response.json({ productId: "set-2027", name: "2027 신년운세 + 프리미엄 궁합", amount: 18900, customerKey: "c_x", provider: "mock", clientKey: null }), { amount: 18900, orderName: "스타로그 2027 신년운세 + 프리미엄 궁합" });
    const navigate = vi.fn();
    render(<CheckoutView productId="set-2027" returnTo="/premium/newyear-2027/new" navigate={navigate} />);
    expect(await screen.findByText("18,900원")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "2027 신년운세 + 프리미엄 궁합" })).toBeTruthy();
    for (const line of ["2027 신년운세 · 2027년 한 해와 열두 달 풀이 전체 · 4,200자 이상", "프리미엄 궁합 · 두 사람의 사주 궁합과 앞으로 1년 풀이 전체 · 3,100자 이상", "풀이마다 이어서 물어보기 3번", "따로 사면 22,800원, 3,900원 아껴요"]) {
      expect(screen.getByText(line)).toBeTruthy();
    }
    const year = screen.getByRole("region", { name: "2027 신년운세 목차" });
    expect(within(year).getAllByRole("listitem")[0]!.textContent).toBe("2027 정미년과 나의 명식");
    const match = screen.getByRole("region", { name: "프리미엄 궁합 목차" });
    expect(within(match).getAllByRole("listitem")[0]!.textContent).toBe("한 줄로 보면");
    const rule =
      "결제일로부터 7일 안에 두 풀이를 모두 열지 않았으면 18,900원 전액을, 하나만 열었으면 열지 않은 풀이 몫을 환불받을 수 있어요(2027 신년운세를 열었으면 4,000원, 프리미엄 궁합을 열었으면 11,000원). 두 풀이를 모두 열면 환불되지 않아요.";
    // owner 2026-11-13 (wording-proposals 6): how a set paid with Google Play has its part refunded ends the rule.
    const play = "안드로이드 앱에서 Google Play로 결제한 세트는 하나를 연 뒤 남은 풀이 몫을 문의로 접수하면 같은 금액을 환불해 드려요.";
    expect(screen.getByText(`한 번 결제로 2027 신년운세와 프리미엄 궁합이 하나씩 열려요. 자동결제는 없어요. 연 풀이는 글로 남아서 내 기록에서 다시 볼 수 있어요. ${rule} ${play}`)).toBeTruthy();
    const actions = screen.getByRole("button", { name: "18,900원 결제하기" }).closest("div")!;
    expect(actions.textContent).toContain(rule);
    expect(document.body.textContent).not.toContain("열기 전에는 결제일로부터 7일 안에");
    expect(document.body.textContent).not.toMatch(/지금만|마감|할인|남은 시간/);
    fireEvent.click(screen.getByRole("checkbox", { name: "위 내용과 이용약관 제7조의3, 환불 정책의 프리미엄 풀이 항목에 동의해요" }));
    fireEvent.click(screen.getByRole("button", { name: "18,900원 결제하기" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`http://localhost/pay/success?paymentType=NORMAL&orderId=${ORDER}&paymentKey=mock_${ORDER}&amount=18900`));
  });

  it("keeps the standard readings' check as it is: no premium clause", async () => {
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
    expect(await screen.findByRole("checkbox", { name: "위 내용을 확인했어요" })).toBeTruthy();
    expect(document.body.textContent).not.toContain("제7조의3");
  });

  describe("a premium purchase held already (G3)", () => {
    const MATCH = Response.json({ productId: "match", name: "프리미엄 궁합", amount: 7900, customerKey: "c_x", provider: "mock", clientKey: null });
    const SUCCESS = `http://localhost/pay/success?paymentType=NORMAL&orderId=${ORDER}&paymentKey=mock_${ORDER}&amount=7900`;

    async function payForMatch(navigate: (url: string) => void) {
      render(<CheckoutView productId="match" returnTo="/premium/match/preview" navigate={navigate} />);
      await screen.findByText("7,900원");
      fireEvent.click(screen.getByRole("checkbox", { name: "위 내용과 이용약관 제7조의3, 환불 정책의 프리미엄 풀이 항목에 동의해요" }));
      fireEvent.click(screen.getByRole("button", { name: "7,900원 결제하기" }));
    }

    it("asks before a second one: open the one held, back where the buyer came from", async () => {
      stubFetch(MATCH, { orderName: "스타로그 프리미엄 궁합", amount: 7900, held: 1 });
      const navigate = vi.fn();
      await payForMatch(navigate);
      const dialog = (await screen.findByRole("heading", { name: "이미 안 연 구매가 있어요" })).closest("dialog")!;
      expect(dialog.hasAttribute("open")).toBe(true);
      expect(dialog.textContent).toContain("그걸로 열거나 하나 더 살 수 있어요.");
      expect(navigate).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByRole("button", { name: "그걸로 열기" }));
      expect(navigate).toHaveBeenCalledWith("/premium/match/preview");
    });

    it("buys another when asked to, with the order already made (two 궁합 for two people)", async () => {
      stubFetch(MATCH, { orderName: "스타로그 프리미엄 궁합", amount: 7900, held: 1 });
      const navigate = vi.fn();
      await payForMatch(navigate);
      const dialog = (await screen.findByRole("heading", { name: "이미 안 연 구매가 있어요" })).closest("dialog")!;
      fireEvent.click(within(dialog).getByRole("button", { name: "하나 더 결제하기" }));
      await waitFor(() => expect(navigate).toHaveBeenCalledWith(SUCCESS));
      expect(calls.filter((c) => c.url === "/api/pay/orders")).toHaveLength(1);
    });

    it("closes the dialog before Toss opens its payment window, which would sit under a modal <dialog>", async () => {
      stubFetch(Response.json({ productId: "match", name: "프리미엄 궁합", amount: 7900, customerKey: "c_x", provider: "toss", clientKey: "test_gck_x" }), {
        orderName: "스타로그 프리미엄 궁합", amount: 7900, held: 1,
      });
      let dialogOpen: boolean | null = null;
      const widgets = {
        setAmount: async () => {},
        renderPaymentMethods: async () => {},
        renderAgreement: async () => {},
        requestPayment: vi.fn(async () => {
          dialogOpen = document.querySelector("dialog")!.hasAttribute("open");
        }),
      };
      vi.stubGlobal("TossPayments", () => ({ widgets: () => widgets }));
      render(<CheckoutView productId="match" returnTo="/premium/match/preview" navigate={vi.fn()} />);
      await screen.findByText("7,900원");
      fireEvent.click(screen.getByRole("checkbox", { name: "위 내용과 이용약관 제7조의3, 환불 정책의 프리미엄 풀이 항목에 동의해요" }));
      const pay = screen.getByRole("button", { name: "7,900원 결제하기" }) as HTMLButtonElement;
      await waitFor(() => expect(pay.disabled).toBe(false));
      fireEvent.click(pay);
      const dialog = (await screen.findByRole("heading", { name: "이미 안 연 구매가 있어요" })).closest("dialog")!;
      fireEvent.click(within(dialog).getByRole("button", { name: "하나 더 결제하기" }));
      await waitFor(() => expect(widgets.requestPayment).toHaveBeenCalledTimes(1));
      expect(dialogOpen).toBe(false);
    });

    it("goes straight on without one held", async () => {
      stubFetch(MATCH, { orderName: "스타로그 프리미엄 궁합", amount: 7900, held: 0 });
      const navigate = vi.fn();
      await payForMatch(navigate);
      await waitFor(() => expect(navigate).toHaveBeenCalledWith(SUCCESS));
      expect(screen.getByText("이미 안 연 구매가 있어요").closest("dialog")!.hasAttribute("open")).toBe(false);
    });
  });

  it("explains a product that cannot be bought", async () => {
    stubFetch(Response.json({ code: "NOT_AVAILABLE", message: "지금은 열 수 없는 상품이에요." }, { status: 409 }));
    render(<CheckoutView productId="match" returnTo="/" navigate={() => {}} />);
    expect(await screen.findByText("지금은 열 수 없는 상품이에요")).toBeTruthy();
  });

  /** The Toss widget, faked: requestPayment rejects with `failure`. */
  function fakeToss(failure: unknown) {
    stubFetch(Response.json({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "toss", clientKey: "test_gck_x" }));
    const widgets = {
      setAmount: async () => {},
      renderPaymentMethods: async () => {},
      renderAgreement: async () => {},
      requestPayment: vi.fn(async () => {
        throw failure;
      }),
    };
    vi.stubGlobal("TossPayments", () => ({ widgets: () => widgets }));
    return widgets;
  }

  async function payWithToss() {
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={() => {}} />);
    await screen.findByText("2,900원");
    fireEvent.click(screen.getByRole("checkbox", { name: "위 내용을 확인했어요" }));
    const pay = screen.getByRole("button", { name: "2,900원 결제하기" }) as HTMLButtonElement;
    await waitFor(() => expect(pay.disabled).toBe(false));
    fireEvent.click(pay);
    return pay;
  }

  it("stays quiet when the buyer closes the payment window", async () => {
    const widgets = fakeToss({ code: "USER_CANCEL", message: "사용자가 결제를 취소했습니다." });
    const pay = await payWithToss();
    await waitFor(() => expect(widgets.requestPayment).toHaveBeenCalled());
    await waitFor(() => expect(pay.disabled).toBe(false));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says so when the payment window could not open", async () => {
    fakeToss({ code: "INVALID_PARAMETERS", message: "잘못된 요청입니다." });
    await payWithToss();
    expect((await screen.findByRole("alert")).textContent).toBe("결제창을 열지 못했어요");
  });

  it("says one saju payment opens one chosen reading while the topics are on", async () => {
    stubFetch(Response.json({ productId: "saju", name: "사주 전체 풀이", amount: 2900, customerKey: "c_x", provider: "mock", clientKey: null }));
    render(<CheckoutView productId="saju" returnTo="/saju/chart" navigate={vi.fn()} />);
    expect(await screen.findByText("결제 한 번에 고른 풀이 하나를 열어요")).toBeTruthy();
    // the owner's range for saju (2026-10-08)
    expect(screen.getByText("풀이 전체 · 약 2,500~3,000자")).toBeTruthy();
  });

  it("keeps the tarot lines as they are", async () => {
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
    expect(await screen.findByText("내 기록에 계속 보관")).toBeTruthy();
    expect(screen.getByText("풀이 전체 · 약 2,000자")).toBeTruthy();
    expect(screen.queryByText("결제 한 번에 고른 풀이 하나를 열어요")).toBeNull();
  });
});

describe("CheckoutView notice lines (M-13)", () => {
  it("keeps the link inside a notice line inline, its tap room from padding, so the line is not taller than the rest", () => {
    const file = ["apps/web/app/(ko)/pay/pay.module.css", "app/(ko)/pay/pay.module.css"].map((path) => resolve(process.cwd(), path)).find((path) => existsSync(path));
    const rule = /\.notice a \{([^}]*)\}/.exec(readFileSync(file ?? "", "utf8"))?.[1] ?? "";
    expect(rule).toMatch(/display: inline;/);
    expect(rule).not.toMatch(/min-height|inline-flex/);
    expect(rule).toMatch(/padding: 13px 0;/);
  });
});
