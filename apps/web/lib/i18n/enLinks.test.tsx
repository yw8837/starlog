// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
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
    '<a href="/en/login?next=%2Fen">sign in</a>',
    '<a href="/en/privacy#analytics">privacy</a>',
    '<a href="mailto:hello@example.com">mail</a>',
    '<a href="/" hreflang="ko" lang="ko">한국어</a>',
    '<a href="/terms" data-locale-exit="">Korean original</a>',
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

/** What no file under app/(intl) may import or read: prices, payments, Kakao and the guide (plan 2026-12-02 Global constraints). */
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;
const BANNED_MODULE = /(?:^|\/)lib\/(?:pay(?:\/|$)|kakaoShare(?:\.[jt]sx?)?$|guide)/;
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
});
