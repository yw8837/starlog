// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests } from "@/lib/account/client";

/** GA's purchase on the Toss success screen (lib/analytics.ko.ts, mocked: consent and once-per-order are its own test's). */
const ga = vi.hoisted(() => ({ calls: [] as unknown[], done: Promise.resolve() as Promise<void> }));
vi.mock("@/lib/analytics.ko", () => ({
  trackKoPurchaseSoon: (order: unknown) => {
    ga.calls.push(order);
    return ga.done;
  },
}));
vi.mock("@/components/seo/MetaPixel", () => ({ trackMetaPurchase: () => Promise.resolve() }));

const { PaySuccess } = await import("./PaySuccess");

const ORDER = "Ab3_dEf-Gh5iJk7Lm9No1Pq2";

function stub(routes: Record<string, () => Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => (routes[url.split("?")[0]!] ?? (() => Response.json({ payments: true, login: true, owner: false, user: null })))()),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAccountForTests();
  window.history.replaceState(null, "", "/");
  ga.calls = [];
  ga.done = Promise.resolve();
});

describe("PaySuccess: GA's purchase", () => {
  it("is sent once the server confirmed the payment: the order, its product and the amount in won", async () => {
    stub({ "/api/pay/confirm": () => Response.json({ status: "paid", orderId: ORDER, productId: "set-2027", returnTo: "/premium/newyear-2027/new", signedIn: true }) });
    const navigate = vi.fn();
    render(<PaySuccess paymentKey="tgen_1" orderId={ORDER} amount="18900" navigate={navigate} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/premium/newyear-2027/new?unlock=paid"));
    expect(ga.calls).toEqual([{ orderId: ORDER, productId: "set-2027", amountKrw: 18900 }]);
  });

  it("opens the reading only once it has gone (or given up), as the Meta pixel's purchase", async () => {
    let done: () => void = () => {};
    ga.done = new Promise<void>((resolve) => (done = resolve));
    stub({ "/api/pay/confirm": () => Response.json({ status: "paid", orderId: ORDER, productId: "tarot", returnTo: "/tarot/result", signedIn: true }) });
    const navigate = vi.fn();
    render(<PaySuccess paymentKey="tgen_1" orderId={ORDER} amount="2900" navigate={navigate} />);
    await waitFor(() => expect(ga.calls).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(navigate).not.toHaveBeenCalled();
    done();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/tarot/result?unlock=paid"));
  });

  it("is not sent for a refused payment", async () => {
    stub({
      "/api/pay/confirm": () => Response.json({ code: "PAY_FAILED", message: "결제가 거절됐어요." }, { status: 400 }),
      "/api/pay/orders": () => Response.json({ returnTo: "/tarot/result" }),
    });
    render(<PaySuccess paymentKey="tgen_1" orderId={ORDER} amount="2900" navigate={vi.fn()} />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(ga.calls).toEqual([]);
  });
});
