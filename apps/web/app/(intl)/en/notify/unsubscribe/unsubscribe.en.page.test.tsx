// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gaLocation } from "@/lib/analytics";
import notify from "@/lib/i18n/messages/en/notify.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnUnsubscribePage, { generateMetadata } from "./page";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

/** The two locale flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

const TOKEN = "abcDEF0123456789_-xyz";
const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
  // The notify form and the commerce pages off: the link in a sent email works whatever the build.
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(answer(200, { ok: true }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const HANGUL = /\p{Script=Hangul}/u;
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
const HERE = join(WEB, "app/(intl)/en/notify/unsubscribe");

/** The page at /en/notify/unsubscribe with `search`, as the mail's link opens it, after its effects ran. */
async function open(search: string) {
  window.history.replaceState(null, "", `/en/notify/unsubscribe${search}`);
  const view = render(EnUnsubscribePage());
  await act(async () => {});
  return view;
}

const button = () => screen.getByRole("button", { name: notify.unsubscribe.button });

describe("/en/notify/unsubscribe (plan 2026-12-07 task 1.3b)", () => {
  it("is the English 404 in a build that does not route English", () => {
    build(undefined, undefined);
    let thrown: unknown;
    try {
      EnUnsubscribePage();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toHaveProperty("digest", NOT_FOUND);
  });

  it("renders with NEXT_PUBLIC_EN_NOTIFY and the commerce pages off: an address once given can always be taken off", async () => {
    await open(`?t=${TOKEN}`);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(notify.unsubscribe.title);
    expect(screen.getByText(notify.unsubscribe.lead)).toBeTruthy();
    expect(button().hasAttribute("disabled")).toBe(false);
  });

  it("sends nothing when it opens: a mail scanner that fetches the link takes no one off", async () => {
    await open(`?t=${TOKEN}`);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the token once, only when the button is pressed, and then shows the neutral line", async () => {
    await open(`?t=${TOKEN}`);
    await act(async () => {
      fireEvent.click(button());
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/notify/unsubscribe");
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("same-origin");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
    expect((await screen.findByRole("status")).textContent).toBe(notify.unsubscribe.done);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("words the result so it never tells whether the address was on the list (the server answers the same either way)", () => {
    expect(notify.unsubscribe.done).toMatch(/^Done\. If this address was on our list, /);
  });

  it("presses once at a time: a second press while the first is out sends nothing more", async () => {
    let release: (response: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (release = resolve)));
    await open(`?t=${TOKEN}`);
    await act(async () => {
      fireEvent.click(button());
    });
    fireEvent.click(screen.getByRole("button"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => release(answer(200, { ok: true })));
    expect((await screen.findByRole("status")).textContent).toBe(notify.unsubscribe.done);
  });

  it("without a token, or with one cut short, says the link is incomplete and the button stays off", async () => {
    for (const search of ["", "?t=", "?t=abc", "?x=1", `?t=${TOKEN}%20x`]) {
      await open(search);
      expect(screen.getByText(notify.unsubscribe.incomplete), search).toBeTruthy();
      expect(button().hasAttribute("disabled"), search).toBe(true);
      fireEvent.click(button());
      expect(fetchMock, search).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it("on a refusal or no answer, says so by its code (messages/en/api.json) and lets the button try again", async () => {
    for (const [reply, line] of [
      [answer(429, { code: "RATE_LIMIT", message: "x" }), "RATE_LIMIT"],
      [answer(503, { code: "PAY_UNAVAILABLE" }), "PAY_UNAVAILABLE"],
      [new Response("Not found", { status: 404 }), "default"],
      [null, "default"],
    ] as const) {
      fetchMock.mockReset();
      if (reply) fetchMock.mockResolvedValueOnce(reply);
      else fetchMock.mockRejectedValueOnce(new TypeError("offline"));
      await open(`?t=${TOKEN}`);
      await act(async () => {
        fireEvent.click(button());
      });
      const api = (await import("@/lib/i18n/messages/en/api.json")).default as unknown as Record<string, string>;
      expect((await screen.findByRole("alert")).textContent, line).toBe(api[line]);
      expect(button().hasAttribute("disabled"), line).toBe(false);
      cleanup();
    }
  });

  it("is noindex, sends no referrer (the token is in the address), and has its own title", async () => {
    const metadata = await generateMetadata();
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
    expect(metadata.title).toBe(`${notify.unsubscribe.title} · Starlog`);
  });

  it("holds no Hangul and no link to the Korean side (no Korean page exists), and links only to English pages of the site", async () => {
    const { container } = await open(`?t=${TOKEN}`);
    expect(container.innerHTML).not.toMatch(HANGUL);
    expect(container.querySelector('a[hreflang="ko"]')).toBeNull();
    for (const link of container.querySelectorAll("a")) expect(link.getAttribute("href") ?? "", link.outerHTML).toMatch(/^\/en(?:\/|$)/);
    expectScopedLinks(container);
  });

  it("never gives GA the token: the page view's address keeps the path and drops ?t= (lib/analytics.ts gaLocation)", () => {
    const href = `https://starlog.yeolmaeapps.kr/en/notify/unsubscribe?t=${TOKEN}&utm_source=mail`;
    expect(gaLocation(href)).toBe("https://starlog.yeolmaeapps.kr/en/notify/unsubscribe?utm_source=mail");
    expect(gaLocation(href)).not.toContain(TOKEN);
  });

  it("is a server page whose island imports no English catalog, no Turnstile and no console", () => {
    const page = readFileSync(join(HERE, "page.tsx"), "utf8");
    expect(page).not.toMatch(/^["']use client["']/);
    const island = readFileSync(join(HERE, "UnsubscribeButton.tsx"), "utf8");
    expect(island).toMatch(/^["']use client["'];/);
    expect(island).not.toMatch(/^import(?!\s+type)[^;]*messages\/en\//m);
    expect(island).not.toMatch(/turnstile/i);
    expect(island).not.toMatch(/\bconsole\./);
  });
});
