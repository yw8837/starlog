import { describe, expect, it } from "vitest";
import { formatMoney } from "./money";

describe("formatMoney, the one money format of the English screens (design 3.2)", () => {
  it("reads the amount in its currency's smallest unit: cents for dollars, won for won", () => {
    expect(formatMoney(399, "USD", "en")).toBe("$3.99");
    expect(formatMoney(1999, "USD", "en")).toBe("$19.99");
    expect(formatMoney(2900, "KRW", "en")).toBe("₩2,900");
  });
});
