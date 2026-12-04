// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TabBar, type TabId } from "./TabBar";

/**
 * The Korean tab bar byte for byte, as Korean pages render it (plan 2026-12-02 Stage 1.3, golden first): recorded against
 * the code before the English tab bar existed, and never re-recorded. On each host, each active tab (and none), one
 * origin and split hosts, and the desktop-only header.
 */
const ACTIVE: ReadonlyArray<TabId | undefined> = [undefined, "home", "story", "guide", "faq", "me", "guide-tarot", "guide-saju", "guide-about", "app"];

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

function html(node: ReactElement): string {
  const out = render(node).container.innerHTML;
  cleanup();
  return out;
}

describe("the Korean TabBar (golden)", () => {
  for (const host of ["app", "guide", "either"] as const) {
    it(`is unchanged on the ${host} host`, async () => {
      const parts: string[] = [];
      for (const split of ["", "1"]) {
        vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", split);
        for (const active of ACTIVE) parts.push(`<!-- split=${split || "0"} active=${active ?? "none"} -->\n${html(<TabBar host={host} active={active} />)}`);
        parts.push(`<!-- split=${split || "0"} only=desktop -->\n${html(<TabBar host={host} only="desktop" />)}`);
      }
      await expect(`${parts.join("\n")}\n`).toMatchFileSnapshot(`./__goldens__/TabBar.${host}.ko.html`);
    });
  }
});
