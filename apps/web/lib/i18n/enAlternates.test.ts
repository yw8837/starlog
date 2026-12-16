import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enAlternates } from "./enAlternates";

const ENV = ["NEXT_PUBLIC_SPLIT_HOSTS", "NEXT_PUBLIC_EN_HOST", "NEXT_PUBLIC_LOCALES", "NEXT_PUBLIC_LOCALES_PREVIEW"];
beforeEach(() => {
  for (const name of ENV) vi.stubEnv(name, undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
});
afterEach(() => vi.unstubAllEnvs());

describe("enAlternates (lib/i18n/enAlternates.ts)", () => {
  it("gives no Korean alternate to a page without a confirmed Korean twin, even with the English host", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    // EN_ONLY_PATHS, EN_COMMERCE_ONLY_PATHS, a share page (its id is English only) and the English guide
    for (const path of ["/notify/unsubscribe", "/saju/reading", "/s/abcdefghijkl", "/guide", "/guide/about", "/guide/what-is-saju"]) {
      expect(enAlternates(path), path).toEqual({ canonical: path });
    }
    // a commerce page with a Korean page keeps its pair
    expect(enAlternates("/pricing").languages).toEqual({
      ko: "https://starlog.yeolmaeapps.kr/pricing",
      en: "https://starlog.studioyeolmae.com/pricing",
      "x-default": "https://starlog.yeolmaeapps.kr/pricing",
    });
  });

  it("is the canonical alone, the /en form, with the flag unset or split hosts off (as before)", () => {
    expect(enAlternates("/now")).toEqual({ canonical: "/en/now" });
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    expect(enAlternates("/saju/grade/2026-a")).toEqual({ canonical: "/en/saju/grade/2026-a" });
  });

  it("with the English host: the bare canonical and the ko / en / x-default pair, Korean on starlog", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    for (const path of ["/now", "/birth-card", "/birth-card/hermit", "/saju/new", "/saju/grade", "/saju/grade/how", "/saju/grade/2026-a"]) {
      expect(enAlternates(path), path).toEqual({
        canonical: path,
        languages: {
          ko: `https://starlog.yeolmaeapps.kr${path}`,
          en: `https://starlog.studioyeolmae.com${path}`,
          "x-default": `https://starlog.yeolmaeapps.kr${path}`,
        },
      });
    }
  });
});
