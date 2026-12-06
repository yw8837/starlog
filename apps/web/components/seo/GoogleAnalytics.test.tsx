// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { Fragment, createElement, useLayoutEffect } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GA_MEASUREMENT_ID, gaScriptSrc } from "@/lib/analytics";

const nav = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));
vi.mock("next/script", async () => {
  const { createElement } = await import("react");
  return { default: ({ src, strategy }: { src: string; strategy: string }) => createElement("script", { "data-src": src, "data-strategy": strategy }) };
});

/** The GA revision (lib/legal.ts GA_REVISION_DATE) and the second before it, in KST. */
const IN_FORCE = Date.parse("2026-10-30T00:00:00+09:00");
const BEFORE = IN_FORCE - 1000;
const KEY = "starlog.analytics.consent";
const DISABLE = "ga-disable-G-8X11ZGFZKY";
const ORIGIN = window.location.origin;
const flags = window as unknown as Record<string, unknown>;

// Fresh modules each time: the consent store keeps the last choice in memory for a page load.
let GoogleAnalytics: typeof import("./GoogleAnalytics").GoogleAnalytics;
let chooseAnalytics: typeof import("@/lib/analyticsConsent").chooseAnalytics;

beforeEach(async () => {
  vi.resetModules();
  ({ GoogleAnalytics } = await import("./GoogleAnalytics"));
  ({ chooseAnalytics } = await import("@/lib/analyticsConsent"));
  nav.pathname = "/";
  window.history.replaceState(null, "", "/");
  document.title = "스타로그";
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  document.body.querySelectorAll("title").forEach((title) => title.remove());
  delete window.dataLayer;
  delete window.gtag;
  delete flags[DISABLE];
});

const at = (time: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(time);
};
const stored = (choice: "granted" | "denied") => window.localStorage.setItem(KEY, JSON.stringify({ choice, at: "2026-10-30T00:00:00.000Z" }));
const calls = () => (window.dataLayer ?? []).map((args) => [...(args as IArguments)]);
const pageViews = () => calls().filter((args) => args[0] === "event" && args[1] === "page_view");
const go = (path: string, title: string) => {
  window.history.pushState(null, "", path);
  nav.pathname = new URL(path, ORIGIN).pathname;
  document.title = title;
};
const flush = () => act(async () => {});

