// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { resetAccountForTests, setAccountForTests, type AccountState, type AccountUser } from "@/lib/account/client";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import { EN_PATHS } from "@/lib/i18n/scope";
import { pickMessages } from "@/lib/i18n/translate";
import { NOT_FOUND_METADATA } from "@/lib/seoMeta";
import { CHAPTERS_KEY } from "@/lib/storage/chapters";
import { DAILY_KEY } from "@/lib/storage/daily";
import { MATCH_SEALS_KEY } from "@/lib/storage/matchSeals";
import { forgetAccountOnDevice } from "@/lib/storage/sync";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnAccountView, type EnAccountStatus } from "./EnAccountView";
import EnMePage, { generateMetadata } from "./page";

/** The page reloads after a sign-out, counted. */
const device = vi.hoisted(() => ({ reloads: 0 }));
vi.mock("@/lib/reloadPage", () => ({
  reloadPage: () => {
    device.reloads += 1;
  },
}));

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

beforeEach(() => {
  device.reloads = 0;
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
});
afterEach(() => {
  cleanup();
  resetAccountForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

/** A Google account as /api/me gives it: the nickname is the Korean 별손님, which an English screen never shows. */
const GOOGLE: AccountUser = { nickname: "별손님", gift: null, unused: [], opening: [], google: true };
const signedIn = (user: AccountUser = GOOGLE): AccountState => ({ payments: true, login: true, owner: false, user });
const visitor = (login: boolean): AccountState => ({ payments: login, login, owner: false, user: null });

const view = (status: EnAccountStatus = {}, navigate: (url: string) => void = () => {}) =>
  render(
    <LocaleProvider locale="en" messages={pickMessages("en", ["account", "login"])}>
      <EnAccountView status={status} deleteNotice={{ copy: pay.deleteNotice, products }} navigate={navigate} />
    </LocaleProvider>,
  );
const page = (query: Record<string, string> = {}) => EnMePage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as PageProps<"/en/me">);
const said = () => screen.getByRole("status").textContent;

/** fetch answering each path from `answers` (path → Response), and the calls made. */
function api(answers: Record<string, () => Response>) {
  const calls: Array<[string, string]> = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push([url, init?.method ?? "GET"]);
    const answer = answers[url];
    if (!answer) throw new TypeError(`unexpected fetch ${url}`);
    return answer();
  });
  return calls;
}

