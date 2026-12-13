// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GA_MEASUREMENT_ID, gaDisableKey } from "@/lib/analytics";
import { chooseAnalytics } from "@/lib/analyticsConsent";
import pay from "@/lib/i18n/messages/en/pay.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnTossSuccess } from "./EnTossSuccess";
import EnPaySuccessPage from "./page";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

/**
 * Where the Toss widget returns an English order (plan 2026-12-07 task 10.1, STARLOG_INTL_PROVIDER=toss): the address keeps
 * only ?order=<id>&via=toss (a reload asks for the order only, review S1), POST /api/pay/confirm with Toss's paymentKey, orderId and amount (the server checks the amount against the
 * order's own), then the order's English returnTo; never the server's Korean message.
 */

const ORDER = "ord_abcdef123456";
const KEY = "tpk_fixture_only";
const AMOUNT = 2900;
const RETURNED = `/en/pay/success?paymentType=NORMAL&orderId=${ORDER}&paymentKey=${KEY}&amount=${AMOUNT}`;
const CONFIRM = "/api/pay/confirm";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  window.history.replaceState(null, "", RETURNED);
});
afterEach(() => {
  cleanup();
  // The consent is kept in the module's memory too: storage alone would leave a granted choice for the next test.
  // (a refusal sets GA's disable flag, which the GoogleAnalytics component, absent here, would lift on a later 허용)
  chooseAnalytics("denied", false);
  delete (window as unknown as Record<string, unknown>)[gaDisableKey(GA_MEASUREMENT_ID)];
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const HANGUL = /\p{Script=Hangul}/u;

/** fetch answering each path with the next of its responses (the last one repeats); each call with where the address was then. */
function api_(answers: Record<string, Array<() => Response>>) {
  const calls: Array<{ url: string; method: string; body: unknown; search: string }> = [];
  const used: Record<string, number> = {};
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined, search: window.location.search });
    const list = answers[url];
    if (!list) throw new TypeError(`unexpected fetch ${url}`);
    const index = Math.min(used[url] ?? 0, list.length - 1);
    used[url] = (used[url] ?? 0) + 1;
    return list[index]!();
  });
  return calls;
}
const paid = (signedIn = true) => () => Response.json({ status: "paid", orderId: ORDER, productId: "tarot", returnTo: "/en/now", signedIn });
const pending = () => Response.json({ code: "PAY_PENDING", message: "결제를 확인하고 있어요" }, { status: 409 });

function view(navigate = vi.fn(), retryMs: readonly number[] = [1, 1]) {
  return {
    navigate,
    ...render(<EnTossSuccess orderId={ORDER} paymentKey={KEY} amount={AMOUNT} copy={pay} links={{ account: "/en/me", login: "/en/login" }} navigate={navigate} retryMs={retryMs} />),
  };
}