describe("GoogleAnalytics: only for visitors who allowed it, only once the GA revision is in force (browser's clock)", () => {
  it("uses the 스타로그 property's measurement ID", () => {
    expect(GA_MEASUREMENT_ID).toBe("G-8X11ZGFZKY");
    expect(gaScriptSrc(GA_MEASUREMENT_ID)).toBe("https://www.googletagmanager.com/gtag/js?id=G-8X11ZGFZKY");
  });

  it("renders nothing and queues nothing: before 2026-10-30 even when allowed, from it with no choice or 거부, and with an empty ID", async () => {
    for (const [time, choice, id] of [
      [BEFORE, "granted", undefined],
      [IN_FORCE, null, undefined],
      [IN_FORCE, "denied", undefined],
      [IN_FORCE, "granted", ""],
    ] as const) {
      at(time);
      window.localStorage.clear();
      if (choice) stored(choice);
      const { container } = render(createElement(GoogleAnalytics, id === undefined ? {} : { id }));
      await flush();
      expect(container.innerHTML, `${time} ${choice} ${id}`).toBe("");
      expect(window.dataLayer).toBeUndefined();
      expect(window.gtag).toBeUndefined();
      cleanup();
    }
  });

  it("allowed: gtag.js after hydration, then set (redacted fields) → config (no page_view of its own, signals off) → one page_view with the same fields", async () => {
    at(IN_FORCE);
    stored("granted");
    go("/s/abc123?x=1#top", "친구가 뽑은 카드 · 바보 · 스타로그");
    const { container } = render(createElement(GoogleAnalytics));
    await flush();
    const script = container.querySelector("script");
    expect(script?.getAttribute("data-src")).toBe("https://www.googletagmanager.com/gtag/js?id=G-8X11ZGFZKY");
    expect(script?.getAttribute("data-strategy")).toBe("afterInteractive");
    const fields = { page_location: `${ORIGIN}/s/`, page_title: "공유된 풀이 · 스타로그" };
    expect(calls().map((args) => args[0])).toEqual(["js", "set", "config", "event"]);
    expect(calls().slice(1)).toEqual([
      ["set", fields],
      ["config", "G-8X11ZGFZKY", { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false }],
      ["event", "page_view", fields],
    ]);
    expect(flags[DISABLE]).toBe(false);
  });

  it("one page_view per pathname: none again on a re-render, a hash or a title change (the PDF's), a new one on navigation with the page before as referrer", async () => {
    at(IN_FORCE);
    stored("granted");
    go("/tarot/new?utm_source=threads&fbclid=1", "타로 · 스타로그");
    const { rerender } = render(createElement(GoogleAnalytics));
    await flush();
    expect(pageViews()).toHaveLength(1);
    rerender(createElement(GoogleAnalytics));
    window.history.replaceState(null, "", "/tarot/new?utm_source=threads&fbclid=1#cards");
    document.title = "스타로그-타로-2026-10-30";
    rerender(createElement(GoogleAnalytics));
    await flush();
    expect(pageViews()).toHaveLength(1);
    go("/chapter/8f2c1d", "스타로그-타로-2026-10-30");
    rerender(createElement(GoogleAnalytics));
    await flush();
    const fields = { page_location: `${ORIGIN}/chapter/`, page_title: "내 기록 · 스타로그", page_referrer: `${ORIGIN}/tarot/new?utm_source=threads` };
    expect(calls().slice(-2)).toEqual([
      ["set", fields],
      ["event", "page_view", fields],
    ]);
    expect(calls().filter((args) => args[0] === "config")).toHaveLength(1);
  });

  it("reacts to the choice without a reload: 허용 starts it on this page, 거부 stops it (flag, no more page_views), 허용 again resumes with one config", async () => {
    at(IN_FORCE);
    const { container, rerender } = render(createElement(GoogleAnalytics));
    await flush();
    expect(container.innerHTML).toBe("");
    act(() => chooseAnalytics("granted"));
    await flush();
    expect(container.querySelector("script")).not.toBeNull();
    expect(pageViews()).toHaveLength(1);
    act(() => chooseAnalytics("denied"));
    await flush();
    expect(container.innerHTML).toBe("");
    expect(flags[DISABLE]).toBe(true);
    go("/me", "내 정보 · 스타로그");
    rerender(createElement(GoogleAnalytics));
    await flush();
    expect(pageViews()).toHaveLength(1);
    act(() => chooseAnalytics("granted"));
    await flush();
    expect(flags[DISABLE]).toBe(false);
    expect(pageViews()).toHaveLength(2);
    expect(pageViews()[1]?.[2]).toEqual({ page_location: `${ORIGIN}/me`, page_title: "내 정보 · 스타로그", page_referrer: `${ORIGIN}/` });
    expect(calls().filter((args) => args[0] === "config")).toHaveLength(1);
  });

  it("a 거부 made in another tab stops the gtag already running here", async () => {
    at(IN_FORCE);
    stored("granted");
    render(createElement(GoogleAnalytics));
    await flush();
    stored("denied");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    });
    await flush();
    expect(flags[DISABLE]).toBe(true);
  });

  it("a 거부 from another tab stored after this render read 허용, before its effect (the title in, so the page view would go at once): nothing sent or loaded (review L4)", async () => {
    at(IN_FORCE);
    stored("granted");
    go("/me", "내 정보 · 스타로그");
    // A layout effect runs between the render and GoogleAnalytics' effect: the other tab's 거부 lands there, its storage event not heard yet.
    const OtherTab = () => {
      useLayoutEffect(() => stored("denied"), []);
      return null;
    };
    render(createElement(Fragment, null, createElement(GoogleAnalytics), createElement(OtherTab)));
    await flush();
    expect(pageViews()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(window.gtag).toBeUndefined();
  });

  it("is never in the server HTML, which is cached for a year", () => {
    at(IN_FORCE);
    stored("granted");
    expect(renderToString(createElement(GoogleAnalytics))).toBe("");
  });
});

