import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "@/next.config";
import { SITE } from "./config";
import { guideIndexPath } from "./guide";
import { APP_SEGMENTS, GUIDE_MOVED_TO_HELP, enHostHeaders, enHostRedirects, enHostRewrites, hostHeaders, hostRedirects, hostRewrites, movedGuideRedirects, offEnHost } from "./hostRoutes";
import { GUIDE_HOST_PAGES } from "./hosts";
import { noindexHeaders } from "./robots";
import { slashRedirect } from "./workerRedirects.mjs";

/**
 * The host rules as production runs them. `next build` turns next.config.ts into the entries of
 * routes-manifest.json (Next's own loader and builder run here), and two matchers apply them the way
 * the two runtimes do: Next's server (resolve-routes.js), and the OpenNext Worker, which has its own
 * copy of the logic (@opennextjs/aws 4.1.6, core/routing/matcher.js: the host regex is tested
 * unanchored and with the port, the manifest regex is tested case-sensitively while the params come
 * from path-to-regexp case-insensitively, a source that matched nothing leaves its params unfilled,
 * the destination is compiled with path-to-regexp's strict segment check, and of the header entries
 * that match, the last one wins a key). A rule has to give the same answer in both, because Next
 * never runs in production: only the Worker does.
 *
 * The rules exist only in the deploy build, NEXT_PUBLIC_SPLIT_HOSTS=1: `wrangler dev`, and so the
 * OpenNext preview and e2e, hands the Worker every request with the first route's host (starlog).
 */

const FLAG = "NEXT_PUBLIC_SPLIT_HOSTS";
const APEX = new URL(SITE.guideUrl).host;
const STARLOG = new URL(SITE.url).host;
const HSTS = "Strict-Transport-Security";
const APP_HSTS = "max-age=63072000; includeSubDomains";
const APEX_HSTS = "max-age=63072000";

const nodeRequire = createRequire(import.meta.url);

type Has = { type: string; key?: string; value?: string };
type Params = Record<string, string | string[]>;
/** One redirect or rewrite of routes-manifest.json, as `next build` writes it. */
interface Entry {
  source: string;
  destination: string;
  regex: string;
  has?: Has[];
  missing?: Has[];
  internal?: boolean;
  statusCode?: number;
}
/** One header entry of routes-manifest.json. */
interface HeaderEntry {
  source: string;
  regex: string;
  headers: Array<{ key: string; value: string }>;
  has?: Has[];
  missing?: Has[];
}

const { default: loadCustomRoutes } = nodeRequire("next/dist/lib/load-custom-routes") as {
  default: (config: unknown) => Promise<{ headers: object[]; redirects: object[]; rewrites: { beforeFiles: object[] } }>;
};
const { buildCustomRoute } = nodeRequire("next/dist/lib/build-custom-route") as {
  buildCustomRoute: (type: "redirect" | "rewrite" | "header", route: object, restrictedRedirectPaths?: string[]) => Entry;
};
const { getPathMatch } = nodeRequire("next/dist/shared/lib/router/utils/path-match") as {
  getPathMatch: (source: string, options: { removeUnnamedParams: boolean; strict: boolean; regexModifier: (regex: string) => string }) => (pathname: string) => false | Params;
};
const { modifyRouteRegex } = nodeRequire("next/dist/lib/redirect-status") as {
  modifyRouteRegex: (regex: string, restrictedPaths?: string[]) => string;
};

/** A custom route's matcher, built the way Next's server builds it (server/lib/router-utils/filesystem.js buildCustomRoute). */
const nextMatcher = (source: string, type: "redirect" | "rewrite" | "header") =>
  getPathMatch(source, { strict: true, removeUnnamedParams: true, regexModifier: (regex) => modifyRouteRegex(regex, type === "redirect" ? ["/_next"] : undefined) });
const { compileNonPath, matchHas, prepareDestination } = nodeRequire("next/dist/shared/lib/router/utils/prepare-destination") as {
  compileNonPath: (value: string, params: Params) => string;
  matchHas: (req: { headers: { host: string } }, query: object, has?: Has[], missing?: Has[]) => false | Params;
  prepareDestination: (args: { appendParamsToQuery: boolean; destination: string; params: Params; query: object }) => {
    parsedDestination: { origin?: string | null; pathname: string };
  };
};
const { match, compile } = nodeRequire("next/dist/compiled/path-to-regexp") as {
  match: (source: string) => (pathname: string) => false | { params: Params };
  compile: (destination: string) => (params: Params) => string;
};

/**
 * routes-manifest.json as `next build` writes it with NEXT_PUBLIC_SPLIT_HOSTS set to `flag` and the two locale flags as
 * given: unset unless named, whatever the shell exports (the gate and deploy.sh unset them too). Afterwards the three are
 * what they were before the call (a test's own stubs included), and nothing else is touched.
 */
async function buildManifest(flag: string, locales: { public?: string; preview?: string; enHost?: string } = {}) {
  const before = [FLAG, "NEXT_PUBLIC_LOCALES", "NEXT_PUBLIC_LOCALES_PREVIEW", "NEXT_PUBLIC_EN_HOST"].map((name) => [name, process.env[name]] as const);
  vi.stubEnv(FLAG, flag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES", locales.public);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", locales.preview);
  vi.stubEnv("NEXT_PUBLIC_EN_HOST", locales.enHost);
  try {
    const custom = await loadCustomRoutes(nextConfig);
    return {
      redirects: custom.redirects.map((route) => buildCustomRoute("redirect", route, ["/_next"])),
      beforeFiles: custom.rewrites.beforeFiles.map((route) => buildCustomRoute("rewrite", route)),
      headers: custom.headers.map((route) => buildCustomRoute("header", route) as unknown as HeaderEntry),
    };
  } finally {
    for (const [name, value] of before) vi.stubEnv(name, value);
  }
}

/** The deploy build. */
const SPLIT = await buildManifest("1");
/** Every other build: next dev, the OpenNext preview, e2e. */
const LOCAL = await buildManifest("");

type Outcome = { status?: number; to: string } | null;

/** OpenNext's host check (routeHasMatcher): the value as a regex against the Host header as it came, port included. */
const hostPasses = (has: Has[] | undefined, host: string) => (has ?? []).every((item) => item.type === "host" && host !== "" && new RegExp(item.value ?? "").test(host));
/** The same check inverted for `missing` (checkHas(matcher, missing, true)): no item may match. */
const hostMissing = (missing: Has[] | undefined, host: string) => (missing ?? []).every((item) => !(item.type === "host" && host !== "" && new RegExp(item.value ?? "").test(host)));

/** Next's server: its matcher, matchHas, prepareDestination, in manifest order. */
function viaNext(entries: Entry[], host: string, pathname: string): Outcome {
  for (const entry of entries) {
    if (entry.internal) continue;
    const params = nextMatcher(entry.source, entry.statusCode ? "redirect" : "rewrite")(pathname);
    if (!params) continue;
    const hasParams = matchHas({ headers: { host } }, {}, entry.has, entry.missing);
    if (!hasParams) continue;
    const { parsedDestination } = prepareDestination({ appendParamsToQuery: false, destination: entry.destination, params: { ...params, ...hasParams }, query: {} });
    return { status: entry.statusCode, to: `${parsedDestination.origin ?? ""}${parsedDestination.pathname}${(parsedDestination as { hash?: string }).hash ?? ""}` };
  }
  return null;
}

