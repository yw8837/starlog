// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enConsent from "@/lib/i18n/messages/en/consent.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";

/** The GA revision (lib/legal.ts GA_REVISION_DATE) in KST, and the Korean banner's storage key: the same one (lib/analyticsConsent.ts). */
const IN_FORCE = Date.parse("2026-10-30T00:00:00+09:00");
const KEY = "starlog.analytics.consent";
const flags = window as unknown as Record<string, unknown>;

// A fresh store each time: it keeps the last choice in memory for a page load.
let EnConsentBanner: typeof import("./ConsentBanner.en").EnConsentBanner;

beforeEach(async () => {
  vi.resetModules();
  ({ EnConsentBanner } = await import("./ConsentBanner.en"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  delete flags["ga-disable-G-8X11ZGFZKY"];
});

const at = (time: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(time);
};
const stored = (choice: "granted" | "denied") => window.localStorage.setItem(KEY, JSON.stringify({ choice, at: "2026-10-30T00:00:00.000Z" }));
const record = () => JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { choice?: string; meta?: boolean } | null;
const banner = () => screen.queryByRole("region", { name: enConsent.title });
const mount = async () => {
  const view = render(createElement(EnConsentBanner, { copy: enConsent }));
  await act(async () => {});
  return view;
};

describe("EnConsentBanner: the Korean banner's GA question in English, on the same stored choice", () => {
  it("before 2026-10-30 00:00 KST: nothing, even with no choice", async () => {
    at(IN_FORCE - 1);
    const { container } = await mount();
    expect(container.innerHTML).toBe("");
  });

  it("from then with no choice: a labelled, non-modal region with the copy it is given, Learn more to /en/privacy and two equal buttons", async () => {
    at(IN_FORCE);
    const { container } = await mount();
    const region = banner();
    expect(region).not.toBeNull();
    expect(region!.getAttribute("aria-modal")).toBeNull();
    expect(region!.textContent).toContain(enConsent.body);
    // What 제28조의8 제2항 asks before consent, as the Korean banner tells it: recipient and country, retention.
    for (const part of ["Google LLC (United States)", "14 months"]) expect(enConsent.body, part).toContain(part);
    expect(screen.getByRole("link", { name: enConsent.more }).getAttribute("href")).toBe("/en/privacy");
    expectScopedLinks(container);
    const [allow, deny] = screen.getAllByRole("button");
    expect([allow!.textContent, deny!.textContent]).toEqual([enConsent.allow, enConsent.deny]);
    expect(allow!.className).toBe(deny!.className);
    expect(region!.contains(document.activeElement)).toBe(false);
  });

  it("from then with a choice stored on any page of this host, Korean ones too: nothing (one answer per browser)", async () => {
    at(IN_FORCE);
    for (const choice of ["granted", "denied"] as const) {
      stored(choice);
      const { container } = await mount();
      expect(container.innerHTML, choice).toBe("");
      cleanup();
    }
  });

  it("거부 closes it, stores the choice and stops gtag; 허용 closes it and stores a choice that does not cover the Meta pixel", async () => {
    at(IN_FORCE);
    await mount();
    fireEvent.click(screen.getByRole("button", { name: enConsent.deny }));
    expect(banner()).toBeNull();
    expect(record()?.choice).toBe("denied");
    expect(flags["ga-disable-G-8X11ZGFZKY"]).toBe(true);
    cleanup();
    window.localStorage.clear();
    vi.resetModules();
    ({ EnConsentBanner } = await import("./ConsentBanner.en"));
    await mount();
    fireEvent.click(screen.getByRole("button", { name: enConsent.allow }));
    expect(banner()).toBeNull();
    expect(record()).toMatchObject({ choice: "granted" });
    expect(record()?.meta).toBeUndefined();
  });

  it("is never in the server HTML (no flash before the browser's clock and choice are known)", () => {
    at(IN_FORCE);
    expect(renderToString(createElement(EnConsentBanner, { copy: enConsent }))).toBe("");
  });
});

describe("EnConsentBanner with a Meta pixel built in: the pixel stays off on English pages (plan 7.4), so the banner never asks for it", () => {
  const META_AT = Date.parse("2026-11-17T00:00:00+09:00");
  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
    ({ EnConsentBanner } = await import("./ConsentBanner.en"));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("asks the GA question alone, naming no Meta, and its 허용 does not cover the pixel", async () => {
    at(META_AT);
    await mount();
    expect(banner()!.textContent).not.toMatch(/Meta/);
    fireEvent.click(screen.getByRole("button", { name: enConsent.allow }));
    expect(record()?.meta).toBeUndefined();
    cleanup();
    // and does not come back, as the Korean banner would for a 허용 that did not cover the pixel
    await mount();
    expect(banner()).toBeNull();
  });

  it("does not ask a visitor whose stored 허용 covered GA only", async () => {
    at(META_AT);
    stored("granted");
    const { container } = await mount();
    expect(container.innerHTML).toBe("");
  });
});
