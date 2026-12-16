import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inReturnLocale } from "./returnLocale";

const EN_HOST = "starlog.studioyeolmae.com";
const ENV = ["NEXT_PUBLIC_SPLIT_HOSTS", "NEXT_PUBLIC_EN_HOST", "NEXT_PUBLIC_LOCALES", "NEXT_PUBLIC_LOCALES_PREVIEW"];
beforeEach(() => {
  for (const name of ENV) vi.stubEnv(name, undefined);
});
afterEach(() => vi.unstubAllEnvs());

const starlog = new Request("https://starlog.yeolmaeapps.kr/api/auth/google/start");
const english = new Request(`https://${EN_HOST}/api/auth/google/start`);

describe("inReturnLocale: the auth routes' own pages in the sign-in's language", () => {
  it("with the flag unset: /en/… for an English returnTo while English is routed, the Korean path otherwise, whatever the host (as before)", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(inReturnLocale("/en/now", "/me")).toBe("/en/me");
    expect(inReturnLocale("/en?login=ok", "/")).toBe("/en");
    expect(inReturnLocale("/now", "/me")).toBe("/me");
    expect(inReturnLocale(undefined, "/login")).toBe("/login");
    expect(inReturnLocale("/en/now", "/me", english)).toBe("/en/me");
    expect(inReturnLocale("/now", "/me", english)).toBe("/me");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(inReturnLocale("/en/now", "/me")).toBe("/me");
  });

  it("on the English host: the bare English path, whatever returnTo says", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN_HOST);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(inReturnLocale("/now", "/me", english)).toBe("/me");
    expect(inReturnLocale("/en/now", "/login", english)).toBe("/login");
    expect(inReturnLocale(undefined, "/", english)).toBe("/");
  });

  it("on starlog in an English-host build: Korean as before, an English returnTo keeps the /en form (starlog sends it on)", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN_HOST);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(inReturnLocale("/now", "/me", starlog)).toBe("/me");
    expect(inReturnLocale("/en/now", "/me", starlog)).toBe("/en/me");
    expect(inReturnLocale("/en", "/", starlog)).toBe("/en");
  });
});
