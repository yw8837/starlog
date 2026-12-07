// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import notify from "@/lib/i18n/messages/en/notify.json";
import { enTurnstileToken, resetEnTurnstile } from "./turnstile.en";

const HANGUL = /\p{Script=Hangul}/u;
/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
const NOTE = "A note for the test.";

type Options = Record<string, (...args: unknown[]) => unknown> & { sitekey?: unknown };

/** window.turnstile as the script defines it; `options()` is what the widget was rendered with. */
function fakeTurnstile() {
  let options: Options | null = null;
  const api = {
    render: vi.fn((_container: HTMLElement, rendered: Options) => {
      options = rendered;
      return "widget-1";
    }),
    execute: vi.fn(),
    reset: vi.fn(),
  };
  window.turnstile = api;
  return { api, options: () => options! };
}

afterEach(() => {
  resetEnTurnstile();
  delete window.turnstile;
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("enTurnstileToken (the English pages' copy of lib/reading/turnstile.ts, plan 2026-12-07 review fix)", () => {
  it("renders one interaction-only widget that runs only when asked, a fresh challenge per request, reset after each", async () => {
    const { api, options } = fakeTurnstile();
    const first = enTurnstileToken("site-key-1", NOTE);
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(1));
    expect(api.render).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ sitekey: "site-key-1", appearance: "interaction-only", execution: "execute" }));
    options().callback!("token-1");
    expect(await first).toBe("token-1");
    expect(api.reset).toHaveBeenCalledWith("widget-1");
    const second = enTurnstileToken("site-key-1", NOTE);
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
    options().callback!("token-2");
    expect(await second).toBe("token-2");
    expect(api.render).toHaveBeenCalledTimes(1);
  });

  it("resolves null, never hangs, on a failed, unsupported or timed-out challenge", async () => {
    const { api, options } = fakeTurnstile();
    for (const [i, callback] of ["error-callback", "unsupported-callback", "timeout-callback"].entries()) {
      const pending = enTurnstileToken("site-key-1", NOTE);
      await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(i + 1));
      options()[callback]!("300030");
      expect(await pending, callback).toBeNull();
    }
  });

  it("shows the caller's note while a person has to take part, and clears it after", async () => {
    const { api, options } = fakeTurnstile();
    const pending = enTurnstileToken("site-key-1", NOTE);
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(1));
    const status = document.querySelector('[role="status"]')!;
    expect(status.textContent).toBe("");
    options()["before-interactive-callback"]!();
    expect(status.textContent).toBe(NOTE);
    options()["after-interactive-callback"]!();
    expect(status.textContent).toBe("");
    options().callback!("token-1");
    await pending;
  });

  it("gives the notify form's note in English: messages/en/notify.json botCheckNote has no Hangul and is what the widget shows", async () => {
    expect(notify.botCheckNote).toMatch(/\w/);
    expect(notify.botCheckNote).not.toMatch(HANGUL);
    const { api, options } = fakeTurnstile();
    const pending = enTurnstileToken("site-key-1", notify.botCheckNote);
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(1));
    options()["before-interactive-callback"]!();
    const status = document.querySelector('[role="status"]')!;
    expect(status.textContent).toBe(notify.botCheckNote);
    expect(document.body.textContent).not.toMatch(HANGUL);
    options().callback!("token-1");
    await pending;
  });

  it("holds no Korean of its own and never reaches the Korean module, which Korean screens share and which stays as it is", () => {
    const source = readFileSync(join(WEB, "lib/reading/turnstile.en.ts"), "utf8");
    expect(source).not.toMatch(HANGUL);
    expect(source).not.toMatch(/from\s+["']\.\/turnstile["']/);
    expect(source).not.toMatch(/reading\/turnstile["']/);
  });
});