describe("GoogleAnalytics: a page whose <title> Next puts in after the route has changed", () => {
  const HOME = "스타로그(Starlog) · 내 질문에 맞춘 타로와 사주 풀이";
  /** A client navigation whose new <title> is not in yet; the old one is gone already (Next remounts the head). */
  const goUntitled = (path: string) => {
    window.history.pushState(null, "", path);
    nav.pathname = new URL(path, ORIGIN).pathname;
    document.head.querySelector("title")?.remove();
  };
  const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
  const retitle = (title: string) => act(async () => void (document.title = title));
  const view = (i: number) => pageViews()[i]?.[2];

  /** Allowed, on / with its title, which is sent at once (no timer run); returns a re-render as after a navigation. */
  async function started() {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(IN_FORCE);
    stored("granted");
    go("/", HOME);
    const { rerender } = render(createElement(GoogleAnalytics));
    await flush();
    expect(pageViews()).toHaveLength(1);
    expect(view(0)).toEqual({ page_location: `${ORIGIN}/`, page_title: HOME });
    return () => {
      rerender(createElement(GoogleAnalytics));
      return flush();
    };
  }

  it("title empty at the navigation and in 200 ms later: one page_view, with that title", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    expect(pageViews()).toHaveLength(1);
    await wait(200);
    expect(pageViews()).toHaveLength(1);
    await retitle("내 정보 · 스타로그");
    expect(pageViews()).toHaveLength(2);
    const fields = { page_location: `${ORIGIN}/me`, page_title: "내 정보 · 스타로그", page_referrer: `${ORIGIN}/` };
    expect(calls().slice(-2)).toEqual([
      ["set", fields],
      ["event", "page_view", fields],
    ]);
    await wait(5000);
    await retitle("내 정보 · 스타로그 (2)");
    expect(pageViews()).toHaveLength(2);
  });

  it("title never in: one page_view when the 1.5 s are up, with the site's name", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    await wait(1499);
    expect(pageViews()).toHaveLength(1);
    await wait(1);
    expect(pageViews()).toHaveLength(2);
    expect(view(1)).toEqual({ page_location: `${ORIGIN}/me`, page_title: "스타로그", page_referrer: `${ORIGIN}/` });
    await wait(5000);
    await retitle("내 정보 · 스타로그");
    expect(pageViews()).toHaveLength(2);
  });

  it("left during the wait: no page_view for the page left (not even when the next page's title goes in first), one for the next", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    await wait(500);
    // Next changes the address and puts the next page's title in in one commit, before the effects run
    go("/tarot/new", "타로 · 스타로그");
    await flush();
    expect(pageViews()).toHaveLength(1);
    await navigated();
    expect(pageViews()).toHaveLength(2);
    expect(view(1)).toEqual({ page_location: `${ORIGIN}/tarot/new`, page_title: "타로 · 스타로그", page_referrer: `${ORIGIN}/me` });
    await wait(5000);
    expect(pageViews()).toHaveLength(2);
    // and back to the page before the one left: counted again, as any return is
    goUntitled("/me");
    await navigated();
    go("/tarot/new", "타로 · 스타로그");
    await navigated();
    expect(pageViews()).toHaveLength(3);
    expect(view(2)).toEqual({ page_location: `${ORIGIN}/tarot/new`, page_title: "타로 · 스타로그", page_referrer: `${ORIGIN}/me` });
  });

  it("거부 during the wait: none, also when the title then goes in; 허용 again sends this page's one, with its title", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    await wait(500);
    act(() => chooseAnalytics("denied"));
    await flush();
    expect(flags[DISABLE]).toBe(true);
    await retitle("내 정보 · 스타로그");
    await wait(5000);
    expect(pageViews()).toHaveLength(1);
    act(() => chooseAnalytics("granted"));
    await flush();
    expect(pageViews()).toHaveLength(2);
    expect(view(1)).toEqual({ page_location: `${ORIGIN}/me`, page_title: "내 정보 · 스타로그", page_referrer: `${ORIGIN}/` });
    await wait(5000);
    expect(pageViews()).toHaveLength(2);
  });

  it("거부 in another tab during the wait, before this tab hears of it: nothing when the 1.5 s are up nor when the title then goes in, the flag left alone", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    await wait(500);
    // The other tab's 거부 is in storage; this tab's storage event (so its re-render) has not come yet.
    stored("denied");
    delete flags[DISABLE];
    const before = calls().length;
    await wait(1000);
    await retitle("내 정보 · 스타로그");
    expect(calls()).toHaveLength(before);
    expect(flags[DISABLE]).toBeUndefined();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    });
    await flush();
    expect(flags[DISABLE]).toBe(true);
    expect(pageViews()).toHaveLength(1);
  });

  it("거부 in another tab during the wait, then the title goes in first: nothing then, nor when the 1.5 s are up", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    await wait(500);
    stored("denied");
    delete flags[DISABLE];
    const before = calls().length;
    await retitle("내 정보 · 스타로그");
    await wait(5000);
    expect(calls()).toHaveLength(before);
    expect(flags[DISABLE]).toBeUndefined();
  });

  it("a title put in outside the head (streamed late, before React hoists it) ends the wait at once", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    const title = document.createElement("title");
    title.textContent = "내 정보 · 스타로그";
    await act(async () => void document.body.appendChild(title));
    expect(document.title).toBe("내 정보 · 스타로그");
    expect(pageViews()).toHaveLength(2);
    expect(view(1)).toEqual({ page_location: `${ORIGIN}/me`, page_title: "내 정보 · 스타로그", page_referrer: `${ORIGIN}/` });
  });

  it("left during the wait (address changed, not re-rendered yet) and a title goes in: the wait ends there, no timer left", async () => {
    const navigated = await started();
    const idle = vi.getTimerCount();
    goUntitled("/me");
    await navigated();
    expect(vi.getTimerCount()).toBe(idle + 1);
    await wait(500);
    window.history.pushState(null, "", "/tarot/new");
    await retitle("타로 · 스타로그");
    expect(vi.getTimerCount()).toBe(idle);
    expect(pageViews()).toHaveLength(1);
  });

  it("the 1.5 s are up after the visitor left, before the re-render: nothing for the page left", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    await wait(500);
    window.history.pushState(null, "", "/tarot/new");
    await wait(1000);
    expect(pageViews()).toHaveLength(1);
    nav.pathname = "/tarot/new";
    document.title = "타로 · 스타로그";
    await navigated();
    expect(pageViews()).toHaveLength(2);
    expect(view(1)).toEqual({ page_location: `${ORIGIN}/tarot/new`, page_title: "타로 · 스타로그", page_referrer: `${ORIGIN}/me` });
  });

  it("after an id page whose own title is still the document's: waits, then sends the new page's title, not that one", async () => {
    const navigated = await started();
    go("/chapter/8f2c1d", "스타로그-타로-2026-10-30");
    await navigated();
    expect(pageViews()).toHaveLength(2);
    window.history.pushState(null, "", "/me");
    nav.pathname = "/me";
    await navigated();
    await wait(200);
    expect(pageViews()).toHaveLength(2);
    await retitle("내 정보 · 스타로그");
    expect(pageViews()).toHaveLength(3);
    expect(view(2)).toEqual({ page_location: `${ORIGIN}/me`, page_title: "내 정보 · 스타로그", page_referrer: `${ORIGIN}/chapter/` });
  });

  it("first load with no title yet: waits, then one page_view with the title that goes in", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(IN_FORCE);
    stored("granted");
    window.history.replaceState(null, "", "/me");
    nav.pathname = "/me";
    document.head.querySelector("title")?.remove();
    render(createElement(GoogleAnalytics));
    await flush();
    await wait(200);
    expect(pageViews()).toHaveLength(0);
    await retitle("내 정보 · 스타로그");
    expect(pageViews()).toHaveLength(1);
    expect(view(0)).toEqual({ page_location: `${ORIGIN}/me`, page_title: "내 정보 · 스타로그" });
    await wait(5000);
    expect(pageViews()).toHaveLength(1);
    expect(calls().filter((args) => args[0] === "config")).toHaveLength(1);
  });

  it("unmounted during the wait: nothing sent, also when the title goes in or the 1.5 s are up", async () => {
    const navigated = await started();
    goUntitled("/me");
    await navigated();
    await wait(500);
    cleanup();
    await retitle("내 정보 · 스타로그");
    await wait(5000);
    expect(pageViews()).toHaveLength(1);
  });

  it("an id page goes at once with its fixed title, never waiting for the document's", async () => {
    const navigated = await started();
    goUntitled("/chapter/8f2c1d");
    await navigated();
    expect(pageViews()).toHaveLength(2);
    expect(view(1)).toEqual({ page_location: `${ORIGIN}/chapter/`, page_title: "내 기록 · 스타로그", page_referrer: `${ORIGIN}/` });
    await retitle("스타로그-타로-2026-10-30");
    await wait(5000);
    expect(pageViews()).toHaveLength(2);
  });
});

