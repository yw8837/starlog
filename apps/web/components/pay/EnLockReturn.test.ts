// @vitest-environment jsdom
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { LOCK_RETURN_TO, LOCK_SPOTS } from "./EnLock";

/**
 * Where a purchase from each English lock comes back to (plan 2026-12-07 task 8.7): the page that starts the reading it sold,
 * an English page in the scope whenever the lock links the checkout (sales need the commerce pages, components/pay/EnLock.tsx).
 */

const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

afterEach(() => vi.unstubAllEnvs());

describe("LOCK_RETURN_TO", () => {
  it("sends the saju locks to the saju start, the now card to the tarot builder and the birth card's 2027 to its landing", () => {
    expect(LOCK_RETURN_TO).toEqual({ chart: "/saju/reading", grade: "/saju/reading?from=grade", now: "/tarot/new", birthCard: "/premium/newyear-2027" });
    expect(Object.keys(LOCK_RETURN_TO).sort()).toEqual(Object.keys(LOCK_SPOTS).sort());
  });

  it("each is an English page, in the scope with the commerce pages on", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    for (const path of new Set(Object.values(LOCK_RETURN_TO))) {
      expect(existsSync(join(WEB, "app/(intl)/en", ...path.split("?")[0]!.split("/").filter(Boolean), "page.tsx")), path).toBe(true);
      expect(inScope("en", path.split("?")[0]!), path).toBe(true);
      expect(hrefIn("en", path), path).toBe(`/en${path}`);
    }
  });
});
