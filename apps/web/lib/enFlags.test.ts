import { afterEach, describe, expect, it, vi } from "vitest";
import { enCommercePages, enNotify, enSales } from "./enFlags";

const FLAGS = [
  ["NEXT_PUBLIC_EN_COMMERCE_PAGES", enCommercePages],
  ["NEXT_PUBLIC_EN_NOTIFY", enNotify],
  ["NEXT_PUBLIC_EN_SALES", enSales],
] as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the English build flags (design 10)", () => {
  for (const [name, flag] of FLAGS) {
    it(`${name}: off unless it is "1"`, () => {
      vi.stubEnv(name, "");
      expect(flag()).toBe(false);
      for (const value of ["0", "true", "on", "yes", " 1", "11"]) {
        vi.stubEnv(name, value);
        expect(flag(), value).toBe(false);
      }
      vi.stubEnv(name, "1");
      expect(flag()).toBe(true);
    });
  }

  it("reads each flag on its own", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "");
    vi.stubEnv("NEXT_PUBLIC_EN_SALES", "");
    expect([enCommercePages(), enNotify(), enSales()]).toEqual([true, false, false]);
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    vi.stubEnv("NEXT_PUBLIC_EN_SALES", "1");
    expect([enCommercePages(), enNotify(), enSales()]).toEqual([false, false, true]);
  });
});
