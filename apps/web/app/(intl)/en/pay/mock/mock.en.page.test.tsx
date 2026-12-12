// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "@/lib/i18n/messages/en/api.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import { inScope } from "@/lib/i18n/scope";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnMockPay } from "./EnMockPay";
import EnMockPayPage from "./page";

/** connection() needs Next's request scope, which a test has not: it resolves here. */
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const HANGUL = /\p{Script=Hangul}/u;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  vi.stubEnv("STARLOG_PAY", "mock");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const page = (query: Record<string, string>) => EnMockPayPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as PageProps<"/en/pay/mock">);

describe("/en/pay/mock, the local test payment page (plan 2026-12-07 task 7.3)", () => {
  it("is the English 404 without the mock provider, and on a production build even with it", async () => {
    for (const value of [undefined, "", "toss"]) {
      vi.stubEnv("STARLOG_PAY", value);
      await expect(page({ session: "cks_mock_1" }), String(value)).rejects.toHaveProperty("digest", NOT_FOUND);
    }
    vi.stubEnv("STARLOG_PAY", "mock");
    vi.stubEnv("NODE_ENV", "production");
    await expect(page({ session: "cks_mock_1" })).rejects.toHaveProperty("digest", NOT_FOUND);
  });

  it("with the mock provider: two buttons, Pay and Cancel, in English, linking nowhere outside the scope", async () => {
    const { container } = render(await page({ session: "cks_mock_7" }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(pay.mock.title);
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Pay", "Cancel"]);
    expect(container.innerHTML).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("a missing or foreign session: no buttons, a line saying the link is incomplete", async () => {
    for (const session of ["", "cks_live_1", "cks_mock_x"]) {
      render(await page({ session }));
      expect(screen.queryAllByRole("button"), session).toEqual([]);
      expect(screen.getByRole("alert").textContent, session).toBe(pay.mock.missing);
      cleanup();
    }
  });

  it("each button posts its action for the session and follows the answer", async () => {
    for (const [name, action, to] of [
      ["Pay", "pay", "/en/pay/success?order=ord_1"],
      ["Cancel", "cancel", "/en/pay/fail?order=ord_1"],
    ] as const) {
      const calls: unknown[] = [];
      vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
        calls.push([url, JSON.parse(String(init?.body))]);
        return Response.json({ redirectUrl: to });
      });
      const navigate = vi.fn();
      render(<EnMockPay session="cks_mock_7" copy={pay} errors={api} navigate={navigate} />);
      fireEvent.click(screen.getByRole("button", { name }));
      await waitFor(() => expect(navigate, action).toHaveBeenCalledWith(to));
      expect(calls).toEqual([["/api/pay/dodo/mock", { session: "cks_mock_7", action }]]);
      cleanup();
    }
  });

  it("a 5xx says the default line, not the reading's UPSTREAM line", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ message: "오류" }, { status: 500 }));
    const navigate = vi.fn();
    render(<EnMockPay session="cks_mock_7" copy={pay} errors={api} navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Pay" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(api.default));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("is in no build's scope: no English page may link it", () => {
    for (const value of [undefined, "1"]) {
      vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", value);
      expect(inScope("en", "/pay/mock"), String(value)).toBe(false);
    }
  });
});
