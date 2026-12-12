// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests, setAccountForTests, type AccountState } from "@/lib/account/client";
import api from "@/lib/i18n/messages/en/api.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import { productById } from "@/lib/pay/catalog";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnCheckoutView, type EnCheckoutViewProps } from "./EnCheckoutView";
import EnCheckoutPage, { generateMetadata } from "./page";
import { SET_PARTS } from "./setParts";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "1");
  vi.stubEnv("NEXT_PUBLIC_EN_SALES", "");
});
afterEach(() => {
  cleanup();
  resetAccountForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const HANGUL = /\p{Script=Hangul}/u;
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

const member: AccountState = { payments: true, login: true, owner: false, user: { nickname: "별손님", gift: null, unused: [], opening: [], google: true } };
const visitor = (login = true): AccountState => ({ payments: login, login, owner: false, user: null });

/** fetch answering each path from `answers` (path → Response), and the calls made with their bodies. */
function api_(answers: Record<string, () => Response>) {
  const calls: Array<[string, string, unknown]> = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push([url, init?.method ?? "GET", init?.body ? JSON.parse(String(init.body)) : undefined]);
    const answer = answers[url];
    if (!answer) throw new TypeError(`unexpected fetch ${url}`);
    return answer();
  });
  return calls;
}
const open = (value: boolean) => () => Response.json({ open: value });

const TAROT: EnCheckoutViewProps["product"] = { id: "tarot", name: products.tarot.name, summary: products.tarot.summary, price: "$3.99", includes: [] };
const SET: EnCheckoutViewProps["product"] = {
  id: "set-2027", name: products["set-2027"].name, summary: products["set-2027"].summary, price: "$19.99", includes: [products["newyear-2027"].name, products.match.name],
};

function view(product = TAROT, { withNotify = true, navigate = vi.fn() }: { withNotify?: boolean; navigate?: (url: string) => void } = {}) {
  const props: EnCheckoutViewProps = {
    product,
    returnTo: "/en/now",
    copy: pay,
    errors: api,
    links: { terms: "/en/terms", refund: "/en/refund", signIn: "/en/login?next=%2Fen%2Fpay%2Fcheckout%3Fproduct%3Dtarot" },
    notify: withNotify ? { copy: notify, sourcePath: "/en/pay/checkout" } : null,
    navigate,
  };
  return { navigate, ...render(<EnCheckoutView {...props} />) };
}

const payButton = () => screen.queryByRole("button", { name: "Continue to payment" });