describe("GoogleAnalytics with a locale (the English layout's, plan 2026-12-02 7.4)", () => {
  it("puts it on the config, the set and every page_view, so English traffic reads apart; only behind the same 허용", async () => {
    at(IN_FORCE);
    go("/en/now", "Card of the moment · Starlog");
    const { container, rerender } = render(createElement(GoogleAnalytics, { locale: "en" }));
    await flush();
    expect(container.innerHTML).toBe("");
    expect(window.dataLayer).toBeUndefined();
    act(() => chooseAnalytics("granted", false));
    await flush();
    const fields = { page_location: `${ORIGIN}/en/now`, page_title: "Card of the moment · Starlog", locale: "en" };
    expect(calls().slice(1)).toEqual([
      ["set", fields],
      ["config", "G-8X11ZGFZKY", { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, locale: "en" }],
      ["event", "page_view", fields],
    ]);
    go("/en/birth-card", "Birth card · Starlog");
    rerender(createElement(GoogleAnalytics, { locale: "en" }));
    await flush();
    const next = { page_location: `${ORIGIN}/en/birth-card`, page_title: "Birth card · Starlog", page_referrer: `${ORIGIN}/en/now`, locale: "en" };
    expect(calls().slice(-2)).toEqual([
      ["set", next],
      ["event", "page_view", next],
    ]);
  });

  it("without one (the Korean layout's call) no call carries a locale: the Korean hits stay as they were", async () => {
    at(IN_FORCE);
    stored("granted");
    render(createElement(GoogleAnalytics));
    await flush();
    expect(calls().map((args) => args[0])).toEqual(["js", "set", "config", "event"]);
    expect(calls().some((args) => args.some((arg) => typeof arg === "object" && arg !== null && "locale" in arg))).toBe(false);
  });
});
