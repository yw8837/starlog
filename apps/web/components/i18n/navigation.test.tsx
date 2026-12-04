// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/lib/i18n/locales";
import { LocaleProvider } from "./LocaleProvider";
import { useLocaleRouter } from "./navigation";

const router = { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const routerIn = (locale: Locale) =>
  renderHook(() => useLocaleRouter(), { wrapper: ({ children }: { children: ReactNode }) => <LocaleProvider locale={locale} messages={{}}>{children}</LocaleProvider> }).result.current;

describe("useLocaleRouter", () => {
  it("sends push, replace and prefetch through the English scope on an English page", () => {
    const nav = routerIn("en");
    nav.push("/login?next=%2Fen", { scroll: false });
    nav.replace("/account");
    nav.prefetch("/privacy");
    expect(router.push).toHaveBeenCalledWith("/en/login?next=%2Fen", { scroll: false });
    expect(router.replace).toHaveBeenCalledWith("/en/account", undefined);
    expect(router.prefetch).toHaveBeenCalledWith("/en/privacy", undefined);
  });

  it("throws for a page outside it, before the router moves", () => {
    const nav = routerIn("en");
    expect(() => nav.push("/today")).toThrow(/EN_PATHS/);
    expect(() => nav.replace("/guide/tarot")).toThrow(/EN_PATHS/);
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("hands Korean hrefs over unchanged, and keeps the router's other methods", () => {
    const nav = routerIn("ko");
    nav.push("/today");
    nav.back();
    expect(router.push).toHaveBeenCalledWith("/today", undefined);
    expect(router.back).toHaveBeenCalled();
  });
});
