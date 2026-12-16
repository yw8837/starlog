// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GA_MEASUREMENT_ID, gaDisableKey } from "./analytics";
import { chooseAnalytics } from "./analyticsConsent";
import { resultEntry, trackKo, trackKoPurchase, trackKoPurchaseSoon, trackKoWhenReady } from "./analytics.ko";

const gtag = vi.fn((..._args: unknown[]) => {});
/** gtag.js once it has loaded: answers an event's event_callback (the hit went out, or its event_timeout passed). */
const answering = (..._args: unknown[]) => {
  const params = _args[2] as { event_callback?: () => void } | undefined;
  if (_args[0] === "event") params?.event_callback?.();
};
const fbq = vi.fn();
const flags = window as unknown as Record<string, unknown>;
/** The events sent: gtag("event", name, params). */
const sent = () => gtag.mock.calls.filter((call) => call[0] === "event").map((call) => ({ name: call[1] as string, params: call[2] as Record<string, unknown> }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse("2026-12-16T12:00:00+09:00"));
  window.gtag = gtag as unknown as typeof window.gtag;
  (window as unknown as { fbq?: unknown }).fbq = fbq;
});

afterEach(() => {
  vi.useRealTimers();
  gtag.mockReset();
  fbq.mockReset();
  delete window.gtag;
  delete (window as unknown as { fbq?: unknown }).fbq;
  delete flags[gaDisableKey(GA_MEASUREMENT_ID)];
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("lib/analytics.ko.ts: the Korean funnel events", () => {
  it("sends nothing before the visitor allowed it, nor after a refusal", () => {
    expect(trackKo("tool_start", { tool: "now" })).toBe(false);
    expect(sent()).toEqual([]);
    chooseAnalytics("denied", false);
    trackKo("tool_start", { tool: "now" });
    trackKo("paid_cta_click", { tool: "now", item_id: "newyear-2027" });
    return trackKoPurchase({ orderId: "o1", productId: "tarot", amountKrw: 2900 }).then((done) => {
      expect(done).toBe(false);
      expect(sent()).toEqual([]);
      expect(Object.keys(window.sessionStorage)).toEqual([]);
    });
  });

  it("sends nothing while gtag is not there yet, and nothing once GA's disable flag is set", () => {
    chooseAnalytics("granted", false);
    delete window.gtag;
    expect(() => trackKo("tool_start", { tool: "now" })).not.toThrow();
    window.gtag = gtag as unknown as typeof window.gtag;
    flags[gaDisableKey(GA_MEASUREMENT_ID)] = true;
    trackKo("tool_start", { tool: "now" });
    expect(sent()).toEqual([]);
  });

  it("with consent, sends each event with locale ko, and never touches the Meta pixel", () => {
    chooseAnalytics("granted", false);
    trackKo("tool_start", { tool: "keyword_2027" });
    trackKo("free_result_view", { tool: "birth_card" });
    trackKo("paid_cta_click", { tool: "now", item_id: "set-2027" });
    trackKo("family_cta_click", { tool: "saju" });
    trackKo("checkout_start", { item_id: "newyear-2027", value: 14900, currency: "KRW", transport_type: "beacon" });
    expect(sent()).toEqual([
      { name: "tool_start", params: { tool: "keyword_2027", locale: "ko" } },
      { name: "free_result_view", params: { tool: "birth_card", locale: "ko" } },
      { name: "paid_cta_click", params: { tool: "now", item_id: "set-2027", locale: "ko" } },
      { name: "family_cta_click", params: { tool: "saju", locale: "ko" } },
      { name: "checkout_start", params: { item_id: "newyear-2027", value: 14900, currency: "KRW", transport_type: "beacon", locale: "ko" } },
    ]);
    expect(fbq).not.toHaveBeenCalled();
  });

  it("cleans the params: no undefined, no address, no URL with an email; a path keeps only its path", () => {
    chooseAnalytics("granted", false);
    trackKo("tool_start", { tool: "now", source_path: "/now?email=a%40b.com#x", who: "a@b.com", link: "https://x.kr/pay?email=a%40b.com", gone: undefined });
    expect(sent()[0]!.params).toEqual({ tool: "now", source_path: "/now", locale: "ko" });
    expect(JSON.stringify(sent())).not.toMatch(/email=|@|%40/);
  });

  it("purchase: value in won, KRW, item_id, transaction_id, by beacon, with event_callback and a 2 s event_timeout; once per order and tab once gtag.js answered", async () => {
    chooseAnalytics("granted", false);
    gtag.mockImplementation(answering);
    expect(await trackKoPurchase({ orderId: "ord1", productId: "set-2027", amountKrw: 18900 })).toBe(true);
    expect(await trackKoPurchase({ orderId: "ord1", productId: "set-2027", amountKrw: 18900 })).toBe(true);
    expect(sent()).toEqual([
      {
        name: "purchase",
        params: { value: 18900, currency: "KRW", item_id: "set-2027", transaction_id: "ord1", transport_type: "beacon", event_timeout: 2000, event_callback: expect.any(Function), locale: "ko" },
      },
    ]);
    expect(window.sessionStorage.getItem("starlog.ko.purchase.ord1")).toBe("1");
    await trackKoPurchase({ orderId: "ord2", amountKrw: 2900 });
    expect(sent()[1]!.params).toMatchObject({ value: 2900, currency: "KRW", transaction_id: "ord2", transport_type: "beacon", locale: "ko" });
    expect(sent()[1]!.params).not.toHaveProperty("item_id");
    expect(fbq).not.toHaveBeenCalled();
  });

  it("purchase through the data layer stub only (gtag.js not loaded, never answers): not marked sent, done after its own 2.5 s, so a later load may send it", async () => {
    vi.useFakeTimers();
    chooseAnalytics("granted", false);
    let done: boolean | undefined;
    void trackKoPurchase({ orderId: "ord1", productId: "tarot", amountKrw: 2900 }).then((value) => (done = value));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(done).toBeUndefined();
    await vi.advanceTimersByTimeAsync(600);
    expect(done).toBe(false);
    expect(window.sessionStorage.getItem("starlog.ko.purchase.ord1")).toBeNull();
    // a later load, gtag.js there: sent again and marked (GA dedupes the transaction_id)
    gtag.mockImplementation(answering);
    expect(await trackKoPurchase({ orderId: "ord1", productId: "tarot", amountKrw: 2900 })).toBe(true);
    expect(sent()).toHaveLength(2);
    expect(window.sessionStorage.getItem("starlog.ko.purchase.ord1")).toBe("1");
  });

  it("purchase is not marked sent while it could not be sent at all, so a later load may send it", async () => {
    // (the choice is also remembered in memory across tests: refuse first, as a visitor would have)
    chooseAnalytics("denied", false);
    expect(await trackKoPurchase({ orderId: "ord1", productId: "tarot", amountKrw: 2900 })).toBe(false);
    expect(Object.keys(window.sessionStorage)).toEqual([]);
    // (a refusal sets GA's disable flag, which the GoogleAnalytics component, absent here, lifts on a later 허용)
    delete flags[gaDisableKey(GA_MEASUREMENT_ID)];
    chooseAnalytics("granted", false);
    gtag.mockImplementation(answering);
    expect(await trackKoPurchase({ orderId: "ord1", productId: "tarot", amountKrw: 2900 })).toBe(true);
    expect(sent()).toHaveLength(1);
  });

  it("trackKoPurchaseSoon: at once without consent; with consent waits for gtag up to 3 s, then for gtag.js's answer", async () => {
    vi.useFakeTimers();
    chooseAnalytics("denied", false);
    await trackKoPurchaseSoon({ orderId: "o1", productId: "tarot", amountKrw: 2900 });
    expect(sent()).toEqual([]);
    delete flags[gaDisableKey(GA_MEASUREMENT_ID)];
    chooseAnalytics("granted", false);
    delete window.gtag;
    let finished = false;
    const done = trackKoPurchaseSoon({ orderId: "o2", productId: "tarot", amountKrw: 2900 }).then(() => (finished = true));
    await vi.advanceTimersByTimeAsync(1_000);
    // the data layer stub first: the event is queued, its answer still to come
    window.gtag = gtag as unknown as typeof window.gtag;
    await vi.advanceTimersByTimeAsync(600);
    expect(sent().map((e) => e.params.transaction_id)).toEqual(["o2"]);
    expect(finished).toBe(false);
    // gtag.js answers the queued event's callback
    (sent()[0]!.params.event_callback as () => void)();
    await done;
    expect(window.sessionStorage.getItem("starlog.ko.purchase.o2")).toBe("1");
  });

  it("free_result_view's entry: form for the result the tool's start opened (asked twice in the same moment, as React's dev replay does), then landing again (a paired card's link)", async () => {
    expect(resultEntry("birth_card")).toBe("landing");
    trackKo("tool_start", { tool: "birth_card" });
    expect(resultEntry("birth_card")).toBe("form");
    expect(resultEntry("birth_card")).toBe("form");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(resultEntry("birth_card")).toBe("landing");
  });

  it("trackKoPurchaseSoon holds the paid screen 2.5 s at most in all: gtag never set up", async () => {
    vi.useFakeTimers();
    delete flags[gaDisableKey(GA_MEASUREMENT_ID)];
    chooseAnalytics("granted", false);
    delete window.gtag;
    let finished = false;
    void trackKoPurchaseSoon({ orderId: "late1", amountKrw: 2900 }).then(() => (finished = true));
    await vi.advanceTimersByTimeAsync(2_400);
    expect(finished).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(finished).toBe(true);
    expect(sent()).toEqual([]);
  });

  it("trackKoPurchaseSoon holds 2.5 s at most in all: the data layer stub set up late and never answering", async () => {
    vi.useFakeTimers();
    delete flags[gaDisableKey(GA_MEASUREMENT_ID)];
    chooseAnalytics("granted", false);
    delete window.gtag;
    let finished = false;
    void trackKoPurchaseSoon({ orderId: "late2", amountKrw: 2900 }).then(() => (finished = true));
    await vi.advanceTimersByTimeAsync(1_800);
    window.gtag = gtag as unknown as typeof window.gtag;
    await vi.advanceTimersByTimeAsync(400);
    expect(sent().map((e) => e.params.transaction_id)).toEqual(["late2"]);
    expect(finished).toBe(false);
    await vi.advanceTimersByTimeAsync(300);
    expect(finished).toBe(true);
    expect(window.sessionStorage.getItem("starlog.ko.purchase.late2")).toBeNull();
  });

  it("trackKoWhenReady: sends once gtag appears, once, and stops when cancelled", () => {
    vi.useFakeTimers();
    chooseAnalytics("granted", false);
    delete window.gtag;
    const cancel = trackKoWhenReady("free_result_view", { tool: "now" });
    vi.advanceTimersByTime(1_000);
    expect(sent()).toEqual([]);
    window.gtag = gtag as unknown as typeof window.gtag;
    vi.advanceTimersByTime(5_000);
    expect(sent()).toEqual([{ name: "free_result_view", params: { tool: "now", locale: "ko" } }]);
    cancel();
    delete window.gtag;
    const second = trackKoWhenReady("free_result_view", { tool: "birth_card" });
    second();
    window.gtag = gtag as unknown as typeof window.gtag;
    vi.advanceTimersByTime(5_000);
    expect(sent()).toHaveLength(1);
  });

  it("trackKoWhenReady sends nothing to a visitor who refused", () => {
    vi.useFakeTimers();
    chooseAnalytics("denied", false);
    trackKoWhenReady("free_result_view", { tool: "now" });
    vi.advanceTimersByTime(15_000);
    expect(sent()).toEqual([]);
  });
});
