// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { resetAccountForTests, setAccountForTests, type AccountUser } from "@/lib/account/client";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import { pickMessages } from "@/lib/i18n/translate";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnAccountView } from "./EnAccountView";

vi.mock("@/lib/reloadPage", () => ({ reloadPage: () => {} }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
});
afterEach(() => {
  cleanup();
  resetAccountForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  document.documentElement.lang = "";
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const NOW = Date.parse("2026-12-11T03:00:00Z");
const GOOGLE: AccountUser = { nickname: "별손님", gift: null, unused: [], opening: [], google: true };
const KOREAN_LINK = pay.deleteNotice.otherLocaleLink;

function view(user: AccountUser, navigate: (url: string) => void = () => {}) {
  setAccountForTests({ payments: true, login: true, owner: false, user });
  return render(
    <LocaleProvider locale="en" messages={pickMessages("en", ["account", "login"])}>
      <EnAccountView status={{}} deleteNotice={{ copy: pay.deleteNotice, products }} navigate={navigate} />
    </LocaleProvider>,
  );
}
const openSheet = () => {
  fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
  return screen.getByRole("region", { name: "Delete your account?" });
};
const confirmButton = (sheet: HTMLElement) => within(sheet).getByRole("button", { name: "Confirm with Google and delete" }) as HTMLButtonElement;

describe("deleting a Google account from the English screen (plan 2026-12-07 task 7.6)", () => {
  it("an unused dollar purchase: the sheet names it and its refund, and the account is deleted here", async () => {
    const navigate = vi.fn();
    vi.stubGlobal("fetch", async (url: string) => {
      if (url !== "/api/account/delete-intent") throw new TypeError(`unexpected fetch ${url}`);
      return Response.json({ url: "/api/auth/google/start?purpose=delete&intent=abc" });
    });
    const { container } = view(
      { ...GOOGLE, paymentRecords: true, unused: [{ orderId: "o_1", productId: "tarot", refundUntil: new Date(NOW).toISOString(), refundAmount: 399 }] },
      navigate,
    );
    expect(screen.queryByText("This account can be deleted on the Korean page.")).toBeNull();
    const sheet = openSheet();
    expect(within(sheet).getByRole("list", { name: pay.deleteNotice.refunds }).textContent).toBe("Tarot reading: $3.99");
    expect(within(sheet).getByText(pay.deleteNotice.records)).toBeTruthy();
    expect(confirmButton(sheet).disabled).toBe(false);
    fireEvent.click(confirmButton(sheet));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/api/auth/google/start?purpose=delete&intent=abc&returnTo=%2Fen%2Fme"));
    expect(container.textContent).not.toContain("별손님");
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("a set counts once, a part that refunds nothing says so", () => {
    view({
      ...GOOGLE,
      paymentRecords: true,
      unused: [
        { orderId: "o_set", productId: "newyear-2027", refundUntil: new Date(NOW).toISOString(), refundAmount: 1999, set: true },
        { orderId: "o_set", productId: "match", refundUntil: new Date(NOW).toISOString(), refundAmount: 1999, set: true },
        { orderId: "o_old", productId: "saju", refundable: false },
      ],
    });
    const sheet = openSheet();
    expect(within(within(sheet).getByRole("list")).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Your 2027: themes to watch + Compatibility: how you two work together: $19.99",
      "Four Pillars (Saju) reading: no refund",
    ]);
  });

  it("each order's refund in its own currency: a won order (Toss, task 10.1) in won, a dollar one (or one without a currency) in dollars", () => {
    view({
      ...GOOGLE,
      paymentRecords: true,
      unused: [
        { orderId: "o_krw", productId: "tarot", refundUntil: new Date(NOW).toISOString(), refundAmount: 2900, currencyCode: "KRW" },
        { orderId: "o_usd", productId: "saju", refundUntil: new Date(NOW).toISOString(), refundAmount: 999, currencyCode: "USD" },
        { orderId: "o_old", productId: "tarot-deep", refundUntil: new Date(NOW).toISOString(), refundAmount: 799 },
      ],
    });
    const sheet = openSheet();
    expect(within(within(sheet).getByRole("list")).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Tarot reading: ₩2,900",
      "Four Pillars (Saju) reading: $9.99",
      `${products["tarot-deep"].name}: $7.99`,
    ]);
    expect(sheet.textContent).not.toContain("$2,900");
    expect(sheet.textContent).not.toContain("$29.00");
  });

  it("an order held for the operator (a dispute, a refund under review): no refund amount, the on-hold line, as the deletion sets it aside", () => {
    view({
      ...GOOGLE,
      paymentRecords: true,
      unused: [
        { orderId: "o_held", productId: "tarot", refundUntil: new Date(NOW).toISOString(), refundAmount: 399, held: true },
        { orderId: "o_ok", productId: "saju", refundUntil: new Date(NOW).toISOString(), refundAmount: 999 },
      ],
    });
    const sheet = openSheet();
    expect(within(within(sheet).getByRole("list")).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Tarot reading: on hold. Not refunded while we look into this payment.",
      "Four Pillars (Saju) reading: $9.99",
    ]);
    expect(sheet.textContent).not.toContain("$3.99");
    expect(confirmButton(sheet).disabled).toBe(false);
  });

  it("an order whose refund is already under way: \"refund in progress\", never \"no refund\"", () => {
    view({
      ...GOOGLE,
      paymentRecords: true,
      unused: [
        { orderId: "o_refunding", productId: "tarot", refundable: false, noRefund: "refunding" },
        { orderId: "o_old", productId: "saju", refundable: false },
      ],
    });
    const sheet = openSheet();
    expect(within(within(sheet).getByRole("list")).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Tarot reading: refund in progress",
      "Four Pillars (Saju) reading: no refund",
    ]);
    expect(confirmButton(sheet).disabled).toBe(false);
  });

  it("an unused signup gift on the Korean site: the line that it is removed, with the Korean account page, records line or not", () => {
    for (const [user, withOrders] of [
      [{ ...GOOGLE, otherLocaleGift: true as const }, false],
      [{ ...GOOGLE, paymentRecords: true as const, otherLocaleRecords: true as const, otherLocaleGift: true as const }, true],
    ] as const) {
      const { container } = view(user);
      const sheet = openSheet();
      expect(sheet.textContent).toContain(pay.deleteNotice.otherLocaleGift);
      expect((sheet.textContent ?? "").includes(pay.deleteNotice.otherLocale)).toBe(withOrders);
      expect(within(sheet).getByRole("link", { name: KOREAN_LINK }).getAttribute("hreflang")).toBe("ko");
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("no Korean gift: the gift line never shows", () => {
    view({ ...GOOGLE, paymentRecords: true, otherLocaleRecords: true });
    expect(openSheet().textContent).not.toContain(pay.deleteNotice.otherLocaleGift);
  });

  it("English-only records: no line about the Korean site and no Korean link", () => {
    const { container } = view({ ...GOOGLE, paymentRecords: true });
    const sheet = openSheet();
    expect(within(sheet).getByText(pay.deleteNotice.records)).toBeTruthy();
    expect(container.textContent).not.toContain(pay.deleteNotice.otherLocale);
    expect(screen.queryByRole("link", { name: KOREAN_LINK })).toBeNull();
    expect(container.querySelector("[hreflang='ko']")).toBeNull();
  });

  it("records in both languages: the extra line and the Korean account page as the way out", () => {
    const { container } = view({ ...GOOGLE, paymentRecords: true, otherLocaleRecords: true });
    const sheet = openSheet();
    // Deletion refunds only what is unopened and inside its refund days, and sets some aside: never "unopened ones are refunded".
    expect(pay.deleteNotice.otherLocale).toBe(
      "Purchases made on the Korean site are closed with your account too. Unopened ones still within the refund period are refunded.",
    );
    expect(sheet.textContent).toContain(pay.deleteNotice.otherLocale);
    const exit = within(sheet).getByRole("link", { name: KOREAN_LINK });
    expect(exit.getAttribute("href")).toBe("/me");
    expect(exit.getAttribute("hreflang")).toBe("ko");
    expect(exit.hasAttribute("data-locale-exit")).toBe(true);
    expect(confirmButton(sheet).disabled).toBe(false);
    expectScopedLinks(container);
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("only Korean records: still deleted here, with the line and the link", () => {
    view({ ...GOOGLE, otherLocaleRecords: true });
    const sheet = openSheet();
    expect(sheet.textContent).toContain(pay.deleteNotice.otherLocale);
    expect(within(sheet).getByRole("link", { name: KOREAN_LINK })).toBeTruthy();
  });

  it("a reading being opened: delete waits, with the line saying why", () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      return Response.json({});
    });
    view({ ...GOOGLE, paymentRecords: true, opening: [{ productId: "tarot", currency: "paid", orderId: "o_1" }] });
    const sheet = openSheet();
    expect(within(sheet).getByRole("alert").textContent).toBe(pay.deleteNotice.opening);
    expect(confirmButton(sheet).disabled).toBe(true);
    fireEvent.click(confirmButton(sheet));
    expect(calls).toEqual([]);
  });

  it("a Google account with nothing bought: the sheet as before, no notice", () => {
    view(GOOGLE);
    const sheet = openSheet();
    expect(within(sheet).queryByRole("list")).toBeNull();
    expect(sheet.textContent).not.toContain(pay.deleteNotice.records);
  });

  it("a non-Google account (and the review account) keeps today's way out to the Korean page", () => {
    for (const user of [
      { nickname: "별", gift: null, unused: [], opening: [], paymentRecords: true as const },
      { ...GOOGLE, review: true as const },
    ]) {
      view(user);
      expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
      const exit = screen.getByRole("link", { name: "This account can be deleted on the Korean page." });
      expect(exit.getAttribute("hreflang")).toBe("ko");
      cleanup();
    }
  });

  it("an English page asks the account in English (/api/me?locale=en); any other page as before", async () => {
    const { refreshAccount } = await import("@/lib/account/client");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      return Response.json({ payments: true, login: true, owner: false, user: null });
    });
    document.documentElement.lang = "en";
    resetAccountForTests();
    await refreshAccount();
    document.documentElement.lang = "ko";
    resetAccountForTests();
    await refreshAccount();
    expect(asked).toEqual(["/api/me?locale=en", "/api/me"]);
  });
});
