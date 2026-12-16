// @vitest-environment jsdom
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { bannedReach as walkImports, rel, sources, WEB } from "@/lib/i18n/testing/importWalk";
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
    '<a href="/" hreflang="ko" data-locale-exit="">Korean original</a>',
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

  it("lets through the Korean policies, /terms and /privacy, Korean pages of the scope since their English pages (Stage 1.7), only marked as the way out (hreflang=\"ko\" with data-locale-exit, review L3)", () => {
    const root = container(
      [
        '<a href="/terms" hreflang="ko" data-locale-exit="">Terms</a>',
        '<a href="/privacy" hreflang="ko" data-locale-exit="">Privacy Policy</a>',
        '<a href="/terms">unmarked</a>',
        '<a href="/privacy" data-locale-exit="">data-locale-exit alone</a>',
        '<a href="/privacy" hreflang="ko">not marked as a way out</a>',
        '<a href="/refund" hreflang="ko" data-locale-exit="">another Korean page</a>',
        '<a href="/en/terms" hreflang="ko" data-locale-exit="">its English page</a>',
      ].join(""),
    );
    expect(unscopedLinks(root)).toEqual(["/terms", "/privacy", "/privacy", "/refund"]);
  });

  it("reads the 한국어 link's hreflang as written too: hreflang=\"KO\" lang=\"ko\" is named, hreflang=\"ko\" lang=\"ko\" goes through (enLinkRule.ts)", () => {
    expect(unscopedLinks(container('<a href="/" hreflang="KO" lang="ko">한국어</a>'))).toEqual(["/"]);
    expect(unscopedLinks(container('<a href="/" hreflang="ko" lang="ko">한국어</a>'))).toEqual([]);
  });
});

/**
 * What no file under app/(intl) may import or read, itself or through its imports: prices, payments, premium, Kakao and the
 * guide (plan 2026-12-02 Global constraints; premium since the Korean footer's 프리미엄 풀이 island reached the English error
 * screen's chunk that way).
 */
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;
const BANNED_MODULE = /(?:^|\/)lib\/(?:pay(?:\/|$)|premium(?:\/|$)|kakaoShare(?:\.[jt]sx?)?$|guide(?!En|Meta|Links|-articles-en))/;
const BANNED_TEXT: ReadonlyArray<readonly [string, RegExp]> = [
  ["won", /\bimport\s*(?:type\s+)?\{[^}]*\bwon\b[^}]*\}|\bwon\s*\(/],
  ["SITE.price", /\bSITE\.price\b/],
];