/** The OpenNext Worker: the first entry whose regex and host regex pass, params from `match`, destination from `compile`. */
function viaOpenNext(entries: Entry[], host: string, pathname: string): Outcome {
  const entry = entries.find((candidate) => !candidate.internal && new RegExp(candidate.regex).test(pathname) && hostPasses(candidate.has, host) && hostMissing(candidate.missing, host));
  if (!entry) return null;
  const external = /^(https?:\/\/[^/\s?]+)(\/[^?]*)?/.exec(entry.destination);
  const destination = external ? (external[2] ?? "") : entry.destination;
  const matched = match(entry.source)(pathname);
  const params = matched ? matched.params : {};
  const to = Object.keys(params).length > 0 ? compile(destination)(params) : destination;
  return { status: entry.statusCode, to: `${external?.[1] ?? ""}${to}` };
}

type HeaderMap = Record<string, string>;

/** Next's server (resolve-routes.js): every matching entry in order, a later value for a key replacing an earlier one. */
function headersViaNext(entries: HeaderEntry[], host: string, pathname: string): HeaderMap {
  const out: HeaderMap = {};
  for (const entry of entries) {
    const params = nextMatcher(entry.source, "header")(pathname);
    if (!params || !matchHas({ headers: { host } }, {}, entry.has, entry.missing)) continue;
    const fill = (text: string) => (Object.keys(params).length > 0 ? compileNonPath(text, params) : text);
    for (const { key, value } of entry.headers) out[fill(key)] = fill(value);
  }
  return out;
}

/** The OpenNext Worker (getNextConfigHeaders): the same walk with its own regex, host check and compile. */
function headersViaOpenNext(entries: HeaderEntry[], host: string, pathname: string): HeaderMap {
  const out: HeaderMap = {};
  for (const entry of entries) {
    if (!new RegExp(entry.regex).test(pathname) || !hostPasses(entry.has, host) || !hostMissing(entry.missing, host)) continue;
    const matched = match(entry.source)(pathname);
    const fill = (text: string) => (matched && Object.keys(matched.params).length > 0 ? compile(text)(matched.params) : text);
    for (const { key, value } of entry.headers) {
      try {
        out[fill(key)] = fill(value);
      } catch {
        out[key] = value;
      }
    }
  }
  return out;
}

const runtimes = [
  ["Next's server", viaNext],
  ["the OpenNext Worker", viaOpenNext],
] as const;

const headerRuntimes = [
  ["Next's server", headersViaNext],
  ["the OpenNext Worker", headersViaOpenNext],
] as const;

/** Both runtimes must give `expected` for a redirect. */
function expectRedirect(host: string, pathname: string, expected: Outcome, redirects: Entry[] = SPLIT.redirects) {
  for (const [name, run] of runtimes) expect(run(redirects, host, pathname), `${name}: ${host} ${pathname}`).toEqual(expected);
}

/** Both runtimes must give `expected` for a beforeFiles rewrite. */
function expectRewrite(host: string, pathname: string, expected: Outcome, rewrites: Entry[] = SPLIT.beforeFiles) {
  for (const [name, run] of runtimes) expect(run(rewrites, host, pathname), `${name}: ${host} ${pathname}`).toEqual(expected);
}

/** Both runtimes must send `expected` as the HSTS header. */
function expectHsts(host: string, pathname: string, expected: string, headers: HeaderEntry[] = SPLIT.headers) {
  for (const [name, run] of headerRuntimes) expect(run(headers, host, pathname)[HSTS], `${name}: ${host} ${pathname}`).toBe(expected);
}

const to = (status: number, location: string): Outcome => ({ status, to: location });

/** next.config.ts's one rewrite in a build that does not route English (lib/i18n/locales.ts unroutedLocaleRewrites), spelled out. */
const UNROUTED_EN = { source: "/:locale([eE][nN])/:path*", destination: "/_unrouted" };

/** next.config.ts after the /guide rule: the two product entries that have no page of their own. */
const ENTRY_REDIRECTS = [
  { source: "/tarot", destination: "/tarot/new", permanent: true },
  { source: "/saju", destination: "/saju/new", permanent: true },
];

/** First segments the root domain serves itself, in other letter cases (and the guide's path itself). */
const MIXED_CASE = [
  "/Guide",
  "/GUIDE",
  "/GUIDE/",
  "/Guide/tarot",
  "/GUIDE/tarot",
  "/gUiDe/the-fool",
  "/Guide/a/b",
  "/API",
  "/Api/version",
  "/API/a/b",
  "/Cards",
  "/Cards/major-00-fool.webp",
  "/CARDS/x.webp",
  "/OG",
  "/Og/x",
  "/_Next",
  "/_Next/static/a.js",
  "/_NEXT/static/media/font.woff2",
  "/Opengraph-Image",
  "/OPENGRAPH-IMAGE",
  "/Contact",
  "/PRIVACY",
  "/Privacy/",
  "/Terms",
  "/TERMS/x",
];