describe("/en/me, the English account page (plan 2026-12-02 Stage 1.6)", () => {
  it("is an English page in the scope, on the Korean account screen's path (/me, R7)", () => {
    expect(EN_PATHS).toContain("/me");
  });

  it("has an English title and stays out of search", async () => {
    expect(await generateMetadata()).toEqual({ title: "Your account · Starlog", robots: { index: false, follow: false } });
  });

  it("is a 404 with the not-found title in a build that does not route English", async () => {
    build(undefined, undefined);
    const outcome = await page().then(
      () => "rendered",
      (error: unknown) => (error as { digest?: unknown }).digest,
    );
    expect(outcome).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await generateMetadata()).toEqual(NOT_FOUND_METADATA);
  });

  it("shows a Google account its provider, Sign out and Delete account, and never the account's (Korean) nickname", () => {
    setAccountForTests(signedIn());
    const { container } = view();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your account");
    expect(screen.getByText("Signed in with Google")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Sign out", "Delete account"]);
    expect(container.textContent).not.toContain("별손님");
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("names no provider for another account (never Kakao) and leaves its deletion to the Korean page", () => {
    for (const user of [
      { nickname: "별", gift: null, unused: [], opening: [] },
      { nickname: "심사", gift: null, unused: [], opening: [], review: true as const },
    ]) {
      setAccountForTests(signedIn(user));
      const { container } = view();
      expect(screen.getByText("You're signed in")).toBeTruthy();
      expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Sign out"]);
      expect(screen.getByText("This account can be deleted on the Korean page.")).toBeTruthy();
      expect(container.textContent).not.toMatch(/kakao|카카오/i);
      cleanup();
    }
  });

  it("deletes a Google account holding a purchase, a reading being opened, an unused gift or any payment record here too, its English notice first (plan 2026-12-07 task 7.6; EnAccountView.delete.test.tsx)", () => {
    for (const user of [
      { ...GOOGLE, unused: [{ orderId: "order-1", productId: "saju" }] },
      { ...GOOGLE, opening: [{ productId: "saju", currency: "paid" as const, orderId: "order-1" }] },
      { ...GOOGLE, gift: { status: "unused" as const, until: null } },
      { ...GOOGLE, paymentRecords: true as const },
    ]) {
      setAccountForTests(signedIn(user));
      view();
      expect(screen.getByRole("button", { name: "Delete account" })).toBeTruthy();
      expect(screen.queryByText("This account can be deleted on the Korean page.")).toBeNull();
      cleanup();
    }
  });

  it("links the Korean account page as the way out where the deletion is left to it, a non-Google or the review account (hrefLang ko, data-locale-exit, a full page load)", () => {
    for (const user of [{ nickname: "별", gift: null, unused: [], opening: [] }, { ...GOOGLE, review: true as const }]) {
      setAccountForTests(signedIn(user));
      const { container } = view();
      const exit = screen.getByRole("link", { name: "This account can be deleted on the Korean page." });
      expect(exit.getAttribute("href")).toBe("/me");
      expect(exit.getAttribute("hreflang")).toBe("ko");
      expect(exit.hasAttribute("data-locale-exit")).toBe(true);
      expectScopedLinks(container);
      cleanup();
    }
    setAccountForTests(signedIn());
    view();
    expect(screen.queryByRole("link", { name: "This account can be deleted on the Korean page." })).toBeNull();
  });

  it("offers a visitor Sign in, back to this page, while signing in is open; else says they're not signed in and that signing in isn't available", () => {
    setAccountForTests(visitor(true));
    const { container } = view();
    expect(screen.getByText("You're not signed in")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/en/login?next=%2Fen%2Fme");
    expect(screen.queryByText("Signing in isn't available right now. Please try again in a moment.")).toBeNull();
    expectScopedLinks(container);
    cleanup();
    setAccountForTests(visitor(false));
    view();
    expect(screen.getByText("You're not signed in")).toBeTruthy();
    expect(screen.getByText("Signing in isn't available right now. Please try again in a moment.")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says it could not load the account when /api/me failed, and asks again on Try again", async () => {
    setAccountForTests(null);
    const calls = api({ "/api/me": () => Response.json(visitor(true)) });
    view();
    expect(screen.getByText("We couldn't load your account")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText("You're not signed in")).toBeTruthy());
    expect(calls).toEqual([["/api/me", "GET"]]);
  });

  it("signs out through the existing API and loads the page again", async () => {
    setAccountForTests(signedIn());
    const calls = api({ "/api/auth/logout": () => Response.json({ ok: true }), "/api/me": () => Response.json(visitor(true)) });
    view();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(device.reloads).toBe(1));
    expect(calls.map(([url, method]) => `${method} ${url}`)).toEqual(["POST /api/auth/logout", "GET /api/me"]);
  });

  describe("the account's readings on this device (review HIGH: the Korean screen takes them off, lib/storage/sync.ts forgetAccountOnDevice)", () => {
    const SERVER_ID = "abcdefghij0123456789";
    const SEALED_ID = "klmnopqrst0123456789";
    /** A 궁합's chapter token as the server signs it: its payload carries the partner's seal (lib/storage/matchSeals.ts), live 10 more days. */
    const SEALED_TOKEN = `${Buffer.from(JSON.stringify({ ctx: { kind: "match", partner: { sealed: "SEALED-PARTNER" } }, exp: Date.now() + 10 * 24 * 60 * 60 * 1000 })).toString("base64url")}.sig`;
    /** The Korean account sync's two marks (lib/storage/move.ts, lib/storage/sync.ts SYNCED_KEY), seeded as a used device has them. */
    const MOVE_KEY = "starlog.move";
    const SEEDED_MOVE = JSON.stringify({ kept: [], later: ["device-only"] });
    const SYNCED_KEY = "starlog.account-synced";
    const SEEDED_SYNC = "1764800000000";
    /**
     * This device: a reading opened here without the account, two of the account's (one a 궁합 with its seal), today's card,
     * the saju profile, a move offer put off (starlog.move) and this tab's last account sync (sessionStorage).
     */
    function seedDevice() {
      localStorage.clear();
      sessionStorage.clear();
      sessionStorage.setItem(SYNCED_KEY, SEEDED_SYNC);
      localStorage.setItem(MOVE_KEY, SEEDED_MOVE);
      const base = { kind: "tarot", question: "q", conditions: [], note: "", cards: [], reading: {}, chapterToken: "t", createdAt: 1, turns: [], followUpsLeft: 3 };
      localStorage.setItem(
        CHAPTERS_KEY,
        JSON.stringify({
          v: 1,
          chapters: [
            { ...base, id: "device-only" },
            { ...base, id: SERVER_ID, serverId: SERVER_ID },
            { ...base, kind: "match", id: SEALED_ID, serverId: SEALED_ID, chapterToken: SEALED_TOKEN },
          ],
        }),
      );
      localStorage.setItem(DAILY_KEY, JSON.stringify({ day: "2026-12-04", account: "marker" }));
      localStorage.setItem("starlog.saju-profile", JSON.stringify({ kept: true }));
    }
    const stored = () => Object.fromEntries(Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)]));
    const sessionStored = () => Object.fromEntries(Object.keys(sessionStorage).sort().map((key) => [key, sessionStorage.getItem(key)]));
    /** What the Korean screen leaves on the seeded device (localStorage, sessionStorage) after a sign-out, or after the account's deletion. */
    function koreanKeeps(accountDeleted: boolean) {
      seedDevice();
      forgetAccountOnDevice({ accountDeleted });
      const kept = { local: stored(), session: sessionStored() };
      seedDevice();
      return kept;
    }
    /**
     * The two known differences, and only those: the Korean screen forgets its account sync's marks (the put-off move offers
     * and the tab's last sync); this page, which has no account sync, leaves both as they were.
     */
    function expectKoreanBarSyncMarks(korean: ReturnType<typeof koreanKeeps>) {
      expect(JSON.parse(korean.local[MOVE_KEY] ?? "null")).toEqual({ kept: [], later: [] });
      expect(korean.session).toEqual({});
      expect(stored()).toEqual({ ...korean.local, [MOVE_KEY]: SEEDED_MOVE });
      expect(sessionStored()).toEqual({ [SYNCED_KEY]: SEEDED_SYNC });
    }

    it("takes them and today's card off on sign-out, leaving what the Korean screen leaves but for its account sync's two marks, which stay (starlog.move, the tab's starlog.account-synced)", async () => {
      const korean = koreanKeeps(false);
      expect(korean.local[CHAPTERS_KEY]).toContain("device-only");
      expect(korean.local[CHAPTERS_KEY]).not.toContain(SERVER_ID);
      expect(korean.local).not.toHaveProperty(DAILY_KEY);
      expect(korean.local[MATCH_SEALS_KEY]).toContain("SEALED-PARTNER");
      setAccountForTests(signedIn());
      api({ "/api/auth/logout": () => Response.json({ ok: true }), "/api/me": () => Response.json(visitor(true)) });
      view();
      fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
      await waitFor(() => expect(device.reloads).toBe(1));
      expectKoreanBarSyncMarks(korean);
    });

    it("takes them, today's card and the seals off when the deletion comes back (?account=deleted), as the Korean screen does but for its account sync's two marks, which stay", () => {
      const korean = koreanKeeps(true);
      expect(korean.local[CHAPTERS_KEY]).toContain("device-only");
      expect(korean.local[CHAPTERS_KEY]).not.toContain(SERVER_ID);
      expect(korean.local).not.toHaveProperty(DAILY_KEY);
      expect(korean.local).not.toHaveProperty(MATCH_SEALS_KEY);
      setAccountForTests(visitor(true));
      view({ account: "deleted" });
      expectKoreanBarSyncMarks(korean);
    });

    it("leaves them on ?account=deleted while the account is signed in (a crafted link) or not known, and takes them off once /api/me says signed out (review round 2)", async () => {
      seedDevice();
      const before = stored();
      for (const state of [signedIn(), signedIn({ nickname: "별", gift: null, unused: [], opening: [] }), null]) {
        setAccountForTests(state);
        view({ account: "deleted" });
        expect(stored(), JSON.stringify(state)).toEqual(before);
        cleanup();
      }
      resetAccountForTests();
      const korean = koreanKeeps(true);
      let answer: (response: Response) => void = () => {};
      vi.stubGlobal("fetch", (url: string) => (url === "/api/me" ? new Promise<Response>((resolve) => (answer = resolve)) : Promise.reject(new TypeError(`unexpected fetch ${url}`))));
      view({ account: "deleted" });
      expect(stored()).toEqual(before);
      answer(Response.json(visitor(true)));
      await waitFor(() => expectKoreanBarSyncMarks(korean));
    });

    it("leaves them while signing out fails", async () => {
      seedDevice();
      const before = stored();
      setAccountForTests(signedIn());
      api({ "/api/auth/logout": () => Response.json({ code: "UPSTREAM" }, { status: 500 }), "/api/me": () => Response.json(signedIn()) });
      view();
      fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
      await waitFor(() => expect(said()).toBe("We couldn't sign you out. Please try again."));
      expect(stored()).toEqual(before);
    });
  });

  it("says so in English when signing out fails, and stays", async () => {
    setAccountForTests(signedIn());
    api({ "/api/auth/logout": () => Response.json({ code: "UPSTREAM", message: "로그아웃 실패" }, { status: 500 }), "/api/me": () => Response.json(signedIn()) });
    view();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(said()).toBe("We couldn't sign you out. Please try again."));
    expect(device.reloads).toBe(0);
  });

  it("deletes through the existing API after a confirmation, the Google re-check coming back to /en/me (returnTo)", async () => {
    setAccountForTests(signedIn());
    const calls = api({ "/api/account/delete-intent": () => Response.json({ url: "/api/auth/google/start?purpose=delete&intent=abc.def_1" }) });
    const navigate = vi.fn();
    view({}, navigate);
    expect(screen.queryByRole("region", { name: "Delete your account?" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    const sheet = screen.getByRole("region", { name: "Delete your account?" });
    expect(within(sheet).getByRole("heading", { name: "Delete your account?" })).toBeTruthy();
    expect(within(sheet).getByText("The readings kept in your account are erased.")).toBeTruthy();
    expect(calls).toEqual([]);
    fireEvent.click(within(sheet).getByRole("button", { name: "Confirm with Google and delete" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/api/auth/google/start?purpose=delete&intent=abc.def_1&returnTo=%2Fen%2Fme"));
    expect(calls).toEqual([["/api/account/delete-intent", "POST"]]);
  });

  it("says a refused deletion start in English from its code, never the server's text", async () => {
    for (const [status, code, line] of [
      [429, "RATE_LIMIT", "Too many requests just now. Please try again in a minute."],
      [401, "LOGIN_REQUIRED", "You're no longer signed in. Please sign in again."],
      [500, "UPSTREAM", "Deleting your account isn't available right now. Please try again in a moment."],
    ] as const) {
      setAccountForTests(signedIn());
      api({ "/api/account/delete-intent": () => Response.json({ code, message: "요청이 많아요" }, { status }) });
      const navigate = vi.fn();
      const { container } = view({}, navigate);
      fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
      fireEvent.click(within(screen.getByRole("region", { name: "Delete your account?" })).getByRole("button", { name: "Confirm with Google and delete" }));
      await waitFor(() => expect(said(), code).toBe(line));
      expect(navigate).not.toHaveBeenCalled();
      expect(outsideKorean(container)).not.toMatch(HANGUL);
      cleanup();
    }
  });

  it("asks /api/me again after LOGIN_REQUIRED, so the signed-out box takes the place of Sign out and Delete account (review round 2)", async () => {
    setAccountForTests(signedIn());
    const calls = api({
      "/api/account/delete-intent": () => Response.json({ code: "LOGIN_REQUIRED", message: "로그인이 필요해요" }, { status: 401 }),
      "/api/me": () => Response.json(visitor(true)),
    });
    view();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.click(within(screen.getByRole("region", { name: "Delete your account?" })).getByRole("button", { name: "Confirm with Google and delete" }));
    await waitFor(() => expect(screen.getByText("You're not signed in")).toBeTruthy());
    expect(said()).toBe("You're no longer signed in. Please sign in again.");
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
    expect(calls).toEqual([
      ["/api/account/delete-intent", "POST"],
      ["/api/me", "GET"],
    ]);
  });

  it("says what a sign-in or a deletion brought back (?login=, ?delete=, ?account=), in English", () => {
    for (const [status, line] of [
      [{ account: "deleted" }, "Your account has been deleted. Thank you for being with us."],
      [{ delete: "failed" }, "We couldn't finish deleting your account. Please try again."],
      [{ delete: "mismatch" }, "That's not the account you're signed in with. Please try again with the same account."],
      [{ delete: "refund-failed" }, "We stopped deleting your account because a refund couldn't be finished. Please contact us."],
      [{ delete: "pending" }, "A payment or refund is still being processed. Please try again in about 10 minutes."],
      [{ delete: "in-use" }, "A reading is being opened right now. Please try again once it's done."],
      [{ delete: "cancel" }, "You cancelled deleting your account."],
      [{ delete: "unavailable" }, "Deleting your account isn't available right now. Please try again in a moment."],
      [{ delete: "in-app" }, "Please delete your account in a browser such as Safari or Chrome, not in an app's built-in browser."],
      [{ delete: "something-else" }, "We couldn't finish deleting your account. Please try again."],
      [{ login: "cancel" }, "You cancelled signing in."],
      [{ login: "ok" }, ""],
      [{ login: "something-else" }, ""],
      [{}, ""],
    ] as ReadonlyArray<readonly [EnAccountStatus, string]>) {
      setAccountForTests(visitor(true));
      const { container } = view(status);
      expect(said(), JSON.stringify(status)).toBe(line);
      expect(outsideKorean(container)).not.toMatch(HANGUL);
      cleanup();
    }
  });

  it("has the English tab bar and footer, no Hangul outside the parts marked Korean and only links in the English scope, in every state", async () => {
    for (const state of [visitor(true), visitor(false), signedIn(), signedIn({ nickname: "별", gift: null, unused: [], opening: [] }), null]) {
      setAccountForTests(state);
      const { container } = render(await page({ login: "cancel" }));
      expect(screen.getByRole("banner")).toBeTruthy();
      expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe("/me");
      expect(outsideKorean(container), JSON.stringify(state)).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();
    }
  });
});