describe("the English checkout (plan 2026-12-07 task 7.1)", () => {
  it("while the server says closed: no pay button, the not-on-sale line and the notify form for this reading", async () => {
    setAccountForTests(member);
    const calls = api_({ "/api/pay/intl/status": open(false) });
    view();
    await waitFor(() => expect(screen.getByText("English readings are not on sale yet.")).toBeTruthy());
    expect(payButton()).toBeNull();
    expect(screen.queryByRole("checkbox", { name: pay.checkout.consent })).toBeNull();
    expect(screen.getByRole("form", { name: notify.title })).toBeTruthy();
    expect(calls).toEqual([["/api/pay/intl/status", "GET", undefined]]);
  });

  it("closed too when the status cannot be read, and no notify form in a build without it", async () => {
    setAccountForTests(member);
    api_({ "/api/pay/intl/status": () => Response.json({ code: "UPSTREAM" }, { status: 500 }) });
    view(TAROT, { withNotify: false });
    await waitFor(() => expect(screen.getByText("English readings are not on sale yet.")).toBeTruthy());
    expect(payButton()).toBeNull();
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("open and signed in: the button stays disabled until the consent box is ticked, then orders in English and follows redirectUrl", async () => {
    setAccountForTests(member);
    const calls = api_({
      "/api/pay/intl/status": open(true),
      "/api/pay/orders": () => Response.json({ orderId: "order_123456", orderName: "x", amount: 399, currencyCode: "USD", redirectUrl: "https://pay.example/session/abc" }),
    });
    const { navigate } = view();
    await waitFor(() => expect(payButton()).toBeTruthy());
    expect((payButton() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(payButton()!);
    expect(calls.map(([url]) => url)).toEqual(["/api/pay/intl/status"]);
    const consent = screen.getByRole("checkbox", { name: pay.checkout.consent }) as HTMLInputElement;
    expect(consent.checked).toBe(false);
    fireEvent.click(consent);
    expect((payButton() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(payButton()!);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://pay.example/session/abc"));
    expect(calls[1]).toEqual(["/api/pay/orders", "POST", { productId: "tarot", returnTo: "/en/now", ack: true, locale: "en" }]);
  });

  it("open for a visitor: sign in first (no pay button); a sign-in that is closed says so", async () => {
    setAccountForTests(visitor(true));
    api_({ "/api/pay/intl/status": open(true) });
    const { container } = view();
    await waitFor(() => expect(screen.getByText(pay.checkout.signInLead)).toBeTruthy());
    expect(payButton()).toBeNull();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/en/login?next=%2Fen%2Fpay%2Fcheckout%3Fproduct%3Dtarot");
    expectScopedLinks(container);
    cleanup();
    setAccountForTests(visitor(false));
    api_({ "/api/pay/intl/status": open(true) });
    view();
    await waitFor(() => expect(screen.getByText(pay.checkout.signInUnavailable)).toBeTruthy());
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("says what the payment is: product, price, one-time, the refund summary, the disclaimer, the provider line, terms and refund links", async () => {
    setAccountForTests(member);
    api_({ "/api/pay/intl/status": open(true) });
    const { container } = view();
    await waitFor(() => expect(payButton()).toBeTruthy());
    const main = container.textContent ?? "";
    for (const line of [products.tarot.name, products.tarot.summary, "$3.99", "One-time payment. Not a subscription.", pay.checkout.refundSummary, "For entertainment and self-reflection.", pay.processor]) {
      expect(main, line).toContain(line);
    }
    expect([...container.querySelectorAll("a[href]")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual(
      expect.arrayContaining([
        ["Terms of Service", "/en/terms"],
        ["Refund Policy", "/en/refund"],
      ]),
    );
    expectScopedLinks(container);
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("has no timer, counter, struck-through price, discount or score, and no won() or Korean price of its own", async () => {
    setAccountForTests(member);
    api_({ "/api/pay/intl/status": open(true) });
    const { container } = view(SET);
    await waitFor(() => expect(payButton()).toBeTruthy());
    expect(container.textContent).not.toMatch(/\b(?:countdown|timer|hurry|limited|left|viewing|people|save|saving|discount|deal|was|score)\b|%|₩|\bKRW\b/i);
    expect(container.querySelector("s, del, strike")).toBeNull();
    for (const file of ["EnCheckoutView.tsx", "page.tsx", "setParts.ts"]) {
      const source = readFileSync(join(WEB, "app/(intl)/en/pay/checkout", file), "utf8");
      expect(source, file).not.toMatch(/\bwon\s*\(|SITE\.price|₩|\$\d|\b(?:399|999|799|1299|1999)\b/);
    }
  });

  it("shows the set at $19.99 with the two readings it includes, the catalog's own pair", async () => {
    expect(SET_PARTS).toEqual(productById("set-2027")?.includes);
    setAccountForTests(member);
    api_({ "/api/pay/intl/status": open(true) });
    view(SET);
    await waitFor(() => expect(payButton()).toBeTruthy());
    expect(screen.getByText("$19.99")).toBeTruthy();
    const parts = screen.getByRole("list", { name: pay.checkout.setIncludes });
    expect(within(parts).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Your 2027: themes to watch", "Compatibility: how you two work together"]);
  });

  it("words a refused order by its code from api.json, an unknown 5xx by the default line, never the server's Korean message", async () => {
    for (const [status, code] of [
      [409, "NOT_AVAILABLE"],
      [402, "PAY_FAILED"],
      [503, "PAY_UNAVAILABLE"],
      [500, "SOMETHING_NEW"],
    ] as const) {
      setAccountForTests(member);
      api_({ "/api/pay/intl/status": open(true), "/api/pay/orders": () => Response.json({ code, message: "지금은 결제할 수 없어요" }, { status }) });
      const { container, navigate } = view();
      await waitFor(() => expect(payButton()).toBeTruthy());
      fireEvent.click(screen.getByRole("checkbox", { name: pay.checkout.consent }));
      fireEvent.click(payButton()!);
      // an unknown code on a 5xx (read as UPSTREAM) says the default line, not UPSTREAM's line about writing a reading
      const line = code === "SOMETHING_NEW" ? api.default : api[code];
      await waitFor(() => expect(screen.getByRole("alert").textContent, code).toBe(line));
      expect(container.innerHTML, code).not.toMatch(HANGUL);
      expect(navigate).not.toHaveBeenCalled();
      cleanup();
    }
  });
});

describe("/en/pay/checkout, the page", () => {
  const page = (query: Record<string, string>) => EnCheckoutPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as PageProps<"/en/pay/checkout">);

  it("is the English 404 while NEXT_PUBLIC_EN_COMMERCE_PAGES is off, titled as one", async () => {
    for (const value of [undefined, "", "0"]) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", value);
      await expect(page({ product: "tarot" }), String(value)).rejects.toHaveProperty("digest", NOT_FOUND);
      expect(await generateMetadata(), String(value)).toEqual({ title: "We couldn't find that page · Starlog", robots: { index: false, follow: false } });
    }
  });

  it("is the English 404 for a product the dollar table does not hold", async () => {
    for (const product of ["", "nope", "toString", "deep-tarot"]) await expect(page({ product }), product).rejects.toHaveProperty("digest", NOT_FOUND);
  });

  it("renders the product with its dollar price, keeps an English returnTo and falls back to /en for any other, out of search", async () => {
    setAccountForTests(member);
    const calls = api_({ "/api/pay/intl/status": open(true), "/api/pay/orders": () => Response.json({ code: "NOT_AVAILABLE" }, { status: 409 }) });
    const { container } = render(await page({ product: "saju", returnTo: "/tarot/result" }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Checkout");
    expect(container.textContent).toContain("$9.99");
    expect(container.textContent).toContain(products.saju.name);
    await waitFor(() => expect(payButton()).toBeTruthy());
    fireEvent.click(screen.getByRole("checkbox", { name: pay.checkout.consent }));
    fireEvent.click(payButton()!);
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.[2]).toMatchObject({ productId: "saju", returnTo: "/en", locale: "en" });
    expect(await generateMetadata()).toEqual({ title: "Checkout · Starlog", robots: { index: false, follow: false } });
    cleanup();
    vi.unstubAllGlobals();
    const again = api_({ "/api/pay/intl/status": open(true), "/api/pay/orders": () => Response.json({ code: "NOT_AVAILABLE" }, { status: 409 }) });
    render(await page({ product: "saju", returnTo: "/en/saju/chart?x=1" }));
    await waitFor(() => expect(payButton()).toBeTruthy());
    fireEvent.click(screen.getByRole("checkbox", { name: pay.checkout.consent }));
    fireEvent.click(payButton()!);
    await waitFor(() => expect(again).toHaveLength(2));
    expect(again[1]?.[2]).toMatchObject({ returnTo: "/en/saju/chart?x=1" });
  });
});

describe("a reading already held at the checkout (review B2)", () => {
  const held = (lots: NonNullable<AccountState["user"]>["unused"], opening: NonNullable<AccountState["user"]>["opening"] = []): AccountState => ({
    ...member,
    user: { ...member.user!, unused: lots, opening },
  });
  const viewWith = (openHref: string | null, product = TAROT) =>
    render(
      <EnCheckoutView
        product={product}
        returnTo="/en/tarot/new"
        openHref={openHref}
        copy={pay}
        errors={api}
        links={{ terms: "/en/terms", refund: "/en/refund", signIn: "/en/login", account: "/en/me" }}
        notify={null}
        navigate={vi.fn()}
      />,
    );

  it("says the buyer holds it unopened, with Open to its start page, before the consent and the pay button (which stay)", async () => {
    for (const account of [held([{ orderId: "o1", productId: "tarot" }]), held([], [{ productId: "tarot", currency: "paid", orderId: "o2" }])]) {
      setAccountForTests(account);
      api_({ "/api/pay/intl/status": open(true) });
      const { container } = viewWith("/en/tarot/new");
      const note = await screen.findByText(pay.checkout.held);
      const openLink = screen.getByRole("link", { name: pay.checkout.open });
      expect(openLink.getAttribute("href")).toBe("/en/tarot/new");
      const consent = screen.getByRole("checkbox", { name: pay.checkout.consent });
      expect(note.compareDocumentPosition(consent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(openLink.compareDocumentPosition(payButton()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(container.innerHTML.replace(/별손님/g, "")).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("says nothing for another product's lot, a gift being opened, the set without set lots, or no lot", async () => {
    const cases: Array<[AccountState, string | null, EnCheckoutViewProps["product"]]> = [
      [held([{ orderId: "o1", productId: "saju" }]), "/en/tarot/new", TAROT],
      [held([{ orderId: "o1", productId: "match" }, { orderId: "o2", productId: "newyear-2027" }]), null, SET],
      [held([], [{ productId: "tarot", currency: "gift", orderId: null }]), "/en/tarot/new", TAROT],
      [held([{ orderId: "o1", productId: "set-2027" }]), null, SET],
      [member, "/en/tarot/new", TAROT],
    ];
    for (const [account, openHref, product] of cases) {
      setAccountForTests(account);
      api_({ "/api/pay/intl/status": open(true) });
      viewWith(openHref, product);
      await waitFor(() => expect(payButton()).toBeTruthy());
      expect(screen.queryByText(pay.checkout.held), JSON.stringify(account.user?.unused)).toBeNull();
      expect(screen.queryByText(pay.checkout.setHeld)).toBeNull();
      expect(screen.queryByText(pay.orders.held)).toBeNull();
      expect(screen.queryByRole("link", { name: pay.checkout.open })).toBeNull();
      expect(screen.queryByRole("link", { name: pay.checkout.openAccount })).toBeNull();
      cleanup();
    }
  });

  it("a lot of this reading on hold (a payment under review): the on-hold line in place of the consent and the pay button, so it is not paid twice", async () => {
    const cases: Array<[AccountState, string | null, EnCheckoutViewProps["product"]]> = [
      [held([{ orderId: "o1", productId: "tarot", held: true }]), "/en/tarot/new", TAROT],
      [held([{ orderId: "o1", productId: "match", held: true, set: true }, { orderId: "o1", productId: "newyear-2027", held: true, set: true }]), null, SET],
    ];
    for (const [account, openHref, product] of cases) {
      setAccountForTests(account);
      api_({ "/api/pay/intl/status": open(true) });
      const { container } = viewWith(openHref, product);
      const line = await screen.findByText(pay.orders.held);
      expect(line.getAttribute("role")).toBe("status");
      expect(payButton()).toBeNull();
      expect(screen.queryByRole("checkbox", { name: pay.checkout.consent })).toBeNull();
      expect(screen.queryByText(pay.checkout.held)).toBeNull();
      expect(screen.queryByText(pay.checkout.setHeld)).toBeNull();
      expect(container.innerHTML.replace(/별손님/g, "")).not.toMatch(HANGUL);
      cleanup();
    }
  });

  it("a held lot beside a free lot of the same reading: Open, no on-hold line, the pay button stays", async () => {
    setAccountForTests(held([{ orderId: "o1", productId: "tarot", held: true }, { orderId: "o2", productId: "tarot" }]));
    api_({ "/api/pay/intl/status": open(true) });
    viewWith("/en/tarot/new");
    await screen.findByText(pay.checkout.held);
    expect(screen.getByRole("link", { name: pay.checkout.open }).getAttribute("href")).toBe("/en/tarot/new");
    expect(screen.queryByText(pay.orders.held)).toBeNull();
    expect(payButton()).toBeTruthy();
  });

  it("the set, with unused readings from a set order: the already-have notice linking to /en/me before the consent and the pay button", async () => {
    for (const lots of [
      [{ orderId: "o1", productId: "match", set: true as const }, { orderId: "o1", productId: "newyear-2027", set: true as const }],
      [{ orderId: "o1", productId: "newyear-2027", set: true as const }],
    ]) {
      setAccountForTests(held(lots));
      api_({ "/api/pay/intl/status": open(true) });
      const { container } = viewWith(null, SET);
      const note = await screen.findByText(pay.checkout.setHeld);
      const me = screen.getByRole("link", { name: pay.checkout.openAccount });
      expect(me.getAttribute("href")).toBe("/en/me");
      const consent = screen.getByRole("checkbox", { name: pay.checkout.consent });
      expect(note.compareDocumentPosition(consent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(me.compareDocumentPosition(payButton()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryByText(pay.checkout.held)).toBeNull();
      expect(screen.queryByText(pay.orders.held)).toBeNull();
      expectScopedLinks(container);
      cleanup();
    }
  });
});
