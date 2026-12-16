// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests } from "@/lib/account/client";
import { resetBridgeForTests } from "@/lib/app/bridge";

/** checkout_start, and purchase on the Google Play path (lib/analytics.ko.ts, mocked: what is sent and when is its own test's). */
const trackKo = vi.hoisted(() => vi.fn((_event: string, _params?: Record<string, unknown>) => true));
const purchase = vi.hoisted(() => ({ calls: [] as unknown[], done: Promise.resolve() as Promise<void> }));
vi.mock("@/lib/analytics.ko", () => ({
  trackKo,
  trackKoPurchaseSoon: (order: unknown) => {
    purchase.calls.push(order);
    return purchase.done;
  },
}));
vi.mock("@/components/seo/MetaPixel", () => ({ trackMetaPurchase: () => Promise.resolve() }));

const { CheckoutView } = await import("./CheckoutView");

const ORDER = "Ab3_dEf-Gh5iJk7Lm9No1Pq2";

function stubFetch(checkout: Record<string, unknown>, order: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.startsWith("/api/pay/checkout")) return Response.json(checkout);
      if (url === "/api/pay/orders") return Response.json({ orderId: ORDER, successUrl: "http://localhost/pay/success", failUrl: "http://localhost/pay/fail", ...order });
      return new Response(null, { status: 404 });
    }),
  );
}

beforeAll(() => {
  const proto = (window.HTMLDialogElement ?? window.HTMLElement).prototype as HTMLElement & { showModal?: () => void; close?: () => void };
  proto.showModal ??= function (this: HTMLElement) {
    this.setAttribute("open", "");
  };
  proto.close ??= function (this: HTMLElement) {
    this.removeAttribute("open");
  };
});
beforeEach(() => {
  trackKo.mockClear();
  purchase.calls = [];
  purchase.done = Promise.resolve();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (window as { StarlogNative?: unknown }).StarlogNative;
  resetBridgeForTests();
  resetAccountForTests();
});

describe("CheckoutView: checkout_start", () => {
  it("is sent as the payment is requested, with the product, the order's amount and KRW, and not before the check", async () => {
    stubFetch(
      { productId: "newyear-2027", name: "2027 신년운세", amount: 14900, customerKey: "c_x", provider: "mock", clientKey: null },
      { orderName: "스타로그 2027 신년운세", amount: 14900 },
    );
    const navigate = vi.fn();
    render(<CheckoutView productId="newyear-2027" returnTo="/premium/newyear-2027/new" navigate={navigate} />);
    const pay = await screen.findByRole("button", { name: "14,900원 결제하기" });
    expect(trackKo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /확인했어요|동의/ }));
    fireEvent.click(pay);
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(trackKo.mock.calls).toEqual([["checkout_start", { item_id: "newyear-2027", value: 14900, currency: "KRW", transport_type: "beacon" }]]);
  });

  it("is not sent when the order's price no longer matches (nothing is requested)", async () => {
    stubFetch({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "mock", clientKey: null }, { orderName: "x", amount: 3900 });
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={vi.fn()} />);
    const pay = await screen.findByRole("button", { name: "2,900원 결제하기" });
    fireEvent.click(screen.getByRole("checkbox", { name: "위 내용을 확인했어요" }));
    fireEvent.click(pay);
    await screen.findByText("가격이 바뀌었어요");
    expect(trackKo).not.toHaveBeenCalled();
  });

  it("a failing analytics call never stops the payment", async () => {
    trackKo.mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    stubFetch({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "mock", clientKey: null }, { orderName: "x", amount: 2900 });
    const navigate = vi.fn();
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={navigate} />);
    const pay = await screen.findByRole("button", { name: "2,900원 결제하기" });
    fireEvent.click(screen.getByRole("checkbox", { name: "위 내용을 확인했어요" }));
    fireEvent.click(pay);
    await waitFor(() => expect(navigate).toHaveBeenCalled());
  });
});

describe("CheckoutView: purchase on the Google Play path (land)", () => {
  const PAID = { status: "paid", orderId: ORDER, productId: "tarot", returnTo: "/tarot/result", signedIn: true };

  function playServer() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("/api/pay/checkout")) return Response.json({ productId: "tarot", name: "타로 전체 풀이", amount: 2900, customerKey: "c_x", provider: "play", clientKey: null, playProductId: "tarot" });
        if (url === "/api/pay/orders") {
          return Response.json({ orderId: ORDER, orderName: "스타로그 타로 전체 풀이", amount: 2900, successUrl: "http://localhost/pay/success", failUrl: "http://localhost/pay/fail", play: { productId: "tarot", accountTag: "c".repeat(64) } });
        }
        if (url === "/api/pay/play/verify") return Response.json(PAID);
        if (url === "/api/me") return Response.json({ payments: true, login: true, owner: false, user: { nickname: "별", gift: null, unused: [], opening: [] } });
        return new Response(null, { status: 404 });
      }),
    );
  }

  /** The shell's purchase sheet, answering that Google charged. */
  function fakeShell() {
    const native = {
      onmessage: null as ((event: { data: unknown }) => void) | null,
      postMessage: (raw: string) => {
        const message = JSON.parse(raw) as { id: string };
        queueMicrotask(() => native.onmessage?.({ data: JSON.stringify({ id: message.id, ok: true, data: { purchaseToken: "play-token", productId: "tarot" } }) }));
      },
    };
    Object.defineProperty(window, "StarlogNative", { configurable: true, value: native });
  }

  it("sends the paid order's purchase (order, product, amount in won) and opens the reading once it has gone", async () => {
    resetBridgeForTests();
    playServer();
    fakeShell();
    let done: () => void = () => {};
    purchase.done = new Promise<void>((resolve) => (done = resolve));
    const navigate = vi.fn();
    render(<CheckoutView productId="tarot" returnTo="/tarot/result" navigate={navigate} retryMs={[5, 5, 5]} />);
    const pay = (await screen.findByRole("button", { name: "Google Play로 2,900원 결제하기" })) as HTMLButtonElement;
    fireEvent.click(screen.getByRole("checkbox", { name: "위 내용을 확인했어요" }));
    await waitFor(() => expect(pay.disabled).toBe(false));
    fireEvent.click(pay);
    await waitFor(() => expect(purchase.calls).toEqual([{ orderId: ORDER, productId: "tarot", amountKrw: 2900 }]));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(navigate).not.toHaveBeenCalled();
    done();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/tarot/result?unlock=paid"));
  });
});
