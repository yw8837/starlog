import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE } from "../config";
import { splitHosts } from "../hosts";
import { enHost, enOrigin, enPublicPath, isEnglishReturn, isEnglishReturnHere, localeOfRequest, onEnHost } from "./enHost";

/**
 * The English host (owner decision 2026-12-15): the English edition on its own host, starlog.studioyeolmae.com. On only in
 * the deploy build (NEXT_PUBLIC_SPLIT_HOSTS=1), with NEXT_PUBLIC_EN_HOST naming a subdomain and English routed; every other
 * build answers as it did before the switch existed.
 */
const EN = "starlog.studioyeolmae.com";

const on = () => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
  vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", undefined);
  vi.stubEnv("NEXT_PUBLIC_EN_HOST", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("enHost: the English host, only in a split, English-routed build", () => {
  it("is the host named, lower-cased, when the hosts are split and English is routed", () => {
    on();
    expect(enHost()).toBe(EN);
    expect(enHost(" Starlog.StudioYeolmae.com ")).toBe(EN);
    expect(enOrigin()).toBe(`https://${EN}`);
  });

  it("is off (null) with the flag unset, without split hosts, or when English is not routed: as before the switch", () => {
    expect(enHost()).toBeNull();
    expect(enOrigin()).toBeNull();
    // split hosts but no host named
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(enHost()).toBeNull();
    // a host named, no split hosts (next dev, the preview, e2e)
    expect(enHost(EN, false, true)).toBeNull();
    // a host named and split, English not routed
    expect(enHost(EN, true, false)).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(enHost()).toBeNull();
  });

  it("takes English as routed when it is public too", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN);
    vi.stubEnv("NEXT_PUBLIC_LOCALES", "en");
    expect(enHost()).toBe(EN);
  });

  it("refuses anything but a plain subdomain: never an apex (the studio portfolio), a Korean host, a port, a path or a scheme", () => {
    for (const bad of [
      "studioyeolmae.com",
      "yeolmaeapps.kr",
      new URL(SITE.url).hostname,
      new URL(SITE.guideUrl).hostname,
      `${EN}:443`,
      `https://${EN}`,
      `${EN}/en`,
      "localhost",
      "127.0.0.1",
      "starlog..studioyeolmae.com",
      "-starlog.studioyeolmae.com",
      "star log.studioyeolmae.com",
      "",
      "   ",
    ]) {
      expect(enHost(bad, true, true), bad).toBeNull();
    }
  });

  it("reads split hosts exactly as lib/hosts.ts splitHosts does (\"1\" only)", () => {
    for (const flag of ["1", "", "0", "true", undefined]) {
      expect(enHost(EN, flag === "1", true) !== null, String(flag)).toBe(splitHosts(flag));
    }
  });

  it("imports no message catalog and no '@/' path (next.config's loader reads it through lib/hostRoutes.ts)", () => {
    const source = readFileSync(fileURLToPath(new URL("./enHost.ts", import.meta.url)), "utf8");
    const imports = source.split(/\r?\n/).filter((line) => /^\s*import\b/.test(line));
    expect(imports.length).toBeGreaterThan(0);
    for (const line of imports) {
      expect(line).not.toMatch(/from\s+["']@\//);
      expect(line).not.toMatch(/messages|translate|\/server|\/hosts["']/);
    }
  });
});

describe("onEnHost and localeOfRequest", () => {
  it("say English for a request to the English host (any port, any letter case), Korean for every other host", () => {
    on();
    expect(onEnHost(EN)).toBe(true);
    expect(onEnHost(`${EN}:443`)).toBe(true);
    expect(onEnHost("Starlog.StudioYeolmae.com")).toBe(true);
    expect(localeOfRequest(new Request(`https://${EN}/now`))).toBe("en");
    for (const host of [new URL(SITE.url).host, new URL(SITE.guideUrl).host, "localhost:3100", `evil-${EN}`, `${EN}.example.com`, "studioyeolmae.com"]) {
      expect(onEnHost(host), host).toBe(false);
      expect(localeOfRequest(new Request(`https://${host}/now`)), host).toBe("ko");
    }
    expect(onEnHost(null)).toBe(false);
    expect(onEnHost(undefined)).toBe(false);
  });

  it("say Korean for every request with the flag unset, whatever its host (as before)", () => {
    expect(onEnHost(EN)).toBe(false);
    expect(localeOfRequest(new Request(`https://${EN}/now`))).toBe("ko");
    expect(localeOfRequest(new Request(`${SITE.url}/en/now`))).toBe("ko");
  });
});

describe("enPublicPath: the address an English page has", () => {
  it("is the path itself on the English host", () => {
    on();
    expect(enPublicPath("/")).toBe("/");
    expect(enPublicPath("/now")).toBe("/now");
    expect(enPublicPath("/saju/grade/2026-s")).toBe("/saju/grade/2026-s");
  });

  it("is under /en with the flag unset (as before): / is /en", () => {
    expect(enPublicPath("/")).toBe("/en");
    expect(enPublicPath("/now")).toBe("/en/now");
    expect(enPublicPath("/saju/grade/2026-s")).toBe("/en/saju/grade/2026-s");
  });

  it("needs an absolute path", () => {
    expect(() => enPublicPath("now")).toThrow();
  });
});

describe("isEnglishReturn: a returnTo an English page may go back to", () => {
  const PREFIXED = ["/en", "/en/now", "/en?login=ok", "/en/saju/grade?x=1"];
  const KOREAN = ["/", "/now", "/saju/new", "/?login=ok"];
  const NEVER = ["//evil.example", "https://evil.example/en", "en/now", "/english", "/enx", "", null, undefined, 42];

  it("with the flag unset: only /en, /en/… and /en?… (as before), whatever the caller says of the host", () => {
    for (const onHost of [false, true]) {
      for (const path of PREFIXED) expect(isEnglishReturn(path, onHost), path).toBe(true);
      for (const path of [...KOREAN, ...NEVER]) expect(isEnglishReturn(path, onHost), String(path)).toBe(false);
    }
  });

  it("for a request on the English host: any page path of that host, the /en form included (its own redirect drops the prefix)", () => {
    on();
    for (const path of [...PREFIXED, ...KOREAN]) expect(isEnglishReturn(path, true), path).toBe(true);
    for (const path of NEVER.filter((value) => value !== "/english" && value !== "/enx")) expect(isEnglishReturn(path, true), String(path)).toBe(false);
  });

  it("for a request that came to another host of an English-host build: only the /en forms", () => {
    on();
    for (const path of PREFIXED) expect(isEnglishReturn(path, false), path).toBe(true);
    for (const path of KOREAN) expect(isEnglishReturn(path, false), path).toBe(false);
  });

  it("isEnglishReturnHere (the payment pages in the browser): from the page's own host, never the build alone", () => {
    on();
    vi.stubGlobal("window", { location: { host: "starlog.studioyeolmae.com" } });
    expect(isEnglishReturnHere("/now")).toBe(true);
    expect(isEnglishReturnHere("//evil.example")).toBe(false);
    // the same build, a page on another host (localhost, a preview): only the /en forms
    vi.stubGlobal("window", { location: { host: "localhost:3100" } });
    expect(isEnglishReturnHere("/now")).toBe(false);
    expect(isEnglishReturnHere("/en/now")).toBe(true);
    // while rendering on the server: no window, no bare path
    vi.stubGlobal("window", undefined);
    expect(isEnglishReturnHere("/now")).toBe(false);
    expect(isEnglishReturnHere("/en/now")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("isEnglishReturnHere with the flag unset: only the /en forms, even on the English host's name (as before)", () => {
    vi.stubGlobal("window", { location: { host: "starlog.studioyeolmae.com" } });
    expect(isEnglishReturnHere("/now")).toBe(false);
    expect(isEnglishReturnHere("/en/now")).toBe(true);
    vi.unstubAllGlobals();
  });
});
