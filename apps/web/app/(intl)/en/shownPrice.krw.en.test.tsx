// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EnLock } from "@/components/pay/EnLock";
import { resetAccountForTests, setAccountForTests } from "@/lib/account/client";
import { formatMessage } from "@/lib/i18n/format";
import pay from "@/lib/i18n/messages/en/pay.json";
import premium from "@/lib/i18n/messages/en/premium.json";
import products from "@/lib/i18n/messages/en/products.json";
import { formatMoney } from "@/lib/i18n/money";
import { INTL_KRW } from "@/lib/intlShownPrice";
import EnHome from "./page";
import NewYearLanding from "./premium/newyear-2027/page";
import DeepTarotLanding from "./premium/deep-tarot/page";
import EnPricingPage from "./pricing/page";
import EnTarotResultPage from "./tarot/result/page";

/**
 * Design B6 (plan 2026-12-07 task 10.1): in a build for Toss (NEXT_PUBLIC_INTL_PRICE_CURRENCY=KRW, which next.config.ts bakes
 * from the build's STARLOG_INTL_PROVIDER=toss; review S2) every English price is the Korean price in won, ₩ only, and no dollar
 * anywhere: the home's product row, /en/pricing (with "Charged in Korean won."), the locks, the premium landings (the set's
 * saving the real won difference) and the tarot result's buy line. Otherwise (unset or USD) the same screens keep their dollars,
 * and the runtime STARLOG_INTL_PROVIDER alone changes nothing a page shows.
 */

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});
/** The landing's form has its own tests (premium/premium.en.page.test.tsx): here only the props the landing hands it. */
vi.mock("./premium/EnPremiumStart", () => ({ EnPremiumStart: () => null }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "");
  vi.stubEnv("NEXT_PUBLIC_EN_SALES", "1");
  // no account answer: no request to /api/me from jsdom
  setAccountForTests(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  resetAccountForTests();
});

const krw = (amount: number) => formatMoney(amount, "KRW", "en");
const IDS = ["tarot", "saju", "tarot-deep", "match", "newyear-2027", "set-2027"] as const;
const DOLLAR = /\$|\bUSD\b/;

/** The props of the first element in a page's tree (as the page returns it, not rendered) that has `key`. */
function propsWith(node: unknown, key: string): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = propsWith(child, key);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  const props = node.props as Record<string, unknown>;
  return key in props ? props : propsWith(props.children, key);
}

describe("English prices in won while Toss takes English payments (design B6)", () => {
  it("/en/pricing: every reading at its won price, the won line, no dollar; without Toss the dollars and no won line", async () => {
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
    render(await EnPricingPage());
    const rows = within(screen.getByRole("list", { name: "Readings and prices" })).getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector(":scope > p:last-of-type")?.textContent)).toEqual(IDS.map((id) => krw(INTL_KRW[id])));
    const main = screen.getByRole("main").textContent ?? "";
    expect(main).toContain(pay.checkout.chargedInWon);
    expect(main).not.toMatch(DOLLAR);
    cleanup();

    for (const built of [undefined, "USD"]) {
      vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", built);
      render(await EnPricingPage());
      const text = screen.getByRole("main").textContent ?? "";
      expect(text, String(built)).toContain("$3.99");
      expect(text, String(built)).not.toContain(pay.checkout.chargedInWon);
      expect(text, String(built)).not.toContain("₩");
      cleanup();
    }
  });

  it("the runtime secret alone changes no shown price: STARLOG_INTL_PROVIDER=toss in a dollar build still shows dollars (review S2)", async () => {
    vi.stubEnv("STARLOG_INTL_PROVIDER", "toss");
    render(await EnPricingPage());
    expect(screen.getByRole("main").textContent).toContain("$3.99");
    expect(screen.getByRole("main").textContent).not.toContain("₩");
  });

  it("the home's product row: each reading at its won price, no dollar", () => {
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
    render(<EnHome />);
    const row = screen.getByRole("list", { name: "Readings and prices" });
    const texts = within(row).getAllByRole("link").map((a) => a.textContent ?? "");
    expect(texts).toHaveLength(IDS.length);
    IDS.forEach((id, i) => expect(texts[i], id).toContain(krw(INTL_KRW[id])));
    expect(row.textContent).not.toMatch(DOLLAR);
  });

  it("a lock: the reading's won price, no dollar; without Toss its dollar price", () => {
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
    const { container } = render(<EnLock spot="chart" path="/saju/chart" />);
    const lock = container.querySelector("[data-en-lock]") as HTMLElement;
    expect(lock.textContent).toContain(krw(INTL_KRW.saju));
    expect(lock.textContent).not.toMatch(DOLLAR);
    cleanup();

    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "");
    const again = render(<EnLock spot="chart" path="/saju/chart" />);
    expect(again.container.querySelector("[data-en-lock]")?.textContent).toContain("$9.99");
  });

  it("the premium landings: the price in won, and the set at its won price saving the real won difference", async () => {
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
    const page = await NewYearLanding();
    const also = propsWith(page, "also")?.also as { label: string } | undefined;
    const saving = INTL_KRW["newyear-2027"] + INTL_KRW.match - INTL_KRW["set-2027"];
    expect(saving).toBeGreaterThan(0);
    expect(also?.label).toBe(formatMessage(premium.form.set, { name: products["set-2027"].name, price: krw(INTL_KRW["set-2027"]), saving: krw(saving) }, "en"));
    expect(also?.label).not.toMatch(DOLLAR);
    const { container } = render(page);
    expect(container.textContent).toContain(krw(INTL_KRW["newyear-2027"]));
    expect(container.textContent).not.toMatch(DOLLAR);
    cleanup();

    const deep = render(await DeepTarotLanding());
    expect(deep.container.textContent).toContain(krw(INTL_KRW["tarot-deep"]));
    expect(deep.container.textContent).not.toMatch(DOLLAR);
    cleanup();

    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", undefined);
    const dollars = propsWith(await NewYearLanding(), "also")?.also as { label: string } | undefined;
    expect(dollars?.label).toBe("Or get both together: 2027 + Compatibility set, $19.99 (save $2.99)");
  });

  it("the tarot result's buy line is priced in won; without Toss in dollars", async () => {
    const priceOf = async () =>
      propsWith(await EnTarotResultPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) } as never), "autoUnlock")?.price;
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
    expect(await priceOf()).toBe(krw(INTL_KRW.tarot));
    vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "USD");
    expect(await priceOf()).toBe("$3.99");
  });
});
