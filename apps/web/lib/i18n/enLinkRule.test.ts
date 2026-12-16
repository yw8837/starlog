import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE } from "../config";
import { enLinkAllowed } from "./enLinkRule";
import { switchPath } from "./paths";

const ENV = ["NEXT_PUBLIC_SPLIT_HOSTS", "NEXT_PUBLIC_EN_HOST", "NEXT_PUBLIC_LOCALES", "NEXT_PUBLIC_LOCALES_PREVIEW", "NEXT_PUBLIC_EN_COMMERCE_PAGES"];
beforeEach(() => {
  for (const name of ENV) vi.stubEnv(name, undefined);
});
afterEach(() => vi.unstubAllEnvs());

const link = (href: string, extra: { hreflang?: string; lang?: string; exit?: boolean } = {}) =>
  enLinkAllowed({ href, hreflang: extra.hreflang ?? null, lang: extra.lang ?? null, exit: extra.exit ?? false });

describe("enLinkAllowed: the links an English page may have", () => {
  it("with the flag unset: /en pages of the scope, mailto, and the marked Korean way out (as before)", () => {
    expect(link("/en/now")).toBe(true);
    expect(link("/en")).toBe(true);
    expect(link("mailto:a@b.c")).toBe(true);
    expect(link("/privacy", { hreflang: "ko", exit: true })).toBe(true);
    expect(link("/me", { hreflang: "ko", lang: "ko" })).toBe(true);
    expect(link("/now")).toBe(false);
    expect(link("/en/today")).toBe(false);
    expect(link(`${SITE.url}/privacy`, { hreflang: "ko", exit: true })).toBe(false);
  });

  it("on the English host: bare English pages of the scope, and the Korean way out as a full starlog URL only", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(link("/now")).toBe(true);
    expect(link("/")).toBe(true);
    expect(link("/en/now")).toBe(true);
    expect(link("/today")).toBe(false);
    expect(link(`${SITE.url}/privacy`, { hreflang: "ko", exit: true })).toBe(true);
    expect(link(`${SITE.url}/me`, { hreflang: "ko", lang: "ko" })).toBe(true);
    expect(link(`${SITE.url}/me`)).toBe(false);
    expect(link(`${SITE.url}/today`, { hreflang: "ko", lang: "ko" })).toBe(false);
    expect(link("https://example.com/now")).toBe(false);
  });

  it("on the English host: the language switch's 한국어 link (switchPath to ko, marked hreflang and lang) passes; a full English-host URL does not", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    for (const path of ["/", "/now", "/saju/grade/how"]) {
      const korean = switchPath(path, "ko");
      expect(korean, path).toBe(new URL(path, SITE.url).toString());
      expect(link(korean, { hreflang: "ko", lang: "ko" }), path).toBe(true);
      // internal links only: an English page names its own host's pages by bare path
      const english = switchPath(path, "en");
      expect(english, path).toBe(`https://starlog.studioyeolmae.com${path}`);
      expect(link(english), path).toBe(false);
    }
  });

  it("with the flag unset, the language switch's 한국어 link is the bare Korean path and passes as before", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(switchPath("/en/now", "ko")).toBe("/now");
    expect(link(switchPath("/en/now", "ko"), { hreflang: "ko", lang: "ko" })).toBe(true);
  });
});
