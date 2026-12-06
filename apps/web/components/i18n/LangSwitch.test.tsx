// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { switchPath } from "@/lib/i18n/paths";
import { EN_PATHS } from "@/lib/i18n/scope";
import { LangSwitch } from "./LangSwitch";

afterEach(cleanup);

/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

describe("the 한국어 link (plan 2026-12-02 Stage 1.4, R7)", () => {
  it("is a plain <a> to the same page in Korean, marked Korean: hreflang and lang", () => {
    for (const [path, korean] of [["/", "/"], ["/saju/new", "/saju/new"], ["/en/now", "/now"]] as const) {
      render(<LangSwitch barePath={path} className="x" />);
      const link = screen.getByRole("link", { name: "한국어" });
      expect([link.getAttribute("href"), link.getAttribute("hreflang"), link.getAttribute("lang"), link.className], path).toEqual([korean, "ko", "ko", "x"]);
      cleanup();
    }
  });

  it("is not next/link nor LocaleLink (a full page load, which crossing root layouts needs anyway), and a server component", () => {
    const source = readFileSync(join(WEB, "components/i18n/LangSwitch.tsx"), "utf8");
    expect(source).not.toMatch(/["']next\/link["']|LocaleLink/);
    expect(source).not.toMatch(/^\s*["']use client["']/);
  });

  it("never leads to a Korean 404: every English page's path exists in Korean (the app/(ko) directories)", () => {
    for (const path of EN_PATHS) {
      const korean = switchPath(path, "ko");
      // a ":name" segment (lib/i18n/scope.ts) is the page's [name] directory
      const dir = join(WEB, "app/(ko)", ...korean.split("/").filter(Boolean).map((segment) => segment.replace(/^:(\w+)$/, "[$1]")));
      expect(["tsx", "ts", "jsx", "js"].some((ext) => existsSync(join(dir, `page.${ext}`))), korean).toBe(true);
    }
  });
});