// What follows is the deploy build's, without locale flags (deploy.sh unsets them); the block for the other builds turns the flag off again.
beforeEach(() => {
  vi.stubEnv(FLAG, "1");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
  vi.stubEnv("NEXT_PUBLIC_EN_HOST", undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("the rules (NEXT_PUBLIC_SPLIT_HOSTS=1, the deploy build)", () => {
  it("rewrite the root domain's / to the tarot tab, so it shows the guide index at the same address", () => {
    expect(hostRewrites()).toEqual([{ source: "/", has: [{ type: "host", value: expect.any(String) }], destination: "/guide/tarot" }]);
    expect(hostRewrites()[0]?.destination).toBe(guideIndexPath("tarot"));
  });

  it("send /guide and the tarot tab to the root domain's / for good (308), the app's other /guide pages to the same path there (308), the root domain's known app paths to the app for good (308) and any other path for now (307)", () => {
    const redirects = hostRedirects();
    expect(redirects.filter((rule) => rule.permanent)).toHaveLength(redirects.length - 1);
    expect(redirects.at(-1)?.permanent).toBe(false);
    expect(redirects.at(-1)?.destination.startsWith(`${SITE.url}/`)).toBe(true);
    // The known app paths, just ahead of the catch-all.
    expect(redirects.at(-2)?.permanent).toBe(true);
    expect(redirects.at(-2)?.destination).toBe(redirects.at(-1)?.destination);
    // The root domain's /about goes to the guide's own 가이드 소개, ahead of the known app paths.
    expect(redirects.at(-3)).toMatchObject({ destination: "/guide/about", permanent: true });
    for (const rule of redirects.slice(0, -3).filter((r) => r.permanent)) {
      expect(rule.source.startsWith("/guide")).toBe(true);
      expect(rule.destination === "/" || rule.destination.startsWith(`${SITE.guideUrl}/`), rule.destination).toBe(true);
    }
    // The guide's home is the root domain's "/": /guide and the tarot tab go there from either host.
    const home = redirects.filter((rule) => rule.source === "/guide" || rule.source === guideIndexPath("tarot"));
    expect(home).toHaveLength(4);
    for (const rule of home) expect(["/", `${SITE.guideUrl}/`]).toContain(rule.destination);
  });

  it("send HSTS without includeSubDomains, with the max-age given, on the root domain only", () => {
    expect(hostHeaders(APEX_HSTS)).toEqual([{ source: "/:path*", has: [{ type: "host", value: expect.any(String) }], headers: [{ key: HSTS, value: APEX_HSTS }] }]);
    expect(hostHeaders(APEX_HSTS)[0]?.has).toEqual(hostRewrites()[0]?.has);
  });

  it("steer clear of what the OpenNext Worker rewrites or ignores: (.) escapes in a source, named groups in a host value", () => {
    for (const rule of [...hostRedirects(), ...hostRewrites(), ...hostHeaders(APEX_HSTS)]) {
      expect(rule.source, rule.source).not.toMatch(/\(\.{1,3}\)/);
      for (const has of rule.has) expect(has.value, has.value).not.toContain("(?<");
    }
  });

  it("match a host exactly, with or without a port, read either way: as it came, port included (OpenNext), or anchored without the port (Next)", () => {
    const values = [...new Set([...hostRedirects(), ...hostRewrites(), ...hostHeaders(APEX_HSTS)].flatMap((rule) => rule.has.map((has) => has.value)))];
    expect(values).toHaveLength(2);
    // The Worker tests a value against the Host header as it came; Next drops the port, lowercases the host and anchors the value.
    const readings = [
      (value: string, host: string) => host !== "" && new RegExp(value).test(host),
      (value: string, host: string) => new RegExp(`^${value}$`).test(host.split(":", 1)[0]?.toLowerCase() ?? ""),
    ];
    const matched = (host: string) => readings.map((reads) => values.filter((value) => reads(value, host)));
    const [apexValue] = matched(APEX)[0] ?? [];
    const [starlogValue] = matched(STARLOG)[0] ?? [];
    expect(apexValue).not.toBe(starlogValue);
    for (const host of [APEX, `${APEX}:443`, `${APEX}:8443`]) expect(matched(host), host).toEqual([[apexValue], [apexValue]]);
    for (const host of [STARLOG, `${STARLOG}:443`]) expect(matched(host), host).toEqual([[starlogValue], [starlogValue]]);
    const others = [
      "localhost:3100",
      "localhost:8787",
      "127.0.0.1:3100",
      "starlog.example.workers.dev",
      "evil-yeolmaeapps.kr",
      "evil-yeolmaeapps.kr:443",
      "yeolmaeapps.kr.example.com",
      "yeolmaeapps.kr.example.com:443",
      "starlog.yeolmaeapps.kr.example.com",
      "xyeolmaeapps.kr",
      "yeolmaeappsxkr",
      "",
    ];
    for (const host of others) expect(matched(host), host).toEqual([[], []]);
  });
});

describe("on https://yeolmaeapps.kr", () => {
  it("shows the guide index at /, without changing the address", () => {
    expectRedirect(APEX, "/", null);
    expectRewrite(APEX, "/", { to: "/guide/tarot" });
    expectRewrite(APEX, "/guide/tarot", null);
    expectRewrite(APEX, "/me", null);
  });

  it("sends the app's known paths to the same path on the app host for good (308), in any letter case", () => {
    const known = ["/tarot/new", "/saju/new", "/tarot/new/situation", "/saju/chart", "/me", "/story", "/faq", "/now", "/today", "/pricing", "/b/ABC234", "/ranking/aries", "/invite/abc_DEF-123", "/TAROT/new", "/Pricing", "/tarot", "/saju", "/refund"];
    for (const path of [...known, "/2027-keyword/gap-ja", "/birth-card/the-fool", "/premium/match", "/login", "/help", "/how", "/evidence", "/lucky", "/bonds", "/s/abc", "/chapter/x", "/pay/success", "/owner"]) {
      expectRedirect(APEX, path, to(308, `${SITE.url}${path}`));
    }
  });

  it("sends any other path to the same path on the app host for now (307): the root domain may get pages of its own", () => {
    for (const path of ["/guidebook", "/apiary", "/tarotx", "/me2", "/2027", "/dev/characters", "/x/y"]) expectRedirect(APEX, path, to(307, `${SITE.url}${path}`));
    // Only the three pages below are the root domain's own: a name that merely starts with one is an app path.
    for (const path of ["/aboutus", "/privacy-policy", "/terms-of-use"]) expectRedirect(APEX, path, to(307, `${SITE.url}${path}`));
    expectRedirect(APEX, "/한글/경로", to(307, `${SITE.url}/한글/경로`));
    expectRedirect(APEX, "/%ED%95%9C/x", to(307, `${SITE.url}/%ED%95%9C/x`));
  });

  it("serves the guide, Next's files and API, the crawler files, and the assets the guide pages load itself", () => {
    const own = [
      "/guide/saju",
      "/guide/the-fool",
      "/_next/static/chunks/0a1b2c.js",
      "/_next/static/media/font.woff2",
      "/api/version",
      "/api/anything/deep",
      "/robots.txt",
      "/sitemap.xml",
      "/ads.txt",
      "/llms.txt",
      "/llms-full.txt",
      "/rss.xml",
      "/favicon.ico",
      "/icon.png",
      "/apple-icon.png",
      "/manifest.webmanifest",
      "/logo.png",
      "/contact",
      "/privacy",
      "/terms",
      "/privacy/anything",
      "/74d8adb0a0b4d02a28602f80b163bf31.txt",
      "/.well-known/security.txt",
      "/opengraph-image",
      "/og/anything",
      "/cards/major-00-fool.webp",
      "/cards/major-00-fool-sm.webp",
      "/cards/starlog/major-00-fool.webp",
      "/cards/starlog/manifest.json",
      "/cards/backs/constellation.webp",
      "/cards/backs/constellation-sm.webp",
    ];
    for (const path of own) expectRedirect(APEX, path, null);
  });

  it("serves those paths itself in any letter case too, instead of sending them to the app", () => {
    const home = /^\/guide(?:\/tarot)?\/?$/i;
    for (const path of MIXED_CASE.filter((path) => !home.test(path))) expectRedirect(APEX, path, null);
    // /Guide and /Guide/tarot: the Worker, which matches the manifest case-sensitively, leaves them
    // alone; Next's own matcher ignores case and may send them to the guide's home. Never to the app.
    for (const path of MIXED_CASE.filter((path) => home.test(path))) {
      expect(viaOpenNext(SPLIT.redirects, APEX, path), path).toBeNull();
      expect(viaNext(SPLIT.redirects, APEX, path)?.to.startsWith(SITE.url) ?? false, path).toBe(false);
    }
  });

  it("sends the two app manuals that left the guide to their cards on the app's /help for good (308), in one hop", () => {
    expectRedirect(APEX, "/guide/now-card-how-to", to(308, `${SITE.url}/help#tarot-now-guide`));
    expectRedirect(APEX, "/guide/bond-score", to(308, `${SITE.url}/help#bonds-score`));
    expectRedirect(`${APEX}:443`, "/guide/bond-score", to(308, `${SITE.url}/help#bonds-score`));
  });

  it("sends /guide and the tarot tab to its own / for good (308), in one hop", () => {
    expectRedirect(APEX, "/guide", to(308, "/"));
    expectRedirect(APEX, "/guide/tarot", to(308, "/"));
    expectRedirect(APEX, "/guide/saju", null);
    expectRedirect(APEX, "/guide/the-fool", null);
  });
});

describe("on https://starlog.yeolmaeapps.kr", () => {
  it("sends every /guide page to the same path on the root domain for good (308), and /guide and the tarot tab straight to its /", () => {
    expectRedirect(STARLOG, "/guide", to(308, `${SITE.guideUrl}/`));
    expectRedirect(STARLOG, "/guide/tarot", to(308, `${SITE.guideUrl}/`));
    expectRedirect(STARLOG, "/guide/saju", to(308, `${SITE.guideUrl}/guide/saju`));
    expectRedirect(STARLOG, "/guide/the-fool", to(308, `${SITE.guideUrl}/guide/the-fool`));
    expectRedirect(STARLOG, "/guide/a/b", to(308, `${SITE.guideUrl}/guide/a/b`));
  });

  it("sends the two app manuals that left the guide straight to their cards on /help (308), not through the root domain", () => {
    expectRedirect(STARLOG, "/guide/now-card-how-to", to(308, `${SITE.url}/help#tarot-now-guide`));
    expectRedirect(STARLOG, "/guide/bond-score", to(308, `${SITE.url}/help#bonds-score`));
  });

  it("sends /tarot and /saju, which have no page, to their entry for good (308)", () => {
    expectRedirect(STARLOG, "/tarot", to(308, "/tarot/new"));
    expectRedirect(STARLOG, "/saju", to(308, "/saju/new"));
    expectRedirect(`${STARLOG}:443`, "/tarot", to(308, "/tarot/new"));
  });

  it("leaves everything else alone, files and the API included", () => {
    for (const path of ["/", "/tarot/new", "/saju/new", "/me", "/story", "/faq", "/guidebook", "/api/version", "/robots.txt", "/sitemap.xml", "/rss.xml", "/llms.txt", "/opengraph-image", "/cards/major-00-fool.webp", "/_next/static/a.js"]) {
      expectRedirect(STARLOG, path, null);
    }
    expectRewrite(STARLOG, "/", null);
  });
});

describe("with a port in the Host header", () => {
  it("still knows the two hosts", () => {
    expectRedirect(`${APEX}:443`, "/me", to(308, `${SITE.url}/me`));
    expectRedirect(`${APEX}:443`, "/guide/saju", null);
    expectRedirect(`${APEX}:443`, "/guide/tarot", to(308, "/"));
    expectRewrite(`${APEX}:443`, "/", { to: "/guide/tarot" });
    expectRedirect(`${STARLOG}:443`, "/guide", to(308, `${SITE.guideUrl}/`));
    expectRedirect(`${STARLOG}:443`, "/guide/the-fool", to(308, `${SITE.guideUrl}/guide/the-fool`));
    expectRedirect(`${STARLOG}:443`, "/me", null);
  });

  it("and no other", () => {
    for (const host of ["evil-yeolmaeapps.kr:443", "yeolmaeapps.kr.example.com:443", "starlog.example.workers.dev:443", "localhost:8787"]) {
      for (const path of ["/me", "/guide/tarot", "/tarot/new"]) expectRedirect(host, path, null);
      expectRewrite(host, "/", null);
    }
  });
});

describe("Location headers", () => {
  it("never carry an unfilled :param, whatever the host, path or letter case", () => {
    const paths = [...MIXED_CASE, "/", "/me", "/tarot/new", "/guide", "/guide/tarot", "/guide/a/b", "/api/version", "/robots.txt", "/TAROT/new", "/guidebook"];
    for (const host of [APEX, STARLOG, `${APEX}:443`, `${STARLOG}:443`]) {
      for (const path of paths) {
        for (const [name, run] of runtimes) expect(run(SPLIT.redirects, host, path)?.to ?? "", `${name}: ${host} ${path}`).not.toMatch(/\/:/);
      }
    }
  });
});

describe("X-Robots-Tag on the share images", () => {
  const ROBOTS_TAG = "X-Robots-Tag";
  const IMAGES = ["/api/og/2027-keyword/gap-ja", "/api/og/birth-card/the-fool", "/api/og/share/abc", "/api/og/bonds/x", "/api/og/invite/ABC234", "/api/og/lucky", "/api/og/premium"];
  // /opengraph-image too: the shared brand picture is the guide articles' Article image, so it must stay indexable (SEO audit 2026-10-27).
  const PAGES = ["/", "/2027-keyword/gap-ja", "/birth-card/the-fool", "/api/version", "/api/other", "/guide/tarot", "/tarot/new", "/opengraph-image", "/opengraph-image-x", "/og"];

  it("sends noindex with every share image on both hosts, in Next's server and the Worker alike", () => {
    for (const [name, run] of headerRuntimes) {
      for (const host of [STARLOG, APEX, "localhost:8787"]) {
        for (const path of IMAGES) expect(run(SPLIT.headers, host, path)[ROBOTS_TAG], `${name}: ${host} ${path}`).toBe("noindex");
      }
    }
  });

  it("leaves pages and the other API routes alone", () => {
    for (const [name, run] of headerRuntimes) {
      for (const path of PAGES) expect(run(SPLIT.headers, STARLOG, path)[ROBOTS_TAG], `${name}: ${path}`).toBeUndefined();
    }
  });

  it("is sent by the local build too (no host rule), so the preview and e2e see what production sends", () => {
    for (const [name, run] of headerRuntimes) expect(run(LOCAL.headers, "localhost:8787", "/api/og/lucky")[ROBOTS_TAG], name).toBe("noindex");
  });
});

describe("HSTS", () => {
  it("drops includeSubDomains on the root domain, everywhere on it, port or not", () => {
    for (const path of ["/", "/guide/tarot", "/guide/the-fool", "/robots.txt", "/sitemap.xml", "/ads.txt", "/api/version", "/_next/static/a.js", "/me"]) {
      expectHsts(APEX, path, APEX_HSTS);
      expectHsts(`${APEX}:443`, path, APEX_HSTS);
    }
  });

  it("keeps the app's header on the app host and on every other host", () => {
    for (const host of [STARLOG, `${STARLOG}:443`, "localhost:8787", "evil-yeolmaeapps.kr", "yeolmaeapps.kr.example.com"]) {
      for (const path of ["/", "/guide/tarot", "/me", "/api/version"]) expectHsts(host, path, APP_HSTS);
    }
  });

  it("changes nothing else: the root domain gets every other security header the app host gets", () => {
    for (const [name, run] of headerRuntimes) {
      for (const path of ["/", "/guide/tarot"]) {
        const apex = run(SPLIT.headers, APEX, path);
        const app = run(SPLIT.headers, STARLOG, path);
        expect(apex["X-Frame-Options"], name).toBe("DENY");
        expect({ ...apex, [HSTS]: "" }, `${name}: ${path}`).toEqual({ ...app, [HSTS]: "" });
      }
    }
  });
});

describe("without NEXT_PUBLIC_SPLIT_HOSTS (next dev, the OpenNext preview, e2e)", () => {
  beforeEach(() => vi.stubEnv(FLAG, ""));

  it("has no host rules at all", async () => {
    expect(hostRedirects()).toEqual([]);
    expect(hostRewrites()).toEqual([]);
    expect(hostHeaders(APEX_HSTS)).toEqual([]);
    expect(await nextConfig.redirects?.()).toEqual([...movedGuideRedirects(), { source: "/guide", destination: "/guide/tarot", permanent: true }, ...ENTRY_REDIRECTS]);
    // The one rewrite left is not a host rule: this build does not route English (lib/i18n/locales.ts unroutedLocaleRewrites).
    expect(await nextConfig.rewrites?.()).toEqual({ beforeFiles: [UNROUTED_EN], afterFiles: [], fallback: [] });
    expect(await nextConfig.headers?.()).toHaveLength(1 + noindexHeaders().length);
    expect(LOCAL.beforeFiles.map(({ source, destination }) => ({ source, destination }))).toEqual([UNROUTED_EN]);
    expect(LOCAL.beforeFiles.filter((entry) => entry.has)).toEqual([]);
    expect(LOCAL.redirects.filter((entry) => !entry.internal).map((entry) => entry.source)).toEqual([...Object.keys(GUIDE_MOVED_TO_HELP), "/guide", "/tarot", "/saju"]);
    expect(LOCAL.headers.filter((entry) => entry.has)).toEqual([]);
  });

  it("serves every /guide page in place on the host wrangler dev hands the Worker (starlog), and on every other host", () => {
    for (const host of [STARLOG, APEX, "localhost:8787", "localhost:3100", "example.com"]) {
      for (const path of ["/guide/tarot", "/guide/saju", "/guide/the-fool", "/me", "/tarot/new", "/Guide/tarot"]) expectRedirect(host, path, null, LOCAL.redirects);
      expectRedirect(host, "/guide", to(308, "/guide/tarot"), LOCAL.redirects);
      expectRedirect(host, "/tarot", to(308, "/tarot/new"), LOCAL.redirects);
      expectRedirect(host, "/saju", to(308, "/saju/new"), LOCAL.redirects);
      // The two moved app manuals go to /help on the one origin.
      expectRedirect(host, "/guide/now-card-how-to", to(308, "/help#tarot-now-guide"), LOCAL.redirects);
      expectRedirect(host, "/guide/bond-score", to(308, "/help#bonds-score"), LOCAL.redirects);
      expectRewrite(host, "/", null, LOCAL.beforeFiles);
      expectHsts(host, "/guide/tarot", APP_HSTS, LOCAL.headers);
    }
  });
});

describe("on every other host, with the flag on", () => {
  it("applies none of the host rules: / is the app's own page, and /guide pages are served in place", () => {
    for (const host of ["localhost:3100", "localhost:8787", "127.0.0.1:3100", "starlog.example.workers.dev", "evil-yeolmaeapps.kr", "yeolmaeapps.kr.example.com"]) {
      for (const path of ["/tarot/new", "/me", "/guide/tarot", "/guide/the-fool", "/robots.txt"]) expectRedirect(host, path, null);
      expectRewrite(host, "/", null);
      // The rule that has always been there keeps working everywhere.
      expectRedirect(host, "/guide", to(308, "/guide/tarot"));
    }
  });
});

describe("next.config.ts", () => {
  it("hands Next the moved guide pages first, then the host rules ahead of the existing /guide rule, the apex rewrite (then the unrouted English one) before the files, and the apex HSTS after the global headers", async () => {
    expect(await nextConfig.redirects?.()).toEqual([...movedGuideRedirects(), ...hostRedirects(), { source: "/guide", destination: "/guide/tarot", permanent: true }, ...ENTRY_REDIRECTS]);
    expect(await nextConfig.rewrites?.()).toEqual({ beforeFiles: [...hostRewrites(), UNROUTED_EN], afterFiles: [], fallback: [] });
    const headers = (await nextConfig.headers?.()) ?? [];
    expect(headers).toHaveLength(2 + noindexHeaders().length);
    expect(headers[0]?.headers).toContainEqual({ key: HSTS, value: APP_HSTS });
    expect(headers.slice(1, -noindexHeaders().length)).toEqual(hostHeaders(APEX_HSTS));
    expect(headers.slice(-noindexHeaders().length)).toEqual(noindexHeaders());
  });

  it("sends /en and /en/… to a path no route matches (the Korean 404) in a build that does not route English, in both runtimes; an English build keeps them", async () => {
    for (const path of ["/en", "/en/now", "/en/saju/chart"]) expectRewrite(STARLOG, path, { to: "/_unrouted" }, LOCAL.beforeFiles);
    for (const path of ["/english", "/enx", "/now", "/"]) expectRewrite(STARLOG, path, null, LOCAL.beforeFiles);
    const english = await buildManifest("", { preview: "en" });
    for (const path of ["/en", "/en/now"]) expectRewrite(STARLOG, path, null, english.beforeFiles);
    // buildManifest puts back what it changed: this test's flags are the beforeEach ones again, not the shell's.
    expect([process.env[FLAG], process.env.NEXT_PUBLIC_LOCALES, process.env.NEXT_PUBLIC_LOCALES_PREVIEW]).toEqual(["1", undefined, undefined]);
  });

  it("sends /EN and /En/now there too, in both runtimes: Next's matcher ignores letter case and the Worker's regex does not, so the source spells both cases", () => {
    for (const path of ["/EN", "/En", "/eN/now", "/En/now", "/EN/saju/chart"]) expectRewrite(STARLOG, path, { to: "/_unrouted" }, LOCAL.beforeFiles);
    for (const path of ["/ENGLISH", "/Enx", "/E", "/N"]) expectRewrite(STARLOG, path, null, LOCAL.beforeFiles);
  });

  it("adds no English rewrite in a build where English is public (NEXT_PUBLIC_LOCALES=en)", async () => {
    const pub = await buildManifest("", { public: "en" });
    expect(pub.beforeFiles).toEqual([]);
    for (const path of ["/en", "/en/now", "/EN"]) expectRewrite(STARLOG, path, null, pub.beforeFiles);
  });

  it("in the deploy build, rewrites the root domain's / first and /en after it; /en on the root domain goes to the app host for now (307), which rewrites it", () => {
    expect(SPLIT.beforeFiles.map(({ source, destination, has }) => ({ source, destination, hosts: has?.length ?? 0 }))).toEqual([
      { source: "/", destination: guideIndexPath("tarot"), hosts: 1 },
      { ...UNROUTED_EN, hosts: 0 },
    ]);
    expectRewrite(APEX, "/", { to: guideIndexPath("tarot") });
    for (const path of ["/en", "/en/now", "/EN"]) {
      // The app host: no redirect, then the English rewrite to the Korean 404.
      expectRedirect(STARLOG, path, null);
      expectRewrite(STARLOG, path, { to: "/_unrouted" });
      // The root domain: the redirects come before the rewrites in both runtimes, and "en" is neither one of its own
      // segments nor a known app one, so the catch-all sends it to the same path on the app host for now.
      expectRedirect(APEX, path, to(307, `${SITE.url}${path}`));
    }
  });

  it("loads the rules through relative imports only: its loader has no '@/' alias", () => {
    for (const file of ["hostRoutes.ts", "hosts.ts", "config.ts", "robots.ts", "i18n/locales.ts"]) {
      expect(readFileSync(new URL(`./${file}`, import.meta.url), "utf8"), file).not.toMatch(/from\s+["']@\//);
    }
  });
});

/** The folders of the first URL segment: those at the top of `dir`, and at the top of each route group in it, nested groups included. */
function topFolders(dir: URL): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => (entry.name.startsWith("(") ? [entry.name, ...topFolders(new URL(`${entry.name}/`, dir))] : [entry.name]));
}

describe("/_unrouted, where a build that does not route English sends /en", () => {
  it("is matched by nothing: no file in public/, no dynamic or catch-all segment at the top of app/ or of any route group in it, at any depth", () => {
    expect(readdirSync(new URL("../public", import.meta.url)).filter((name) => name.startsWith("_unrouted"))).toEqual([]);
    const folders = topFolders(new URL("../app/", import.meta.url));
    expect(folders).toEqual(expect.arrayContaining(["(ko)", "(intl)", "en"]));
    expect(folders.filter((name) => name.startsWith("["))).toEqual([]);
  });

  it("would see a dynamic segment in a route group inside a route group, and only at the top of the URL", () => {
    const app = mkdtempSync(join(tmpdir(), "starlog-app-"));
    try {
      mkdirSync(join(app, "(ko)", "(group)", "[slug]"), { recursive: true });
      mkdirSync(join(app, "(ko)", "now", "[id]"), { recursive: true });
      expect(topFolders(pathToFileURL(`${app}/`)).filter((name) => name.startsWith("["))).toEqual(["[slug]"]);
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  });
});

describe("wrangler.jsonc", () => {
  it("serves the app, the root domain and the English host from the one Worker, as custom domains", () => {
    const raw = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
    const { routes } = JSON.parse(raw) as { routes: Array<{ pattern: string; custom_domain: boolean }> };
    expect(routes).toEqual([
      { pattern: STARLOG, custom_domain: true },
      { pattern: APEX, custom_domain: true },
      // The English host (owner decision 2026-12-15): a subdomain only, never the apex studioyeolmae.com (the owner's portfolio).
      { pattern: "starlog.studioyeolmae.com", custom_domain: true },
    ]);
    expect(routes.map((r) => r.pattern)).not.toContain("studioyeolmae.com");
  });
});

describe("the root domain's own pages: the two policies and 문의", () => {
  it("are served on https://yeolmaeapps.kr itself, so the domain AdSense reviews carries them, in any letter case", () => {
    for (const path of ["/contact", "/privacy", "/terms", "/Contact", "/PRIVACY", "/Terms"]) expectRedirect(APEX, path, null);
    expectRedirect(`${APEX}:443`, "/privacy", null);
    // On the app host too: one page, each host's copy its own canonical.
    expectRedirect(STARLOG, "/contact", null);
  });

  it("send the root domain's /about to the guide's own 가이드 소개 for good (308), in any letter case: the app's /about introduces the app", () => {
    for (const path of ["/about", "/About", "/ABOUT"]) expectRedirect(APEX, path, to(308, "/guide/about"));
    expectRedirect(STARLOG, "/about", null);
  });

  it("take nothing else with them: the other policy and service pages still go to the app host", () => {
    for (const path of ["/refund", "/pricing", "/how", "/evidence", "/help", "/faq"]) expectRedirect(APEX, path, to(308, `${SITE.url}${path}`));
  });

  it("leave the app's own first segments to APP_SEGMENTS: every page directory under app/(ko) but the guide, the API, these three and dev-only pages", () => {
    const dirs = readdirSync(new URL("../app/(ko)", import.meta.url), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.includes("."))
      .map((entry) => entry.name);
    expect([...APP_SEGMENTS].sort()).toEqual(dirs.filter((name) => !["guide", "api", "dev", ...GUIDE_HOST_PAGES.map((path) => path.slice(1))].includes(name)).sort());
  });

  it("are the same pages lib/hosts.ts says a guide page may link on its own host", () => {
    expect([...GUIDE_HOST_PAGES]).toEqual(["/privacy", "/terms", "/contact"]);
  });
});

/**
 * What OpenNext's routing does with a URL, in its own order (@opennextjs/aws 4.1.6, core/routing/matcher.js
 * handleRedirects): a trailing slash is stripped with a 308 *before* the manifest's redirects are looked at,
 * so a rule written for the slash form is never reached. Then the redirects, from the manifest `next build` writes.
 */
function openNext(request: Request): Response {
  const url = new URL(request.url);
  if (url.pathname !== "/" && url.pathname.endsWith("/") && !url.pathname.startsWith("/api/")) {
    url.pathname = url.pathname.slice(0, -1);
    return new Response(null, { status: 308, headers: { location: url.toString() } });
  }
  const hit = viaOpenNext(SPLIT.redirects, url.host, url.pathname);
  if (hit?.status) return new Response(null, { status: hit.status, headers: { location: new URL(hit.to, url).toString() } });
  return new Response("page", { status: 200 });
}

/** The redirects a client follows from `address` to a page, as [status, location]. */
async function hopsFrom(address: string, serve: (request: Request) => Promise<Response> | Response): Promise<Array<[number, string]>> {
  const hops: Array<[number, string]> = [];
  let next = address;
  for (let i = 0; i < 6; i++) {
    const response = await serve(new Request(next));
    const location = response.headers.get("location");
    if (!location) return hops;
    hops.push([response.status, location]);
    next = location;
  }
  throw new Error(`redirect loop from ${address}`);
}

/** What worker.mjs does with a request it does not redirect to https: the slash redirect if there is one, else OpenNext. */
const viaWorker = async (request: Request) => (await slashRedirect(request, app)) ?? app(request);

const app = vi.fn(async (request: Request) => openNext(request));

describe("trailing-slash URLs (the Worker in front of OpenNext)", () => {
  beforeEach(() => {
    app.mockClear();
  });

  it("take two hops through OpenNext alone: it strips the slash first, then the host rule fires", async () => {
    expect(await hopsFrom(`https://${STARLOG}/guide/the-hermit/`, openNext)).toEqual([
      [308, `https://${STARLOG}/guide/the-hermit`],
      [308, `${SITE.guideUrl}/guide/the-hermit`],
    ]);
  });

  it("take one with the Worker: the redirect for the slash-less address is the first answer", async () => {
    const one = (location: string, status = 308): Array<[number, string]> => [[status, location]];
    const cases: Array<[string, Array<[number, string]>]> = [
      // the app host sends its guide pages to the root domain
      [`https://${STARLOG}/guide/the-hermit/`, one(`${SITE.guideUrl}/guide/the-hermit`)],
      [`https://${STARLOG}/guide/saju/`, one(`${SITE.guideUrl}/guide/saju`)],
      [`https://${STARLOG}/guide/`, one(`${SITE.guideUrl}/`)],
      [`https://${STARLOG}/guide/tarot/`, one(`${SITE.guideUrl}/`)],
      // the root domain: the guide's home is its /, and an app page goes to the app host
      [`https://${APEX}/guide/`, one(`${SITE.guideUrl}/`)],
      [`https://${APEX}/guide/tarot/`, one(`${SITE.guideUrl}/`)],
      [`https://${APEX}/pricing/`, one(`${SITE.url}/pricing`)],
      [`https://${APEX}/tarot/new/`, one(`${SITE.url}/tarot/new`)],
      [`https://${APEX}/guidebook/`, one(`${SITE.url}/guidebook`, 307)],
      // an app manual that left the guide, from either host
      [`https://${APEX}/guide/bond-score/`, one(`${SITE.url}/help#bonds-score`)],
      [`https://${STARLOG}/guide/now-card-how-to/`, one(`${SITE.url}/help#tarot-now-guide`)],
    ];
    for (const [address, expected] of cases) {
      const hops = await hopsFrom(address, viaWorker);
      // The chain ends on a page: the redirect that is the first answer is also the last.
      expect(hops, address).toEqual(expected);
    }
  });

  it("still strip the slash when the slash-less address is a page (the app host's own, or the root domain's guide)", async () => {
    expect(await hopsFrom(`https://${STARLOG}/pricing/`, viaWorker)).toEqual([[308, `https://${STARLOG}/pricing`]]);
    expect(await hopsFrom(`https://${APEX}/guide/saju/`, viaWorker)).toEqual([[308, `https://${APEX}/guide/saju`]]);
    expect(await hopsFrom(`https://${APEX}/contact/`, viaWorker)).toEqual([[308, `https://${APEX}/contact`]]);
  });

  it("ask OpenNext for the slash-less address with the query kept, as a request of the same kind", async () => {
    await viaWorker(new Request(`https://${STARLOG}/guide/the-hermit/?a=1&b=%EA%B0%80`, { headers: { "accept-language": "ko" } }));
    const asked = app.mock.calls[0]?.[0] as Request;
    expect(asked.url).toBe(`https://${STARLOG}/guide/the-hermit?a=1&b=%EA%B0%80`);
    expect(asked.method).toBe("GET");
    expect(asked.headers.get("accept-language")).toBe("ko");
  });

  it("leave what is not a page request to OpenNext as it came: other methods, the API, and the root", async () => {
    for (const request of [
      new Request(`https://${APEX}/pricing/`, { method: "POST", body: "x" }),
      new Request(`https://${STARLOG}/api/version/`),
      new Request(`https://${STARLOG}/`),
      new Request(`https://${APEX}/`),
    ]) {
      app.mockClear();
      await viaWorker(request);
      expect(app, request.url).toHaveBeenCalledTimes(1);
      expect(app.mock.calls[0]?.[0].url, request.url).toBe(request.url);
    }
  });

  it("pass a page without a slash straight through, asking OpenNext once", async () => {
    const response = await viaWorker(new Request(`https://${APEX}/guide/saju`));
    expect(response.status).toBe(200);
    expect(app).toHaveBeenCalledTimes(1);
  });
});

/**
 * The English host (owner decision 2026-12-15, lib/i18n/enHost.ts): starlog.studioyeolmae.com serves app/(intl)/en at bare
 * paths. Only in a build with NEXT_PUBLIC_EN_HOST, split hosts and English routed; every other build's manifest is the one
 * the blocks above test.
 */
const EN_HOST = "starlog.studioyeolmae.com";
const EN_ORIGIN = `https://${EN_HOST}`;
/** The deploy build of the English preview (noindex) with the English host. */
const EN = await buildManifest("1", { preview: "en", enHost: EN_HOST });
/** The same once English is public. */
const EN_PUBLIC = await buildManifest("1", { public: "en", enHost: EN_HOST });
/** The English preview without the English host: what deploy.sh builds today. */
const PREVIEW = await buildManifest("1", { preview: "en" });

describe("the English host (NEXT_PUBLIC_EN_HOST)", () => {
  const ROBOTS_TAG = "X-Robots-Tag";

  /** Next's server applies every beforeFiles rule in turn to what the last one wrote; the Worker stops at the first. */
  function chainViaNext(entries: Entry[], host: string, pathname: string): string {
    let current = pathname;
    for (const entry of entries) {
      const hit = viaNext([entry], host, current);
      if (hit) current = hit.to;
    }
    return current;
  }

  /** Both runtimes, a rewrite: the Worker's one match and Next's whole chain must land on the same path. */
  function expectEnRewrite(host: string, pathname: string, expected: string | null, rewrites: Entry[] = EN.beforeFiles) {
    expect(viaOpenNext(rewrites, host, pathname)?.to ?? null, `the OpenNext Worker: ${host} ${pathname}`).toBe(expected);
    expect(viaNext(rewrites, host, pathname)?.to ?? null, `Next's server (first match): ${host} ${pathname}`).toBe(expected);
    expect(chainViaNext(rewrites, host, pathname), `Next's server (chain): ${host} ${pathname}`).toBe(expected ?? pathname);
  }

  const APP_PATHS = [
    "/",
    ...APP_SEGMENTS.flatMap((segment) => [`/${segment}`, `/${segment}/x`, `/${segment}/x/y`]),
    "/guide",
    "/guide/tarot",
    "/guide/saju",
    "/guide/the-fool",
    "/guide/now-card-how-to",
    "/guide/bond-score",
    "/privacy",
    "/terms",
    "/contact",
    "/api/version",
    "/robots.txt",
    "/sitemap.xml",
    "/llms.txt",
    "/opengraph-image",
    "/cards/major-00-fool.webp",
    "/_next/static/a.js",
    "/english",
    "/enx",
  ];

  it("is off without the flag, without split hosts or without English routed: the manifests are the ones above", async () => {
    expect(enHostRedirects()).toEqual([]);
    expect(enHostRewrites()).toEqual([]);
    expect(enHostHeaders()).toEqual([]);
    expect(offEnHost()).toEqual({});
    expect(movedGuideRedirects().every((rule) => !("missing" in rule))).toBe(true);
    const unrouted = await buildManifest("1", { enHost: EN_HOST });
    const local = await buildManifest("", { preview: "en", enHost: EN_HOST });
    const empty = await buildManifest("1", { preview: "en", enHost: "" });
    expect(unrouted).toEqual(SPLIT);
    expect(local).toEqual(await buildManifest("", { preview: "en" }));
    expect(empty).toEqual(PREVIEW);
  });

  it("changes nothing on starlog and the root domain but /en: every app path, guide path, file and the API answer as before", () => {
    for (const host of [STARLOG, `${STARLOG}:443`, APEX]) {
      for (const path of APP_PATHS) {
        for (const [name, run] of runtimes) {
          expect(run(EN.redirects, host, path), `${name} redirect: ${host} ${path}`).toEqual(run(PREVIEW.redirects, host, path));
          expect(run(EN.beforeFiles, host, path), `${name} rewrite: ${host} ${path}`).toEqual(run(PREVIEW.beforeFiles, host, path));
        }
        for (const [name, run] of headerRuntimes) expect(run(EN.headers, host, path), `${name} headers: ${host} ${path}`).toEqual(run(PREVIEW.headers, host, path));
      }
    }
  });

  it("sends starlog's /en and /en/… to the same page on the English host, 307 while English is a preview, query kept by the runtimes", () => {
    expectRedirect(STARLOG, "/en", to(307, `${EN_ORIGIN}/`), EN.redirects);
    for (const path of ["/now", "/saju/grade/2026-s", "/birth-card/the-fool", "/login", "/guide", "/guide/the-fool"]) {
      expectRedirect(STARLOG, `/en${path}`, to(307, `${EN_ORIGIN}${path}`), EN.redirects);
    }
    expectRedirect(STARLOG, "/EN/now", to(307, `${EN_ORIGIN}/now`), EN.redirects);
    expectRedirect(`${STARLOG}:443`, "/En", to(307, `${EN_ORIGIN}/`), EN.redirects);
    for (const path of ["/english", "/enx", "/now"]) expectRedirect(STARLOG, path, null, EN.redirects);
  });

  it("makes that 308 once English is public", () => {
    expectRedirect(STARLOG, "/en", to(308, `${EN_ORIGIN}/`), EN_PUBLIC.redirects);
    expectRedirect(STARLOG, "/en/now", to(308, `${EN_ORIGIN}/now`), EN_PUBLIC.redirects);
  });

  it("sends the English host's own /en and /en/… to the bare path for good (308)", () => {
    expectRedirect(EN_HOST, "/en", to(308, "/"), EN.redirects);
    expectRedirect(EN_HOST, "/en/now", to(308, "/now"), EN.redirects);
    expectRedirect(EN_HOST, "/EN/saju/grade/2026-s", to(308, "/saju/grade/2026-s"), EN.redirects);
    expectRedirect(`${EN_HOST}:443`, "/en/now", to(308, "/now"), EN_PUBLIC.redirects);
  });

  it("never sends a guide path, /tarot or /saju anywhere from the English host: those are English pages (or the English 404)", () => {
    for (const path of ["/guide", "/guide/tarot", "/guide/saju", "/guide/the-fool", "/guide/now-card-how-to", "/guide/bond-score", "/tarot", "/saju", "/about", "/me", "/now", "/"]) {
      expectRedirect(EN_HOST, path, null, EN.redirects);
    }
  });

  it("rewrites every English page path on the English host to its page under /en, and / to the English home", () => {
    expectEnRewrite(EN_HOST, "/", "/en");
    for (const path of ["/now", "/saju/new", "/saju/grade/2026-s", "/birth-card/the-fool", "/s/abcdefghijkl", "/login", "/me", "/pay/checkout", "/guide", "/guide/the-fool", "/guide/a/b", "/privacy", "/Now"]) {
      expectEnRewrite(EN_HOST, path, `/en${path}`);
    }
    expectEnRewrite(`${EN_HOST}:443`, "/now", "/en/now");
    expectEnRewrite(EN_HOST, "/llms.txt", "/en/llms.txt");
  });

  it("leaves its files, the API, Next's output, the share images, the brand picture and the scans as they are", () => {
    for (const path of ["/api/version", "/api/og/saju-grade/2026-s", "/API/x", "/_next/static/a.js", "/og/x", "/opengraph-image", "/cards/major-00-fool.webp", "/robots.txt", "/sitemap.xml", "/favicon.ico", "/llms-full.txt", "/characters/og/rabbit.png", "/en", "/en/now"]) {
      expectEnRewrite(EN_HOST, path, null);
    }
  });

  it("sends X-Robots-Tag: noindex on everything the English host serves while English is a preview, and none once it is public", () => {
    for (const path of ["/", "/now", "/guide/the-fool", "/robots.txt", "/api/og/x"]) {
      for (const [name, run] of headerRuntimes) {
        expect(run(EN.headers, EN_HOST, path)[ROBOTS_TAG], `${name}: ${path}`).toBe("noindex");
        expect(run(EN_PUBLIC.headers, EN_HOST, path)[ROBOTS_TAG] ?? null, `${name} public: ${path}`).toBe(path.startsWith("/api/og/") ? "noindex" : null);
        expect(run(EN.headers, STARLOG, path)[ROBOTS_TAG] ?? null, `${name} starlog: ${path}`).toBe(path.startsWith("/api/og/") ? "noindex" : null);
      }
    }
  });

  it("anchors the English host's value like the other two: no other host reads as it", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN_HOST);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const values = [...new Set([...enHostRewrites(), ...enHostHeaders()].flatMap((rule) => rule.has.map((has) => has.value)))];
    expect(values).toHaveLength(1);
    const value = values[0] ?? "";
    for (const host of [EN_HOST, `${EN_HOST}:443`]) expect(new RegExp(value).test(host), host).toBe(true);
    for (const host of ["studioyeolmae.com", `evil-${EN_HOST}`, `${EN_HOST}.example.com`, STARLOG, APEX, ""]) expect(host !== "" && new RegExp(value).test(host), host).toBe(false);
    for (const rule of [...enHostRedirects(), ...enHostRewrites(), ...enHostHeaders()]) {
      expect(rule.source, rule.source).not.toMatch(/\(\.{1,3}\)/);
      for (const has of rule.has) expect(has.value, has.value).not.toContain("(?<");
    }
    expect(offEnHost()).toEqual({ missing: [{ type: "host", value }] });
  });

  it("puts no literal param in a Location header on the English host or for /en on starlog", () => {
    for (const host of [EN_HOST, STARLOG]) {
      for (const path of ["/en", "/EN", "/en/now", "/en/a/b/c"]) {
        for (const [name, run] of runtimes) expect(run(EN.redirects, host, path)?.to ?? "", `${name}: ${host} ${path}`).not.toMatch(/\/:/);
      }
    }
  });
});
