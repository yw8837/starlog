// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests, setAccountForTests, type AccountState } from "@/lib/account/client";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { AccountLink } from "./AccountLink";

afterEach(() => {
  cleanup();
  resetAccountForTests();
  vi.unstubAllGlobals();
});

/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
const LABELS = { signIn: "Sign in", account: "Account" };
const visitor = (login: boolean): AccountState => ({ payments: login, login, owner: false, user: null });
const member: AccountState = { payments: true, login: true, owner: false, user: { nickname: "별손님", gift: null, unused: [], opening: [], google: true } };

describe("AccountLink, the English header's account island (plan 2026-12-02 Stage 1.6)", () => {
  it("offers Sign in to a visitor who can sign in, coming back to the page it is on", () => {
    setAccountForTests(visitor(true));
    for (const [path, href] of [
      ["/", "/en/login?next=%2Fen"],
      ["/me", "/en/login?next=%2Fen%2Fme"],
    ] as const) {
      const { container } = render(<AccountLink path={path} labels={LABELS} />);
      expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href"), path).toBe(href);
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("leads a signed-in visitor to /en/me, never showing the account's nickname", () => {
    setAccountForTests(member);
    const { container } = render(<AccountLink path="/" labels={LABELS} className="pill" />);
    const link = screen.getByRole("link", { name: "Account" });
    expect([link.getAttribute("href"), link.className]).toEqual(["/en/me", "pill"]);
    expect(container.textContent).toBe("Account");
    expectScopedLinks(container);
  });

  it("shows nothing while the account is unknown (loading or /api/me failed) or signing in is closed to this visitor", () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    for (const state of [undefined, null, visitor(false)]) {
      setAccountForTests(state);
      const { container } = render(<AccountLink path="/" labels={LABELS} />);
      expect(container.innerHTML, String(state && "closed")).toBe("");
      cleanup();
    }
  });

  it("is a client component that holds no copy of its own (the header hands it the English labels)", () => {
    const source = readFileSync(join(WEB, "components/i18n/AccountLink.tsx"), "utf8");
    expect(source).toMatch(/^"use client";/);
    expect(source).not.toMatch(/[가-힣]|"Sign in"|"Account"/);
  });
});
