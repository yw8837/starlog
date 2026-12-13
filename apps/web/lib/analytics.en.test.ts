// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GA_MEASUREMENT_ID, gaDisableKey } from "./analytics";
import { chooseAnalytics } from "./analyticsConsent";
import { trackEn, trackEnPurchase, trackEnReadingOpen, trackEnReadingOpenWhenReady, trackEnWhenReady } from "./analytics.en";

const gtag = vi.fn();
const flags = window as unknown as Record<string, unknown>;
/** The events sent: gtag("event", name, params). */
const sent = () => gtag.mock.calls.filter((call) => call[0] === "event").map((call) => ({ name: call[1] as string, params: call[2] as Record<string, unknown> }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse("2026-12-13T12:00:00+09:00"));
  window.gtag = gtag as unknown as typeof window.gtag;
  (window as unknown as { fbq?: unknown }).fbq = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  gtag.mockReset();
  delete window.gtag;
  delete (window as unknown as { fbq?: unknown }).fbq;
  delete flags[gaDisableKey(GA_MEASUREMENT_ID)];
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("lib/analytics.en.ts: the English funnel events (plan 2026-12-07 task 9.2, design 11)", () => {
  it("sends nothing before the visitor allowed it, nor after a refusal", () => {
    trackEn("lock_view", { item_id: "saju" });
    expect(sent()).toEqual([]);
    chooseAnalytics("denied", false);
    trackEn("lock_view", { item_id: "saju" });
    trackEnPurchase({ orderId: "o1", productId: "tarot", amountMinor: 399, currencyCode: "USD" });
    expect(sent()).toEqual([]);
  });

  it("sends nothing while gtag is not there yet, and nothing once GA's disable flag is set", () => {
    chooseAnalytics("granted", false);
    delete window.gtag;
    expect(() => trackEn("lock_view", { item_id: "saju" })).not.toThrow();
    window.gtag = gtag as unknown as typeof window.gtag;
    flags[gaDisableKey(GA_MEASUREMENT_ID)] = true;
    trackEn("lock_view", { item_id: "saju" });
    expect(sent()).toEqual([]);
  });

  it("with consent, sends each event with locale en", () => {
    chooseAnalytics("granted", false);
    for (const name of ["lock_view", "sample_open", "checkout_start", "reading_open", "next_offer_click"] as const) trackEn(name, { item_id: "saju" });
    expect(sent().map((e) => e.name)).toEqual(["lock_view", "sample_open", "checkout_start", "reading_open", "next_offer_click"]);
    for (const e of sent()) expect(e.params).toMatchObject({ locale: "en", item_id: "saju" });
  });

  it("purchase: value in dollars (399 cents is 3.99), the order's currency, item_id, transaction_id, once per order", () => {
    chooseAnalytics("granted", false);
    trackEnPurchase({ orderId: "ord1", productId: "tarot", amountMinor: 399, currencyCode: "USD" });
    trackEnPurchase({ orderId: "ord1", productId: "tarot", amountMinor: 399, currencyCode: "USD" });
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toEqual({ name: "purchase", params: expect.objectContaining({ value: 3.99, currency: "USD", item_id: "tarot", transaction_id: "ord1", locale: "en" }) });
    trackEnPurchase({ orderId: "ord2", productId: "newyear-2027", amountMinor: 1299, currencyCode: "USD" });
    expect(sent()[1]!.params).toMatchObject({ value: 12.99, currency: "USD", item_id: "newyear-2027" });
  });

  it("purchase in won: KRW has no minor unit, so the order's amount is the value", () => {
    chooseAnalytics("granted", false);
    trackEnPurchase({ orderId: "ordw", productId: "tarot", amountMinor: 5900, currencyCode: "KRW" });
    expect(sent()[0]!.params).toMatchObject({ value: 5900, currency: "KRW", item_id: "tarot", transaction_id: "ordw" });
  });

  it("purchase is not marked sent while it could not be, so a later page load may send it", () => {
    trackEnPurchase({ orderId: "ord1", productId: "tarot", amountMinor: 399, currencyCode: "USD" });
    chooseAnalytics("granted", false);
    trackEnPurchase({ orderId: "ord1", productId: "tarot", amountMinor: 399, currencyCode: "USD" });
    expect(sent()).toHaveLength(1);
  });

  it("never sends a URL with an email query, nor an address: such a value is dropped, a path keeps only its path", () => {
    chooseAnalytics("granted", false);
    trackEn("notify_submit", { item_id: "tarot", source_path: "/en/saju/chart?email=a%40b.com#x" });
    trackEn("reading_open", { item_id: "saju", link: "https://starlog.yeolmaeapps.kr/en/pay/success?order=o1&email=a%40b.com", who: "a@b.com" });
    const text = JSON.stringify(sent());
    expect(text).not.toMatch(/email=|@|%40/);
    expect(sent()[0]!.params).toMatchObject({ item_id: "tarot", source_path: "/en/saju/chart" });
  });

  it("notify_submit carries the reading and the source path, never the address", () => {
    chooseAnalytics("granted", false);
    trackEn("notify_submit", { item_id: "tarot", source_path: "/en/tarot" });
    expect(sent()[0]).toEqual({ name: "notify_submit", params: { locale: "en", item_id: "tarot", source_path: "/en/tarot" } });
  });

  it("trackEnWhenReady: sends once gtag appears, once, and stops when cancelled or refused", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-12-13T12:00:00+09:00"));
    chooseAnalytics("granted", false);
    delete window.gtag;
    const cancel = trackEnWhenReady("lock_view", { item_id: "saju" });
    vi.advanceTimersByTime(1_000);
    expect(sent()).toEqual([]);
    window.gtag = gtag as unknown as typeof window.gtag;
    vi.advanceTimersByTime(5_000);
    expect(sent()).toHaveLength(1);
    cancel();
    delete window.gtag;
    const second = trackEnWhenReady("reading_open", { item_id: "saju" });
    second();
    window.gtag = gtag as unknown as typeof window.gtag;
    vi.advanceTimersByTime(5_000);
    expect(sent()).toHaveLength(1);
  });

  it("reading_open: once per reading id and browser, kept in localStorage only once sent; without an id each time (review S5)", () => {
    chooseAnalytics("denied", false);
    expect(trackEnReadingOpen("r1", "tarot")).toBe(false);
    expect(Object.keys(window.localStorage).filter((key) => key.startsWith("starlog.en.reading_open."))).toEqual([]);
    // (a refusal sets GA's disable flag, which the GoogleAnalytics component, absent here, lifts on a later 허용)
    delete flags[gaDisableKey(GA_MEASUREMENT_ID)];
    chooseAnalytics("granted", false);
    expect(trackEnReadingOpen("r1", "tarot")).toBe(true);
    expect(trackEnReadingOpen("r1", "saju")).toBe(true);
    expect(sent()).toEqual([{ name: "reading_open", params: { item_id: "tarot", locale: "en" } }]);
    trackEnReadingOpen("r2", "saju");
    trackEnReadingOpen(undefined, "tarot");
    trackEnReadingOpen(undefined, "tarot");
    expect(sent().map((e) => e.params.item_id)).toEqual(["tarot", "saju", "tarot", "tarot"]);
    // a reload, or the chapter page of the same reading: a new page, the same browser
    gtag.mockReset();
    trackEnReadingOpen("r1", "tarot");
    trackEnReadingOpen("r2", "saju");
    expect(sent()).toEqual([]);
  });

  it("reading_open with storage refused: sent each time, never throws", () => {
    chooseAnalytics("granted", false);
    const refuse = () => {
      throw new DOMException("denied", "SecurityError");
    };
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    try {
      expect(trackEnReadingOpen("r1", "tarot")).toBe(true);
      expect(trackEnReadingOpen("r1", "tarot")).toBe(true);
      expect(sent()).toHaveLength(2);
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });

  it("trackEnReadingOpenWhenReady: waits for gtag, sends once, and a reading already counted is not sent again", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-12-13T12:00:00+09:00"));
    chooseAnalytics("granted", false);
    delete window.gtag;
    const cancel = trackEnReadingOpenWhenReady("r1", "saju");
    vi.advanceTimersByTime(1_000);
    window.gtag = gtag as unknown as typeof window.gtag;
    vi.advanceTimersByTime(5_000);
    cancel();
    expect(sent()).toEqual([{ name: "reading_open", params: { item_id: "saju", locale: "en" } }]);
    trackEnReadingOpenWhenReady("r1", "saju")();
    vi.advanceTimersByTime(5_000);
    expect(sent()).toHaveLength(1);
  });

  it("leaves the Meta pixel alone, even with Korean-style consent that covered Meta", () => {
    chooseAnalytics("granted", true);
    trackEn("lock_view", { item_id: "saju" });
    trackEnPurchase({ orderId: "o9", productId: "saju", amountMinor: 999, currencyCode: "USD" });
    expect((window as unknown as { fbq: ReturnType<typeof vi.fn> }).fbq).not.toHaveBeenCalled();
    expect(sent()).toHaveLength(2);
  });
});
