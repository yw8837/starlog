// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Outside a request, the real connection() throws; the page only uses it to stay off the build.
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));

const { default: EnReviewLoginPage, generateMetadata } = await import("./review/page");
const { EnReviewLoginForm } = await import("./review/EnReviewLoginForm");
const { default: copy } = await import("@/lib/i18n/messages/en/reviewLogin.json");

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en"));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function fill(id: string, password: string) {
  fireEvent.change(screen.getByLabelText("ID"), { target: { value: id } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("/en/login/review, its styles (review S4)", () => {
  /** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
  const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
  const read = (path: string) => readFileSync(join(WEB, path), "utf8");
  /** A stylesheet's rules: everything after its opening comment. */
  const rules = (css: string) => css.slice(css.indexOf("*/") + 2);

  it("imports no Korean module of the review form: its own copy of those rules, the same bytes; the login panel's shared one stays", () => {
    const form = read("app/(intl)/en/login/review/EnReviewLoginForm.tsx");
    expect(form).not.toMatch(/\(ko\)\/login\/review\//);
    expect(form).toContain('from "./EnReviewLoginForm.module.css"');
    // the English sign-in page already loads this one (GoogleFirstPanel.tsx)
    expect(form).toContain('from "../../../../(ko)/login/LoginPanel.module.css"');
    expect(read("app/(intl)/en/login/GoogleFirstPanel.tsx")).toContain('(ko)/login/LoginPanel.module.css"');
    expect(rules(read("app/(intl)/en/login/review/EnReviewLoginForm.module.css"))).toBe(rules(read("app/(ko)/login/review/ReviewLoginForm.module.css")));
  });
});

describe("/en/login/review, the page", () => {
  it("is not found unless REVIEW_LOGIN_ID and a 20+ character REVIEW_LOGIN_PASSWORD are set and sales are open to someone", async () => {
    vi.stubEnv("REVIEW_LOGIN_ID", "card-review");
    vi.stubEnv("STARLOG_PAYMENTS", "owner");
    vi.stubEnv("REVIEW_LOGIN_PASSWORD", "nineteen-characters");
    await expect(EnReviewLoginPage()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    vi.stubEnv("REVIEW_LOGIN_PASSWORD", "twenty-characters-ok");
    await expect(EnReviewLoginPage()).resolves.toBeTruthy();
    for (const mode of ["off", "", "paused"]) {
      vi.stubEnv("STARLOG_PAYMENTS", mode);
      await expect(EnReviewLoginPage()).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    }
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    await expect(EnReviewLoginPage()).resolves.toBeTruthy();
  });

  it("is kept out of search results", async () => {
    expect((await generateMetadata()).robots).toMatchObject({ index: false, follow: false });
  });
});

describe("EnReviewLoginForm", () => {
  it("a right code: posts the ID and password in the body only, then goes to the English home", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ ok: true });
    });
    const navigate = vi.fn();
    const { container } = render(<EnReviewLoginForm copy={copy} navigate={navigate} />);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect((screen.getByLabelText("Password") as HTMLInputElement).type).toBe("password");
    fill("card-review", "secret words");
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en"));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/auth/review");
    expect(calls[0]!.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ id: "card-review", password: "secret words" });
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("a wrong code: says so in English from the code, never the server's Korean message, and stays", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ code: "BAD_TOKEN", message: "아이디 또는 비밀번호가 맞지 않아요." }, { status: 400 }));
    const navigate = vi.fn();
    const { container } = render(<EnReviewLoginForm copy={copy} navigate={navigate} />);
    fill("card-review", "wrong");
    expect((await screen.findByRole("alert")).textContent).toBe("That ID or password doesn't match.");
    expect(navigate).not.toHaveBeenCalled();
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("too many tries, any other refusal and a dead network each say an English line, with no Hangul", async () => {
    for (const [answer, line] of [
      [Response.json({ code: "RATE_LIMIT", message: "로그인 시도가 많았어요. 15분 뒤에 다시 시도해 주세요." }, { status: 429 }), copy.tooMany],
      [Response.json({ code: "PAY_UNAVAILABLE", message: "지금은 안 돼요" }, { status: 503 }), copy.failed],
      [new Response("Not found", { status: 404 }), copy.failed],
    ] as const) {
      vi.stubGlobal("fetch", async () => answer);
      const { container } = render(<EnReviewLoginForm copy={copy} navigate={vi.fn()} />);
      fill("card-review", "x");
      expect((await screen.findByRole("alert")).textContent).toBe(line);
      expect(container.textContent).not.toMatch(HANGUL);
      cleanup();
    }
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    render(<EnReviewLoginForm copy={copy} navigate={vi.fn()} />);
    fill("card-review", "x");
    expect((await screen.findByRole("alert")).textContent).toBe(copy.network);
  });

  it("asks for both before sending anything", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<EnReviewLoginForm copy={copy} navigate={vi.fn()} />);
    fill("card-review", "");
    expect(screen.getByRole("alert").textContent).toBe("Please enter your ID and password.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
