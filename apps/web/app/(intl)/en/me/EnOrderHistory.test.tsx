// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests, setAccountForTests, type AccountState, type AccountUser } from "@/lib/account/client";
import api from "@/lib/i18n/messages/en/api.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnOrderHistory } from "./EnOrderHistory";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
});
afterEach(() => {
  cleanup();
  resetAccountForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const HANGUL = /\p{Script=Hangul}/u;
const NOW = Date.parse("2026-12-11T03:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const LIST = "/api/pay/orders?locale=en";

type Row = Record<string, unknown> & { orderId: string };
const row = (over: Partial<Row> & { orderId: string }): Row => ({
  productId: "tarot", amount: 399, currencyCode: "USD", status: "paid", createdAt: NOW - DAY, receiptUrl: null, method: "card",
  refundable: true, opened: false, openedProducts: [], refunded: 0, unfinished: false, provider: "dodo", held: false, ...over,
});

const signedIn = (unused: AccountUser["unused"] = []): AccountState => ({
  payments: true, login: true, owner: false, user: { nickname: "Guest", gift: null, unused, opening: [], google: true },
});
const until = (ms: number) => new Date(ms).toISOString();

/** fetch answering each path with the next of its answers (the last repeats); every call with its method and body. */
function api_(answers: Record<string, Array<() => Response>>) {
  const calls: Array<[string, string, unknown]> = [];
  const used: Record<string, number> = {};
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push([url, init?.method ?? "GET", init?.body ? JSON.parse(String(init.body)) : undefined]);
    const list = answers[url];
    if (!list) throw new TypeError(`unexpected fetch ${url}`);
    const index = Math.min(used[url] ?? 0, list.length - 1);
    used[url] = (used[url] ?? 0) + 1;
    return list[index]!();
  });
  return calls;
}
const listed = (...orders: Row[]) => () => Response.json({ orders });

const view = () => render(<EnOrderHistory copy={pay} products={products} errors={api} now={() => NOW} />);
const rows = () => screen.getAllByRole("listitem");
const rowOf = (name: string) => rows().find((item) => item.textContent?.includes(name))!;
const refundButtons = () => screen.queryAllByRole("button", { name: /^Refund / });

describe("English order history on /en/me (plan 2026-12-07 task 7.4)", () => {
  it("asks for the English orders only, and lists each with its date, product, dollar amount and status", async () => {
    setAccountForTests(signedIn());
    const calls = api_({
      [LIST]: [listed(row({ orderId: "o_tarot", refundable: false, opened: true, openedProducts: ["tarot"] }), row({ orderId: "o_saju", productId: "saju", amount: 999, status: "refunded", refundable: false }))],
    });
    const { container } = view();
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(calls).toEqual([[LIST, "GET", undefined]]);
    const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(NOW - DAY);
    expect(rows()[0]!.textContent).toContain(date);
    expect(rows()[0]!.textContent).toContain(products.tarot.name);
    expect(rows()[0]!.textContent).toContain("$3.99");
    expect(rows()[0]!.textContent).toContain(pay.orders.status.paid);
    expect(rows()[0]!.textContent).toContain(pay.orders.opened);
    expect(rows()[1]!.textContent).toContain("$9.99");
    expect(rows()[1]!.textContent).toContain(pay.orders.status.refunded);
    expect(container.innerHTML).not.toMatch(HANGUL);
    expect(container.textContent).not.toMatch(/₩|\bKRW\b/);
    expectScopedLinks(container);
  });

  it("asks nothing for a visitor, and shows nothing", async () => {
    setAccountForTests({ payments: true, login: true, owner: false, user: null });
    const calls = api_({});
    const { container } = view();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls).toEqual([]);
    expect(container.textContent).toBe("");
  });

  it("a refund button with its amount only while the purchase is inside its 7 days and unopened", async () => {
    setAccountForTests(
      signedIn([
        { orderId: "o_fresh", productId: "tarot", refundUntil: until(NOW + DAY), refundAmount: 399 },
        { orderId: "o_late", productId: "saju", refundUntil: until(NOW - 1), refundAmount: 999 },
      ]),
    );
    api_({
      [LIST]: [
        listed(
          row({ orderId: "o_fresh" }),
          row({ orderId: "o_late", productId: "saju", amount: 999 }),
          row({ orderId: "o_opened", productId: "tarot-deep", amount: 799, refundable: false, opened: true, openedProducts: ["tarot-deep"] }),
        ),
      ],
    });
    view();
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(refundButtons().map((button) => button.textContent)).toEqual(["Refund $3.99"]);
    expect(within(rowOf(products.tarot.name)).getByRole("button", { name: "Refund $3.99" })).toBeTruthy();
    expect(within(rowOf(products.saju.name)).queryByRole("button")).toBeNull();
    expect(within(rowOf(products["tarot-deep"].name)).queryByRole("button")).toBeNull();
  });

  it("a set with one reading opened refunds the other's part: $7.00", async () => {
    setAccountForTests(signedIn([{ orderId: "o_set", productId: "match", refundUntil: until(NOW + DAY), refundAmount: 700, set: true }]));
    api_({ [LIST]: [listed(row({ orderId: "o_set", productId: "set-2027", amount: 1999, opened: true, openedProducts: ["newyear-2027"] }))] });
    view();
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]!.textContent).toContain("$19.99");
    expect(refundButtons().map((button) => button.textContent)).toEqual(["Refund $7.00"]);
  });

  it("a held order (a dispute or a refund under review) shows why and no refund button", async () => {
    setAccountForTests(signedIn([{ orderId: "o_held", productId: "tarot", refundUntil: until(NOW + DAY), refundAmount: 399 }]));
    api_({ [LIST]: [listed(row({ orderId: "o_held", held: true }))] });
    view();
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]!.textContent).toContain(pay.orders.held);
    expect(refundButtons()).toEqual([]);
  });

  it("refunding: asks first, sends the amount it showed, then says the refund is under way", async () => {
    setAccountForTests(signedIn([{ orderId: "o_fresh", productId: "tarot", refundUntil: until(NOW + DAY), refundAmount: 399 }]));
    const calls = api_({
      [LIST]: [listed(row({ orderId: "o_fresh" })), listed(row({ orderId: "o_fresh", status: "refunding", refundable: false }))],
      "/api/pay/refund": [() => Response.json({ ok: true, status: "refunding", amount: 399 })],
      "/api/me": [() => Response.json({ payments: true, login: true, owner: false, user: { nickname: "Guest", gift: null, unused: [], opening: [], google: true } })],
    });
    view();
    await waitFor(() => expect(refundButtons()).toHaveLength(1));
    fireEvent.click(refundButtons()[0]!);
    expect(screen.getByText("Refund $3.99 for what you haven't opened?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: pay.orders.refundYes }));
    await waitFor(() => expect(screen.getByText(pay.orders.refundingNote)).toBeTruthy());
    expect(calls.find(([url]) => url === "/api/pay/refund")).toEqual(["/api/pay/refund", "POST", { orderId: "o_fresh", amount: 399 }]);
  });

  it("a refused refund is worded by its code, never by the server's Korean message", async () => {
    setAccountForTests(signedIn([{ orderId: "o_fresh", productId: "tarot", refundUntil: until(NOW + DAY), refundAmount: 399 }]));
    api_({
      [LIST]: [listed(row({ orderId: "o_fresh" }))],
      "/api/pay/refund": [() => Response.json({ code: "REFUND_WINDOW_CLOSED", message: "환불 기간이 지났어요" }, { status: 409 })],
    });
    const { container } = view();
    await waitFor(() => expect(refundButtons()).toHaveLength(1));
    fireEvent.click(refundButtons()[0]!);
    fireEvent.click(screen.getByRole("button", { name: pay.orders.refundYes }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(api.REFUND_WINDOW_CLOSED));
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("a refund the provider refused (PAY_FAILED) says the refund did not go through, never the payment line's \"not charged\"", async () => {
    setAccountForTests(signedIn([{ orderId: "o_fresh", productId: "tarot", refundUntil: until(NOW + DAY), refundAmount: 399 }]));
    api_({
      [LIST]: [listed(row({ orderId: "o_fresh" }))],
      "/api/pay/refund": [() => Response.json({ code: "PAY_FAILED", message: "환불하지 못했어요. 문의해 주세요." }, { status: 402 })],
    });
    const { container } = view();
    await waitFor(() => expect(refundButtons()).toHaveLength(1));
    fireEvent.click(refundButtons()[0]!);
    fireEvent.click(screen.getByRole("button", { name: pay.orders.refundYes }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("We couldn't refund this purchase. Please try again in a moment, or contact us."));
    expect(pay.orders.refundFailed).toBe("We couldn't refund this purchase. Please try again in a moment, or contact us.");
    expect(container.textContent).not.toMatch(/charged/i);
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("a refund that fails with a 5xx says the default line, not the reading's UPSTREAM line", async () => {
    setAccountForTests(signedIn([{ orderId: "o_fresh", productId: "tarot", refundUntil: until(NOW + DAY), refundAmount: 399 }]));
    api_({
      [LIST]: [listed(row({ orderId: "o_fresh" }))],
      "/api/pay/refund": [() => Response.json({ message: "오류" }, { status: 502 })],
    });
    view();
    await waitFor(() => expect(refundButtons()).toHaveLength(1));
    fireEvent.click(refundButtons()[0]!);
    fireEvent.click(screen.getByRole("button", { name: pay.orders.refundYes }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(api.default));
  });

  it("a list it cannot load says so in English", async () => {
    setAccountForTests(signedIn());
    api_({ [LIST]: [() => Response.json({ code: "UPSTREAM", message: "잠시 후 다시" }, { status: 500 })] });
    const { container } = view();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(pay.orders.loadError));
    expect(container.innerHTML).not.toMatch(HANGUL);
  });
});
