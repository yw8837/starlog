// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import type { Locale } from "@/lib/i18n/locales";
import { EN_PATHS } from "@/lib/i18n/scope";
import { pickMessages } from "@/lib/i18n/translate";
import { NOT_FOUND_METADATA } from "@/lib/seoMeta";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { GoogleFirstPanel } from "./GoogleFirstPanel";
import EnLoginPage, { generateMetadata } from "./page";

/** Paths a test adds to the English scope, as Stage 1.7 will (/terms and /privacy are not English pages yet). */
const scope = vi.hoisted(() => ({ more: [] as string[] }));
vi.mock("@/lib/i18n/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n/scope")>();
  const { localizeHref } = await import("@/lib/i18n/paths");
  const added = (locale: Locale, path: string) => locale === "en" && scope.more.includes(path);
  return {
    ...actual,
    inScope: (locale: Locale, path: string) => actual.inScope(locale, path) || added(locale, path),
    hrefIn: (locale: Locale, href: string) => (added(locale, href.split(/[?#]/)[0] ?? "") ? localizeHref(locale, href) : actual.hrefIn(locale, href)),
  };
});

/** next/link, tagged: jsdom renders it as the same <a> a plain link is (and lets the click through), so a test tells them apart by the tag. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

/** connection() needs Next's request scope, which a test has not: it resolves here, and counts its calls. */
const request = vi.hoisted(() => ({ connections: 0 }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {
    request.connections += 1;
  },
}));

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

beforeEach(() => {
  scope.more = [];
  request.connections = 0;
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const GOOGLE_START = "/api/auth/google/start?returnTo=%2Fen&age=signed-token";
const english = (node: ReactElement) => render(<LocaleProvider locale="en" messages={pickMessages("en", ["login"])}>{node}</LocaleProvider>);

/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

describe("GoogleFirstPanel, the English sign-in (plan 2026-12-02 Stage 1.6)", () => {
  it("offers Google only (the standard G mark), no Kakao, under one English heading", () => {
    english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sign in with Google");
    // the one way to sign in is Google; the rabbit is a picture here, not a button (its tap line is Korean: review M1)
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Continue with Google"]);
    expect(screen.getByRole("button", { name: "Continue with Google" }).querySelector("svg[aria-hidden='true']")?.querySelectorAll("path[fill]")).toHaveLength(4);
    expect(document.body.textContent).not.toMatch(/kakao/i);
  });

  it("shows no Hangul after a tap on the rabbit or on any button (review M1: the rabbit's tap bubble was Korean)", () => {
    const { container } = english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
    fireEvent.click(screen.getByLabelText("Sajuju, the white rabbit librarian"));
    for (const button of screen.getAllByRole("button")) fireEvent.click(button);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("goes to Google only after the 14+ box, through the server's age check, coming back to `next`", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ url: GOOGLE_START });
    });
    const navigate = vi.fn();
    english(<GoogleFirstPanel next="/en" status={null} navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(calls).toEqual([]);
    expect(screen.getByRole("alert").textContent).toBe("Please confirm that you're 14 or older first");
    fireEvent.click(screen.getByRole("checkbox", { name: "I'm 14 or older" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(GOOGLE_START));
    expect(calls.map((c) => [c.url, c.init?.method, JSON.parse(String(c.init?.body))])).toEqual([["/api/auth/age", "POST", { ageConfirmed: true, returnTo: "/en", provider: "google" }]]);
  });

  it("says what happened in English, from the ?login= flag or a refused check, and never shows server text", async () => {
    for (const [flag, line] of [
      ["cancel", "You cancelled signing in."],
      ["failed", "We couldn't sign you in. Please try again."],
      ["closed", "New accounts can't be made right now."],
      ["unavailable", "Signing in isn't available right now. Please try again in a moment."],
      ["busy", "Too many requests just now. Please try again in a minute."],
      ["in-app", "Google sign-in doesn't work in an app's built-in browser. Open this page in Safari or Chrome."],
    ] as const) {
      english(<GoogleFirstPanel next="/en" status={flag} navigate={() => {}} />);
      expect(screen.getByRole("status").textContent, flag).toBe(line);
      cleanup();
    }
    for (const flag of ["ok", "something-else", null]) {
      english(<GoogleFirstPanel next="/en" status={flag} navigate={() => {}} />);
      expect(screen.getByRole("status").textContent, String(flag)).toBe("");
      cleanup();
    }
    vi.stubGlobal("fetch", async () => Response.json({ code: "RATE_LIMIT", message: "요청이 많아요" }, { status: 429 }));
    const { container } = english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "I'm 14 or older" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Too many requests just now. Please try again in a minute."));
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("asks a visitor in an app's browser to open the page in Safari or Chrome, with no Kakao way round", () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0" });
    english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
    expect(screen.getByText("Google sign-in doesn't work in an app's built-in browser. Open this page in Safari or Chrome.")).toBeTruthy();
    cleanup();
    vi.unstubAllGlobals();
    english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
    expect(screen.queryByText(/built-in browser/)).toBeNull();
  });

  it("links the Terms and the Privacy Policy to the Korean originals, a full page load marked as a way out, until their English pages are in the scope (Stage 1.7; review M3)", () => {
    const consent = () => screen.getByText((_, el) => el?.tagName === "P" && /^By continuing, you agree to the Terms and the Privacy Policy\.$/.test(el.textContent ?? ""));
    english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
    const exits = [...consent().querySelectorAll("a")];
    expect(exits.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("hreflang"), a.hasAttribute("data-locale-exit"), a.getAttribute("lang")])).toEqual([
      ["Terms", "/terms", "ko", true, null],
      ["Privacy Policy", "/privacy", "ko", true, null],
    ]);
    // plain <a>s, not next/link: a full document load, as another root layout needs
    expect(exits.map((a) => a.hasAttribute("data-next-link"))).toEqual([false, false]);
    cleanup();
    scope.more = ["/terms", "/privacy"];
    english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
    expect([...consent().querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), a.hasAttribute("data-next-link")])).toEqual([
      ["Terms", "/en/terms", true],
      ["Privacy Policy", "/en/privacy", true],
    ]);
  });

  it("has no Hangul outside the parts marked Korean and only links in the English scope, its way back included", () => {
    for (const more of [[], ["/terms", "/privacy"]]) {
      scope.more = more;
      const { container } = english(<GoogleFirstPanel next="/en" status={null} navigate={() => {}} />);
      expect(screen.getByRole("link", { name: "Back" }).getAttribute("href")).toBe("/en");
      expect(outsideKorean(container), more.join()).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();
    }
  });
});

