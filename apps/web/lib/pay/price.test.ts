import { describe, expect, it } from "vitest";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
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
