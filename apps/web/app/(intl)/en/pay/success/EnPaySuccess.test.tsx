// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests } from "@/lib/account/client";
import { chooseAnalytics } from "@/lib/analyticsConsent";
import api from "@/lib/i18n/messages/en/api.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnPaySuccess, type EnPaySuccessProps } from "./EnPaySuccess";
import EnPaySuccessPage, { generateMetadata } from "./page";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

const ORDER = "ord_abcdef123456";
/** What Dodo appends to the return URL (design 5.4-3): the buyer's email among it. */
const RETURNED = `/en/pay/success?order=${ORDER}&payment_id=pay_123&status=succeeded&email=buyer%40example.com`;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  window.history.replaceState(null, "", RETURNED);
});
afterEach(() => {
  cleanup();
  resetAccountForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const HANGUL = /\p{Script=Hangul}/u;
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const CONFIRM = "/api/pay/dodo/confirm";
const STATUS = `/api/pay/orders?id=${ORDER}`;

/** fetch answering each path with the next of its responses (the last one repeats); each call with where the page's address was then. */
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
const pending = () => Response.json({ code: "PAY_PENDING", message: "결제를 확인하고 있어요" }, { status: 409 });
const paid = () => Response.json({ status: "paid", orderId: ORDER, returnTo: "/en/now" });
const failed = () => Response.json({ code: "PAY_FAILED", message: "결제하지 못했어요", status: "failed" }, { status: 402 });

/** A component placed after the page, as the layout's route tracker and analytics are: what its first effect sees. */
const seen: string[] = [];
function Tracker() {
  useEffect(() => {
    seen.push(window.location.href);
  }, []);
  return null;
}

function view(props: Partial<EnPaySuccessProps> = {}) {
  const navigate = vi.fn();
  const all: EnPaySuccessProps = {
    orderId: ORDER,
    copy: pay,
    links: { account: "/en/me", signIn: `/en/login?next=${encodeURIComponent(`/en/pay/success?order=${ORDER}`)}` },
    navigate,
    pollMs: 5,
    slowMs: 60_000,
    ...props,
  };
  return {
    navigate,
    ...render(
      <>
        <EnPaySuccess {...all} />
        <Tracker />
      </>,
    ),
  };
}

describe("the page Dodo returns the buyer to (plan 2026-12-07 task 7.2)", () => {
  it("keeps only ?order= in the address, before any tracker sees it or any call goes out (the email Dodo appends is gone)", async () => {
    seen.length = 0;
    const calls = api_({ [CONFIRM]: [paid] });
    const { navigate } = view();
    expect(window.location.search).toBe(`?order=${ORDER}`);
    expect(seen).toEqual([`${window.location.origin}/en/pay/success?order=${ORDER}`]);
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(calls.every((call) => call.search === `?order=${ORDER}`)).toBe(true);
    expect(JSON.stringify(calls)).not.toContain("buyer");
  });

  it("sends the purchase event once paid, from the order: 3.99 USD for a 399-cent tarot order, no address in it (plan 9.2); nothing without consent", async () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    api_({ [CONFIRM]: [paid], [STATUS]: [() => Response.json({ orderId: ORDER, productId: "tarot", status: "paid", returnTo: "/en/now", signedIn: true, amount: 399, currencyCode: "USD" })] });
    const { navigate } = view();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/now"));
    expect(gtag).not.toHaveBeenCalled();
    cleanup();
    chooseAnalytics("granted", false);
    const second = view();
    await waitFor(() => expect(second.navigate).toHaveBeenCalledWith("/en/now"));
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith("event", "purchase", expect.objectContaining({ value: 3.99, currency: "USD", item_id: "tarot", transaction_id: ORDER, locale: "en" }));
    expect(JSON.stringify(gtag.mock.calls)).not.toMatch(/email|buyer|%40/);
    delete window.gtag;
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("confirms the order, asks again while it is pending, then goes to its returnTo once paid", async () => {
    const calls = api_({ [CONFIRM]: [pending, pending, paid] });
    const { navigate } = view();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/now"));
    expect(calls.filter((call) => call.url === CONFIRM).map((call) => [call.method, call.body])).toEqual([
      ["POST", { orderId: ORDER }],
      ["POST", { orderId: ORDER }],
      ["POST", { orderId: ORDER }],
    ]);
  });

  it("never takes the address's status=succeeded for a payment: an order that stays unpaid is never shown paid nor opened", async () => {
    const calls = api_({ [CONFIRM]: [pending] });
    const { navigate, container } = view();
    await waitFor(() => expect(calls.filter((call) => call.url === CONFIRM).length).toBeGreaterThanOrEqual(3));
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe(pay.success.checking);
    expect(container.textContent).not.toMatch(/confirmed|paid|thank/i);
  });

  it("a 5xx or no answer is asked again, never worded with the reading's UPSTREAM line nor taken for a missing order", async () => {
    const calls = api_({ [CONFIRM]: [() => Response.json({ code: "UPSTREAM", message: "오류" }, { status: 502 }), () => Response.json({ message: "x" }, { status: 500 }), paid] });
    const { navigate, container } = view();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/now"));
    expect(calls.filter((call) => call.url === CONFIRM)).toHaveLength(3);
    expect(container.textContent).not.toContain(api.UPSTREAM);
    expect(container.textContent).not.toContain(pay.success.noOrder);
  });

  it("a payment still unconfirmed: never says it was not charged (Dodo charges at checkout), only what happens next", async () => {
    const SLOW = "We're still confirming your payment. If it can't be matched to your order, it is refunded in full. Once it's confirmed, it appears in your account.";
    const LATE = "We couldn't confirm your payment yet. If it can't be matched to your order, it is refunded in full. Once it's confirmed, it appears in your account.";
    expect([pay.success.slow, pay.success.late]).toEqual([SLOW, LATE]);
    api_({ [CONFIRM]: [pending] });
    const slow = view({ slowMs: 0 });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(SLOW));
    expect(slow.container.textContent).not.toMatch(/charged/i);
    cleanup();
    api_({ [CONFIRM]: [pending] });
    const late = view({ slowMs: 0, waitMs: 0 });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(LATE));
    expect(screen.getByRole("button", { name: pay.success.checkAgain })).toBeTruthy();
    expect(late.container.textContent).not.toMatch(/charged/i);
  });

  it("a refused payment: says it did not go through (no promise about a charge) and leads back to the reading the order was for", async () => {
    api_({ [CONFIRM]: [failed], [STATUS]: [() => Response.json({ orderId: ORDER, productId: "tarot", status: "failed", returnTo: "/en/now", signedIn: true })] });
    const { container } = view();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("The payment didn't go through."));
    expect(container.textContent).not.toMatch(/charged/i);
    await waitFor(() => expect(screen.getByRole("link", { name: pay.success.back }).getAttribute("href")).toBe("/en/now"));
    expect(container.innerHTML).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("money taken and given back (an amount that did not match): says it is being refunded, never the failed line", async () => {
    for (const [status, line] of [
      ["refunding", pay.success.refunding],
      ["refunded", pay.success.refunded],
    ] as const) {
      api_({
        [CONFIRM]: [() => Response.json({ code: "PAY_FAILED", status, message: "This payment did not match the order" }, { status: 402 })],
        [STATUS]: [() => Response.json({ orderId: ORDER, productId: "tarot", status, returnTo: "/en/now", signedIn: true })],
      });
      const { container } = view();
      await waitFor(() => expect(screen.getByRole("alert").textContent, status).toContain(line));
      expect(container.textContent, status).not.toContain(pay.success.failed);
      expect(container.textContent, status).not.toContain("did not match");
      cleanup();
    }
  });

  it("not signed in on this browser: asks to sign in with the account that paid, coming back here", async () => {
    api_({ [CONFIRM]: [() => Response.json({ code: "LOGIN_REQUIRED", message: "로그인이 필요해요" }, { status: 401 })] });
    const { container } = view();
    await waitFor(() => expect(screen.getByText(pay.success.signInLead)).toBeTruthy());
    expect(screen.getByRole("link", { name: pay.success.signIn }).getAttribute("href")).toBe(`/en/login?next=${encodeURIComponent(`/en/pay/success?order=${ORDER}`)}`);
    expect(container.innerHTML).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("an order it cannot read, or none in the address: points to the account, asks nothing", async () => {
    const calls = api_({ [CONFIRM]: [() => Response.json({ code: "BAD_REQUEST", message: "잘못된 요청" }, { status: 400 })] });
    view();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(pay.success.noOrder));
    expect(screen.getByRole("link", { name: pay.success.account }).getAttribute("href")).toBe("/en/me");
    cleanup();
    calls.length = 0;
    view({ orderId: "" });
    expect(screen.getByRole("alert").textContent).toContain(pay.success.noOrder);
    expect(calls).toEqual([]);
  });

  it("goes nowhere outside the English pages: a returnTo without /en opens the English home", async () => {
    api_({ [CONFIRM]: [() => Response.json({ status: "paid", orderId: ORDER, returnTo: "/tarot/result" })] });
    const { navigate } = view();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en"));
  });
});

describe("/en/pay/success and the page itself", () => {
  const page = (query: Record<string, string>) => EnPaySuccessPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as PageProps<"/en/pay/success">);

  it("is the English 404 while NEXT_PUBLIC_EN_COMMERCE_PAGES is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    await expect(page({ order: ORDER })).rejects.toHaveProperty("digest", NOT_FOUND);
  });

  it("is out of search and sends no referrer (its first address held the buyer's email)", async () => {
    expect(await generateMetadata()).toEqual({ title: "Payment · Starlog", robots: { index: false, follow: false }, referrer: "no-referrer" });
  });

  it("hands the view the order of the address only", async () => {
    api_({ [CONFIRM]: [pending] });
    const { container } = render(await page({ order: ORDER, email: "buyer@example.com", status: "succeeded" }));
    expect(container.innerHTML).not.toContain("buyer");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Payment");
  });
});