function violations(text: string): string[] {
  const modules = [...text.matchAll(SPECIFIER)].map((m) => m[1] ?? "").filter((spec) => BANNED_MODULE.test(spec));
  return [...modules, ...BANNED_TEXT.filter(([, ban]) => ban.test(text)).map(([name]) => name)];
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
      'export { guideIndexPath } from "@/lib/guide";',
      'import { GUIDE_EDITOR } from "@/lib/guideReview";',
      'import { usePremiumStatus } from "@/lib/premium/status";',
    ];
    for (const line of banned) expect(violations(line), line).not.toEqual([]);
    const fine = [
      'import { SITE } from "@/lib/config";',
      'import { hrefIn } from "@/lib/i18n/scope";',
      'import s from "../../(ko)/not-found.module.css";',
      "const wonder = SITE.name;",
      'import { payload } from "@/lib/payload";',
      // The English guide's own modules and the light, article-free halves it shares (plan 2026-12-15).
      'import { findArticleEn } from "@/lib/guideEn";',
      'import { GUIDE_ARTICLES_EN } from "@/lib/guide-articles-en";',
      'import { lastReviewed } from "@/lib/guideMeta";',
      'import { inlineParts } from "@/lib/guideLinks";',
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

  it("and the English account page's client view brings in no reading data: no lib/reading/validate, lib/sajuTopics, lib/sajuPrologue or @starlog/core (Korean strings and the card data; review round 2)", () => {
    const readingData = {
      modules: /(?:^|\/)lib\/(?:reading\/validate|sajuTopics|sajuPrologue)\.ts$/,
      texts: [["@starlog/core", /^\s*(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s*["']@starlog\/core["']/m]] as const,
    };
    expect(bannedReach([join(WEB, "app/(intl)/en/me/EnAccountView.tsx")], readingData), "each line: the import chain, then what the last file imports or reads").toEqual([]);
    // The check itself: the Korean daily store's module reaches them.
    expect(bannedReach([join(WEB, "lib/storage/daily.ts")], readingData)).not.toEqual([]);
  }, 60_000);
});

/** bannedReach from `start` in a throwaway tree of `files` (path → text), its lines with paths relative to that tree. */
function reachIn(files: Readonly<Record<string, string>>, start: string): string[] {
  const root = mkdtempSync(join(tmpdir(), "enlinks-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return bannedReach([join(root, start)]).map((line) => line.replaceAll(`${rel(root)}/`, ""));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("bannedReach, the import walk itself (fixtures)", () => {
  /** The banned modules the fixtures reach, each a file of its own so a line names the form that reached it. */
  const PAY = Object.fromEntries(["barrel", "side", "dyn", "tpl", "req", "js", "mjs", "jsx", "line", "t1", "t2", "t3", "t4"].map((name) => [`lib/pay/${name}.ts`, `export const ${name} = 1;\n`]));
  const reach = (files: Record<string, string>, start: string) => reachIn({ ...PAY, ...files }, start);

  it("follows a barrel's re-export", () => {
    expect(reach({ "start.ts": 'import { barrel } from "./reexports";\n', "reexports/index.ts": 'export { barrel } from "../lib/pay/barrel";\n' }, "start.ts")).toEqual(["start.ts -> reexports/index.ts: lib/pay/barrel.ts"]);
  });

  it("follows a side-effect import", () => {
    expect(reach({ "start.ts": 'import "./lib/pay/side";\n' }, "start.ts")).toEqual(["start.ts: lib/pay/side.ts"]);
  });

  it("follows import() with a string and with a template literal", () => {
    expect(reach({ "start.ts": 'export const a = () => import("./lib/pay/dyn");\nexport const b = () => import(`./lib/pay/tpl`);\n' }, "start.ts")).toEqual(["start.ts: lib/pay/dyn.ts, lib/pay/tpl.ts"]);
  });

  it("follows require()", () => {
    expect(reach({ "start.ts": 'const r = require("./lib/pay/req");\nexport default r;\n' }, "start.ts")).toEqual(["start.ts: lib/pay/req.ts"]);
  });

  it("resolves a .js specifier to the .ts file beside it", () => {
    expect(reach({ "start.ts": 'import { h } from "./helper.js";\nexport { h };\n', "helper.ts": 'export { js as h } from "./lib/pay/js";\n' }, "start.ts")).toEqual(["start.ts -> helper.ts: lib/pay/js.ts"]);
  });

  it("walks .mjs and .jsx files too", () => {
    const files = { "start.ts": 'import "./plain/m.mjs";\nimport "./plain/x";\n', "plain/m.mjs": 'import "../lib/pay/mjs.js";\n', "plain/x.jsx": 'import "../lib/pay/jsx";\n' };
    expect(reach(files, "start.ts")).toEqual(["start.ts -> plain/m.mjs: lib/pay/mjs.ts", "start.ts -> plain/x.jsx: lib/pay/jsx.ts"]);
  });

  it("finds an import that is not the first statement on its line", () => {
    expect(reach({ "start.tsx": '"use client"; import { line } from "./lib/pay/line";\nexport { line };\n' }, "start.tsx")).toEqual(["start.tsx: lib/pay/line.ts"]);
  });

  it("leaves out what the build erases: import type, export type, and lists whose every name is a type", () => {
    const start = 'import type { T } from "./lib/pay/t1";\nimport { type U } from "./lib/pay/t2";\nexport type { V } from "./lib/pay/t3";\nexport type * from "./lib/pay/t4";\n';
    expect(reach({ "start.ts": start }, "start.ts")).toEqual([]);
  });

  it("is no empty pass on the real tree: the Korean 404 (its tab bar and footer read the guide) is reported", () => {
    expect(bannedReach([join(WEB, "app/(ko)/not-found.tsx")])).not.toEqual([]);
  }, 60_000);
});

/**
 * The import walk (lib/i18n/testing/importWalk.ts, moved there unchanged for lib/i18n/koImports.test.ts) with this file's
 * two lists as its default: `modules` and `texts` replace them for another ban.
 */
function bannedReach(
  starts: readonly string[],
  { modules = BANNED_MODULE, texts = BANNED_TEXT }: { modules?: RegExp; texts?: ReadonlyArray<readonly [string, RegExp]> } = {},
): string[] {
  return walkImports(starts, { modules, texts });
}
