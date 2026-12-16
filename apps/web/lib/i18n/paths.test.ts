import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE } from "../config";
import { isLocalizable, localePath, localizeHref, splitLocale, switchPath } from "./paths";

const EN_HOST = "starlog.studioyeolmae.com";
const ENV = ["NEXT_PUBLIC_SPLIT_HOSTS", "NEXT_PUBLIC_EN_HOST", "NEXT_PUBLIC_LOCALES", "NEXT_PUBLIC_LOCALES_PREVIEW"];
beforeEach(() => {
  for (const name of ENV) vi.stubEnv(name, undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("paths", () => {
  it("keeps Korean paths as they are and prefixes the others", () => {
    expect(localePath("ko", "/tarot/new")).toBe("/tarot/new");
    expect(localePath("en", "/tarot/new")).toBe("/en/tarot/new");
    expect(localePath("zh-hant", "/")).toBe("/zh-hant");
  });

  it("splits a browser pathname into its locale and bare path", () => {
    expect(splitLocale("/ja/guide/tarot")).toEqual({ locale: "ja", path: "/guide/tarot" });
    expect(splitLocale("/en")).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/english-guide")).toEqual({ locale: "ko", path: "/english-guide" });
  });

  it("localizes internal page links only", () => {
    expect(localizeHref("ja", "/tarot/new?topic=love#top")).toBe("/ja/tarot/new?topic=love#top");
    for (const href of ["/api/version", "/rss.xml", "https://example.com/", "//cdn.example.com/a", "#faq", "?keep=1", "/en/tarot/new"]) {
      expect(localizeHref("ja", href), href).toBe(href);
      expect(isLocalizable(href), href).toBe(false);
    }
  });

  it("finds the same page in another locale", () => {
    expect(switchPath("/ja/tarot/new", "en")).toBe("/en/tarot/new");
    expect(switchPath("/tarot/new", "zh-hant")).toBe("/zh-hant/tarot/new");
    expect(switchPath("/en/faq", "ko")).toBe("/faq");
  });
});

describe("paths with the English host (lib/i18n/enHost.ts)", () => {
  const on = () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN_HOST);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  };

  it("gives English paths no prefix, and leaves Korean and the other prefixes alone", () => {
    on();
    expect(localePath("en", "/")).toBe("/");
    expect(localePath("en", "/tarot/new")).toBe("/tarot/new");
    expect(localePath("ko", "/tarot/new")).toBe("/tarot/new");
    expect(localePath("ja", "/tarot/new")).toBe("/ja/tarot/new");
    expect(localizeHref("en", "/now?x=1#a")).toBe("/now?x=1#a");
    for (const href of ["/api/version", "/rss.xml", "https://example.com/", "#faq", "/en/now"]) expect(localizeHref("en", href), href).toBe(href);
  });

  it("reads every pathname of the English host as English, its /en form too, and every other one as before", () => {
    on();
    expect(splitLocale("/now", true)).toEqual({ locale: "en", path: "/now" });
    expect(splitLocale("/", true)).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/en", true)).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/en/now", true)).toEqual({ locale: "en", path: "/now" });
    expect(splitLocale("/english", true)).toEqual({ locale: "en", path: "/english" });
    expect(splitLocale("/now")).toEqual({ locale: "ko", path: "/now" });
    expect(splitLocale("/en/now")).toEqual({ locale: "en", path: "/now" });
  });

  it("switches languages across the two hosts with full URLs", () => {
    on();
    expect(switchPath("/me", "ko")).toBe(`${SITE.url}/me`);
    expect(switchPath("/en/faq", "ko")).toBe(`${SITE.url}/faq`);
    expect(switchPath("/", "ko")).toBe(`${SITE.url}/`);
    expect(switchPath("/tarot/new", "en")).toBe(`https://${EN_HOST}/tarot/new`);
    expect(switchPath("/tarot/new", "ja")).toBe("/ja/tarot/new");
  });

  it("with the flag unset (or without split hosts, or English not routed) answers exactly as before", () => {
    const before = () => {
      expect(localePath("en", "/")).toBe("/en");
      expect(localePath("en", "/tarot/new")).toBe("/en/tarot/new");
      expect(splitLocale("/now", true)).toEqual({ locale: "ko", path: "/now" });
      expect(switchPath("/en/faq", "ko")).toBe("/faq");
      expect(switchPath("/me", "ko")).toBe("/me");
      expect(switchPath("/tarot/new", "en")).toBe("/en/tarot/new");
    };
    before();
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN_HOST);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    before();
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    before();
  });
});