/** What a page or its generateMetadata ends in: rendered, or the digest of what it threw (notFound() gives a 404's). */
const outcome = (run: () => Promise<unknown>) => run().then(() => "rendered", (error: unknown) => (error as { digest?: unknown } | null)?.digest);
const page = (query: Record<string, string> = {}) => EnLoginPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as PageProps<"/en/login">);

describe("/en/login (plan 2026-12-02 Stage 1.6)", () => {
  it("is an English page in the scope", () => {
    expect(EN_PATHS).toContain("/login");
  });

  it("is a 404 while payments are off, as the Korean /login is, read at request time (connection())", async () => {
    for (const off of [undefined, "off", "nonsense"]) {
      vi.stubEnv("STARLOG_PAYMENTS", off);
      request.connections = 0;
      expect(await outcome(page), String(off)).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
      expect(request.connections, String(off)).toBe(1);
    }
  });

  it("shows the English panel while payments are owner, on or paused, coming back to an English page in the scope only", async () => {
    for (const mode of ["owner", "on", "paused"]) {
      vi.stubEnv("STARLOG_PAYMENTS", mode);
      for (const [next, back] of [
        [undefined, "/en"],
        ["/en", "/en"],
        ["/today", "/en"],
        ["/en/today", "/en"],
        ["/en/login", "/en"],
        ["//example.com", "/en"],
      ] as const) {
        render(await page(next ? { next, login: "cancel" } : { login: "cancel" }));
        expect(screen.getByRole("link", { name: "Back" }).getAttribute("href"), `${mode} ${next}`).toBe(back);
        expect(screen.getByRole("status").textContent).toBe("You cancelled signing in.");
        cleanup();
      }
    }
  });

  it("comes back to the English account page, /en/me, now that it is in the scope (its query kept)", async () => {
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    for (const next of ["/en/me", "/en/me?delete=cancel"]) {
      render(await page({ next }));
      expect(screen.getByRole("link", { name: "Back" }).getAttribute("href"), next).toBe(next);
      cleanup();
    }
  });

  it("shows the in-app line the Google start now sends an English visitor back with (?login=in-app, review M2), once", async () => {
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0" });
    render(await page({ next: "/en", login: "in-app" }));
    const line = "Google sign-in doesn't work in an app's built-in browser. Open this page in Safari or Chrome.";
    expect(screen.getByRole("status").textContent).toBe(line);
    // the live region and the visible note; the in-app hint below the button is not said a second time
    expect(screen.getAllByText(line)).toHaveLength(2);
  });

  it("has an English title and stays out of search", async () => {
    expect(await generateMetadata()).toEqual({ title: "Sign in · Starlog", robots: { index: false, follow: false } });
  });

  it("is a 404 with the not-found title in a build that does not route English, whatever the payments mode", async () => {
    build(undefined, undefined);
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    expect(await outcome(page)).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(request.connections).toBe(0);
    expect(await generateMetadata()).toEqual(NOT_FOUND_METADATA);
  });
});