describe("the English success page for a Toss payment (task 10.1)", () => {
  it("drops the payment key from the address first, confirms with Toss's three values, then goes to the order's English page", async () => {
    const calls = api_({ [CONFIRM]: [paid()] });
    const { navigate } = view();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/now"));
    expect(calls).toEqual([{ url: CONFIRM, method: "POST", body: { paymentKey: KEY, orderId: ORDER, amount: AMOUNT }, search: `?order=${ORDER}&via=toss` }]);
    expect(window.location.search).toBe(`?order=${ORDER}&via=toss`);
  });

  it("sends the purchase event in won once paid: the order's own amount and KRW, no address, nothing (not even the order lookup) without consent (plan 9.2)", async () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    const calls = api_({ [CONFIRM]: [paid()] });
    const first = view();
    await waitFor(() => expect(first.navigate).toHaveBeenCalledWith("/en/now"));
    expect(gtag).not.toHaveBeenCalled();
    expect(calls.map((call) => call.url)).toEqual([CONFIRM]);
    cleanup();
    chooseAnalytics("granted", false);
    const STATUS = `/api/pay/orders?id=${ORDER}`;
    api_({ [CONFIRM]: [paid()], [STATUS]: [() => Response.json({ orderId: ORDER, productId: "tarot", status: "paid", returnTo: "/en/now", signedIn: true, amount: AMOUNT, currencyCode: "KRW" })] });
    const second = view();
    await waitFor(() => expect(second.navigate).toHaveBeenCalledWith("/en/now"));
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith("event", "purchase", expect.objectContaining({ value: AMOUNT, currency: "KRW", item_id: "tarot", transaction_id: ORDER, locale: "en" }));
    expect(JSON.stringify(gtag.mock.calls)).not.toMatch(/email|paymentKey|tpk_/);
    delete window.gtag;
  });

  it("a returnTo that is not an English page lands on /en", async () => {
    api_({ [CONFIRM]: [() => Response.json({ status: "paid", orderId: ORDER, returnTo: "/tarot/result", signedIn: true })] });
    const { navigate } = view();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en"));
  });

  it("paid while this browser is not signed in to the paying account: sign in, then the reading", async () => {
    api_({ [CONFIRM]: [paid(false)] });
    const { navigate, container } = view();
    const link = await screen.findByRole("link", { name: pay.success.signIn });
    expect(link.getAttribute("href")).toBe("/en/login?next=%2Fen%2Fnow");
    expect(screen.getByText(pay.success.signInLead)).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    expectScopedLinks(container);
  });

  it("pending: asked again, then paid", async () => {
    const calls = api_({ [CONFIRM]: [pending, paid()] });
    const { navigate } = view();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/now"));
    expect(calls).toHaveLength(2);
  });

  it("still pending after the waits: the late line and Check again, which asks once more", async () => {
    const calls = api_({ [CONFIRM]: [pending] });
    const { container } = view();
    await screen.findByText(pay.success.late);
    expect(calls).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: pay.success.checkAgain }));
    await waitFor(() => expect(calls.length).toBeGreaterThan(3));
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("refused (PAY_FAILED): the English failed line, never the server's Korean message", async () => {
    api_({ [CONFIRM]: [() => Response.json({ code: "PAY_FAILED", message: "결제에 실패했어요" }, { status: 402 })] });
    const { container, navigate } = view();
    expect((await screen.findByRole("alert")).textContent).toBe(pay.success.failed);
    expect(container.innerHTML).not.toMatch(HANGUL);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("a wrong amount or an unknown order (BAD_REQUEST): this payment is not found, with the account link", async () => {
    api_({ [CONFIRM]: [() => Response.json({ code: "BAD_REQUEST", message: "잘못된 요청이에요" }, { status: 400 })] });
    const { container } = view();
    expect((await screen.findByRole("alert")).textContent).toBe(pay.success.noOrder);
    expect(screen.getByRole("link", { name: pay.success.account }).getAttribute("href")).toBe("/en/me");
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("the page: Toss's return renders this view (never the Dodo confirm); a Dodo return (?order= alone, or a malformed Toss one) is the Dodo page as before", async () => {
    const page = (query: Record<string, string>) => EnPaySuccessPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as PageProps<"/en/pay/success">);
    // pending for both, so neither page navigates (jsdom has no navigation)
    const calls = api_({ [CONFIRM]: [pending], "/api/pay/dodo/confirm": [pending] });
    render(await page({ paymentType: "NORMAL", orderId: ORDER, paymentKey: KEY, amount: String(AMOUNT) }));
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(calls[0]).toMatchObject({ url: CONFIRM, body: { paymentKey: KEY, orderId: ORDER, amount: AMOUNT } });
    cleanup();
    for (const query of [{ order: ORDER }, { order: ORDER, via: "dodo" }, { order: ORDER, orderId: ORDER, paymentKey: KEY, amount: "0" }, { order: ORDER, orderId: "x", paymentKey: KEY, amount: String(AMOUNT) }] as Array<Record<string, string>>) {
      const before = calls.length;
      render(await page(query));
      await waitFor(() => expect(calls.length).toBeGreaterThan(before));
      expect(calls[before]?.url, JSON.stringify(query)).toBe("/api/pay/dodo/confirm");
      cleanup();
    }
  });

  describe("a reload of the cleaned address, ?order=<id>&via=toss (review S1)", () => {
    const STATUS = `/api/pay/orders?id=${ORDER}`;
    const order = (status: string, signedIn = true) => () => Response.json({ orderId: ORDER, productId: "tarot", status, returnTo: "/en/now", signedIn });
    const page = () =>
      EnPaySuccessPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ order: ORDER, via: "toss" }) } as PageProps<"/en/pay/success">);
    /** The view as the page renders it on a reload: no payment key. */
    function reload(navigate = vi.fn(), retryMs: readonly number[] = [1, 1]) {
      return {
        navigate,
        ...render(<EnTossSuccess orderId={ORDER} copy={pay} links={{ account: "/en/me", login: "/en/login" }} navigate={navigate} retryMs={retryMs} />),
      };
    }

    beforeEach(() => window.history.replaceState(null, "", `/en/pay/success?order=${ORDER}&via=toss`));

    it("the page renders the Toss view, which only asks for the order: never the Dodo confirm, never a confirm without the payment key", async () => {
      const calls = api_({ [STATUS]: [order("confirming")], "/api/pay/dodo/confirm": [pending], [CONFIRM]: [pending] });
      render(await page());
      await waitFor(() => expect(calls.length).toBeGreaterThan(0));
      expect(calls.map((call) => [call.url, call.method])).toEqual(calls.map(() => [STATUS, "GET"]));
      expect(screen.queryByText(pay.success.noOrder)).toBeNull();
      expect(window.location.search).toBe(`?order=${ORDER}&via=toss`);
    });

    it("paid: the order's English page; paid while signed in to another account or none: sign in first", async () => {
      api_({ [STATUS]: [order("paid")] });
      const { navigate } = reload();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/now"));
      cleanup();
      api_({ [STATUS]: [order("paid", false)] });
      const second = reload();
      expect((await screen.findByRole("link", { name: pay.success.signIn })).getAttribute("href")).toBe("/en/login?next=%2Fen%2Fnow");
      expect(second.navigate).not.toHaveBeenCalled();
    });

    it("still being confirmed: asked again, then paid; never settled in the waits: the late line and Check again", async () => {
      const calls = api_({ [STATUS]: [order("confirming"), order("paid")] });
      const { navigate } = reload();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/now"));
      expect(calls).toHaveLength(2);
      cleanup();
      const more = api_({ [STATUS]: [order("created")] });
      reload();
      await screen.findByText(pay.success.late);
      expect(more).toHaveLength(3);
      fireEvent.click(screen.getByRole("button", { name: pay.success.checkAgain }));
      await waitFor(() => expect(more.length).toBeGreaterThan(3));
    });

    it("failed, refunding, refunded: said so in English; an unknown order: not found; never the server's message", async () => {
      for (const [status, line] of [["failed", pay.success.failed], ["refunding", pay.success.refunding], ["refunded", pay.success.refunded]] as const) {
        api_({ [STATUS]: [order(status)] });
        const { container, navigate } = reload();
        expect((await screen.findByRole("alert")).textContent, status).toBe(line);
        expect(navigate).not.toHaveBeenCalled();
        expect(container.innerHTML).not.toMatch(HANGUL);
        cleanup();
      }
      api_({ [STATUS]: [() => Response.json({ code: "BAD_REQUEST", message: "잘못된 요청이에요" }, { status: 400 })] });
      const { container } = reload();
      expect((await screen.findByRole("alert")).textContent).toBe(pay.success.noOrder);
      expect(container.innerHTML).not.toMatch(HANGUL);
    });
  });
});
