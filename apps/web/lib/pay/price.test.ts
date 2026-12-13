import { describe, expect, it, vi } from "vitest";
import { INTL_USD_CENTS, intlPriceCurrencyFor } from "@/lib/intlPrice";
import { INTL_KRW, shownAmount, shownCurrency, shownPrice } from "@/lib/intlShownPrice";
import { PRODUCTS, productById, type ProductId } from "./catalog";
import { priceFor, unitPrice } from "./price";

/** The dollar prices decided for the English launch (design 3.1), in cents. */
const USD_CENTS: Readonly<Record<ProductId, number>> = { tarot: 399, saju: 999, "tarot-deep": 799, match: 999, "newyear-2027": 1299, "set-2027": 1999 };
const IDS = Object.keys(USD_CENTS) as ProductId[];

describe("prices by market (design 3.2)", () => {
  it("has one dollar price per catalog product, and no other", () => {
    expect(Object.keys(INTL_USD_CENTS).sort()).toEqual(PRODUCTS.map((product) => product.id).sort());
    expect(INTL_USD_CENTS).toEqual(USD_CENTS);
  });

  it("repeats the Korean price table in won for the English pages exactly (task 10.1): what Toss charges is what they show", () => {
    expect(Object.keys(INTL_KRW).sort()).toEqual(PRODUCTS.map((product) => product.id).sort());
    for (const id of IDS) expect(INTL_KRW[id], id).toBe(productById(id)!.krw);
    for (const id of IDS) expect(INTL_KRW[id], id).toBe(priceFor(id, "intl", "toss")!.amount);
  });

  it("shows English prices in the build's currency (review S2): won only in a build for Toss, dollars otherwise (design B6)", () => {
    for (const value of [undefined, "", "dodo", "DODO", "stripe"]) {
      const env = { STARLOG_INTL_PROVIDER: value } as unknown as NodeJS.ProcessEnv;
      expect(intlPriceCurrencyFor(env), String(value)).toBe("USD");
    }
    for (const value of ["toss", " Toss "]) expect(intlPriceCurrencyFor({ STARLOG_INTL_PROVIDER: value } as unknown as NodeJS.ProcessEnv), value).toBe("KRW");
    try {
      // the build's NEXT_PUBLIC_INTL_PRICE_CURRENCY (next.config.ts): unset, or anything but KRW, is dollars, as before
      for (const value of [undefined, "", "USD", "krw"]) {
        vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", value);
        expect(shownCurrency(), String(value)).toBe("USD");
        expect(shownAmount("tarot")).toBe(399);
        expect(shownPrice("tarot")).toBe("$3.99");
      }
      // the runtime secret alone never changes what a page shows
      vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", undefined);
      vi.stubEnv("STARLOG_INTL_PROVIDER", "toss");
      expect(shownPrice("tarot")).toBe("$3.99");
      vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
      vi.stubEnv("STARLOG_INTL_PROVIDER", "dodo");
      expect(shownCurrency()).toBe("KRW");
      expect(shownAmount("tarot")).toBe(productById("tarot")!.krw);
      expect(shownPrice("set-2027")).toBe(`₩${productById("set-2027")!.krw.toLocaleString("en-US")}`);
      expect(shownPrice("tarot", "USD")).toBe("$3.99");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("sells the set for 299 cents less than its readings bought one by one", () => {
    const parts = productById("set-2027")!.includes!.reduce((sum, id) => sum + INTL_USD_CENTS[id], 0);
    expect(parts - INTL_USD_CENTS["set-2027"]).toBe(299);
  });

  for (const id of IDS) {
    it(`prices ${id}: Korea in won through Toss, abroad in cents through Dodo, in won through Toss, or not at all`, () => {
      const krw = productById(id)!.krw;
      expect(priceFor(id, "kr", null)).toEqual({ amount: krw, currencyCode: "KRW", provider: "toss" });
      expect(priceFor(id, "kr", "dodo")).toEqual({ amount: krw, currencyCode: "KRW", provider: "toss" });
      expect(priceFor(id, "intl", "dodo")).toEqual({ amount: USD_CENTS[id], currencyCode: "USD", provider: "dodo" });
      expect(priceFor(id, "intl", "toss")).toEqual({ amount: krw, currencyCode: "KRW", provider: "toss" });
      expect(priceFor(id, "intl", null)).toBeNull();
    });
  }

  it("gives one reading's single price in either currency, for refund maths", () => {
    expect(unitPrice("newyear-2027", "USD")).toBe(1299);
    expect(unitPrice("newyear-2027", "KRW")).toBe(productById("newyear-2027")!.krw);
    expect(unitPrice("match", "USD")).toBe(999);
    expect([unitPrice("nope", "USD"), unitPrice("nope", "KRW"), unitPrice("toString", "USD"), unitPrice("constructor", "KRW")]).toEqual([undefined, undefined, undefined, undefined]);
  });
});
