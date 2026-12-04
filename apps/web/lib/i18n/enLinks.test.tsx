// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { expectScopedLinks, unscopedLinks } from "@/lib/testing/enLinks";

/** A container holding `html`, as a test's render gives one. */
function container(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
}

describe("expectScopedLinks, the link check every English page test calls", () => {
  const allowed = [
    '<a href="/en">home</a>',
    '<a href="/en?next=%2Fen">with a query</a>',
    '<a href="/en#top">with a hash</a>',
    '<a href="mailto:hello@example.com">mail</a>',
    '<a href="/" hreflang="ko" lang="ko">한국어</a>',
    '<a href="/" data-locale-exit="">Korean original</a>',
    "<a>no href</a>",
  ];

  it("lets through /en pages in the scope, mail, the 한국어 link and the policy exits", () => {
    const root = container(allowed.join(""));
    expect(unscopedLinks(root)).toEqual([]);
    expectScopedLinks(root);
  });

  it("names every other link, and fails the test that calls it", () => {
    const refused = [
      '<a href="/en/today">a hidden feature</a>',
      '<a href="/today">a Korean page</a>',
      '<a href="/">Korean home, unmarked</a>',
      '<a href="/" hreflang="ko">marked half</a>',
      '<a href="/pricing" data-locale-exit="">an exit outside the scope</a>',
      '<a href="/api/og/lucky">the API</a>',
      '<a href="https://example.com/">another site</a>',
      '<a href="//example.com/en">protocol-relative</a>',
      '<a href="#top">a hash</a>',
    ];
    const root = container([...allowed, ...refused].join(""));
    expect(unscopedLinks(root)).toEqual(["/en/today", "/today", "/", "/", "/pricing", "/api/og/lucky", "https://example.com/", "//example.com/en", "#top"]);
    expect(() => expectScopedLinks(root)).toThrow(/\/en\/today/);
  });
});

/**
 * What no file under app/(intl) may import or read, itself or through its imports: prices, payments, premium, Kakao and the
 * guide (plan 2026-12-02 Global constraints; premium since the Korean footer's 프리미엄 풀이 island reached the English error
 * screen's chunk that way).
 */
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;
const BANNED_MODULE = /(?:^|\/)lib\/(?:pay(?:\/|$)|premium(?:\/|$)|kakaoShare(?:\.[jt]sx?)?$|guide)/;
const BANNED_TEXT: ReadonlyArray<readonly [string, RegExp]> = [
  ["won", /\bimport\s*(?:type\s+)?\{[^}]*\bwon\b[^}]*\}|\bwon\s*\(/],
  ["SITE.price", /\bSITE\.price\b/],
];

function violations(text: string): string[] {
  const modules = [...text.matchAll(SPECIFIER)].map((m) => m[1] ?? "").filter((spec) => BANNED_MODULE.test(spec));
  return [...modules, ...BANNED_TEXT.filter(([, ban]) => ban.test(text)).map(([name]) => name)];
}

/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("the files under app/(intl)", () => {
  it("tells the banned imports and reads from the rest (a fixture)", () => {
    const banned = [
      'import { SITE, won } from "@/lib/config";',
      "const price = won(1900);",
      "const price = SITE.price.reading;",
      'import { startPayment } from "@/lib/pay/toss";',
      'import { offer } from "../../../lib/pay";',
      'import { shareKakao } from "../../lib/kakaoShare";',
      'const guide = await import("@/lib/guide");',
      'export { guideIndexPath } from "@/lib/guideMeta";',
      'import { usePremiumStatus } from "@/lib/premium/status";',
    ];
    for (const line of banned) expect(violations(line), line).not.toEqual([]);
    const fine = [
      'import { SITE } from "@/lib/config";',
      'import { hrefIn } from "@/lib/i18n/scope";',
      'import s from "../../(ko)/not-found.module.css";',
      "const wonder = SITE.name;",
      'import { payload } from "@/lib/payload";',
    ];
    for (const line of fine) expect(violations(line), line).toEqual([]);
  });

  it("import no price, won(), payment, Kakao or guide module", () => {
    const files = sources(join(WEB, "app/(intl)"));
    expect(files.length).toBeGreaterThan(0);
    const found = files.flatMap((file) => violations(readFileSync(file, "utf8")).map((what) => `${relative(WEB, file)}: ${what}`));
    expect(found).toEqual([]);
  });

  it("reach none of them through their imports either (a module they import, and what it imports, all the way down)", () => {
    const found = bannedReach(sources(join(WEB, "app/(intl)")));
    expect(found, "each line: the import chain from app/(intl), then what the last file imports or reads").toEqual([]);
    // Walking the source tree on this disk can take several seconds when other test files read it too.
  }, 60_000);

  it("and neither do the English shell's own modules (components/i18n, components/layout/*.en.tsx), before a page imports them", () => {
    const shell = [...sources(join(WEB, "components/i18n")), ...sources(join(WEB, "components/layout")).filter((file) => /\.en\.tsx?$/.test(file))];
    expect(shell.map(rel)).toEqual(expect.arrayContaining(["components/layout/TabBar.en.tsx", "components/layout/Footer.en.tsx"]));
    expect(bannedReach(shell), "each line: the import chain, then what the last file imports or reads").toEqual([]);
  }, 60_000);
});

/** Value imports and re-exports (`import type` and all-`type` lists are erased at build time), as lib/guide.client.test.ts reads them. */
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

/** Our own .ts/.tsx file behind a specifier ("@/…" or relative), or null (a package, CSS, JSON). */
function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(WEB, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const path = base + ext;
    if (existsSync(path) && statSync(path).isFile() && /\.tsx?$/.test(path)) return path;
  }
  return null;
}

function valueImports(file: string, text: string): string[] {
  return [...text.matchAll(IMPORT)].flatMap((m) => {
    if (m[1]) return [];
    const names = /^\{([^}]*)\}$/.exec((m[2] ?? "").trim())?.[1]?.split(",").map((n) => n.trim()).filter(Boolean);
    if (names?.length && names.every((n) => n.startsWith("type "))) return [];
    const path = resolveImport(file, (m[3] ?? m[4]) as string);
    return path ? [path] : [];
  });
}

/** A file as "lib/guide.ts", relative to apps/web with "/" separators. */
const rel = (file: string) => relative(WEB, file).split(sep).join("/");

/**
 * Every file reached from `starts` through value imports that imports a banned module (by the file its import resolves
 * to, so "./guide" inside lib/ counts) or reads a banned name (won(), SITE.price), as "start -> … -> file: what". A banned
 * module is reported at its importer and not walked into.
 */
function bannedReach(starts: readonly string[]): string[] {
  const parent = new Map<string, string | null>(starts.map((file) => [file, null]));
  const queue = [...starts];
  const found: string[] = [];
  while (queue.length > 0) {
    const file = queue.shift() as string;
    const text = readFileSync(file, "utf8");
    const imports = valueImports(file, text);
    const what = [...imports.filter((next) => BANNED_MODULE.test(rel(next))).map(rel), ...BANNED_TEXT.filter(([, ban]) => ban.test(text)).map(([name]) => name)];
    if (what.length > 0) {
      const chain: string[] = [];
      for (let at: string | null = file; at; at = parent.get(at) ?? null) chain.unshift(rel(at));
      found.push(`${chain.join(" -> ")}: ${[...new Set(what)].join(", ")}`);
    }
    for (const next of imports) {
      if (parent.has(next) || BANNED_MODULE.test(rel(next))) continue;
      parent.set(next, file);
      queue.push(next);
    }
  }
  return found;
}
