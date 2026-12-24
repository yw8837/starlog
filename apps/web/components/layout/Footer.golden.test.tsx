// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { Footer } from "./Footer";

/**
 * The Korean footer byte for byte, as Korean pages render it (plan 2026-12-02 Stage 1.3, golden first): recorded against
 * the code before the English footer existed, and never re-recorded (2026-12-24: 문의 and 사업자정보 확인 put in by hand, those
 * two links only, on the app's footer). Each host, one origin and split hosts; the
 * 프리미엄 풀이 island as the server renders it (its status not answered yet: fetch never settles, and nothing leaves).
 */
beforeEach(() => vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {}))));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetPremiumStatusForTests();
});

describe("the Korean Footer (golden)", () => {
  it("is unchanged on every host", async () => {
    const parts: string[] = [];
    for (const split of ["", "1"]) {
      vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", split);
      for (const host of ["app", "guide", "either"] as const) {
        parts.push(`<!-- split=${split || "0"} host=${host} -->\n${render(<Footer host={host} />).container.innerHTML}`);
        cleanup();
      }
    }
    await expect(`${parts.join("\n")}\n`).toMatchFileSnapshot("./__goldens__/Footer.ko.html");
  });
});
