import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const WEB = fileURLToPath(new URL("../..", import.meta.url));
const SKIP = new Set(["node_modules", ".next", ".open-next", "test-results", "e2e"]);
/**
 * Value imports of the server-side catalog modules: from a client file they would ship all four
 * languages. `import type` lines are erased at build time and are allowed, and so is one namespace's
 * Korean JSON (`@/lib/i18n/messages/ko/<ns>.json`, useT's fallback on Korean pages); any other
 * locale's JSON is not.
 */
const SERVER_ONLY =
  /^\s*import\s+(?!type\b)[^;]*?from\s+["'](?:@\/lib\/i18n\/(?:translate|server)(?:\/[^"']*)?|(?:@\/lib\/i18n\/|(?:\.{1,2}\/)+(?:[\w-]+\/)*)(?:(?:messages|translate)(?:\/index)?|messages\/(?!ko\/[\w-]+\.json["'])[^"']+))["']/m;

function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sources(path);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) yield path;
  }
}

it("tells the forbidden catalog imports from one namespace's Korean JSON (a fixture of import lines)", () => {
  const line = (path: string) => `import messages from "${path}";`;
  const forbidden = [
    "@/lib/i18n/messages",
    "@/lib/i18n/messages/index",
    "@/lib/i18n/messages/en/common.json",
    "@/lib/i18n/messages/zh-hant/common.json",
    "@/lib/i18n/messages/ko/../en/common.json",
    "@/lib/i18n/translate",
    "@/lib/i18n/server",
    "../messages",
    "./messages/index",
    "../i18n/messages/ja/common.json",
    "../../lib/i18n/translate",
  ];
  for (const path of forbidden) expect(SERVER_ONLY.test(line(path)), path).toBe(true);
  for (const path of ["@/lib/i18n/messages/ko/common.json", "@/lib/i18n/messages/ko/home.json", "./messages/ko/home.json", "@/lib/i18n/format", "@/lib/i18n/locales"]) {
    expect(SERVER_ONLY.test(line(path)), path).toBe(false);
  }
  expect(SERVER_ONLY.test('import type { Namespace } from "@/lib/i18n/messages";')).toBe(false);
});

it("no client component imports the full message catalogs", () => {
  const offenders: string[] = [];
  for (const dir of ["app", "components", "lib"]) {
    for (const file of sources(join(WEB, dir))) {
      const text = readFileSync(file, "utf8");
      if (/^\s*["']use client["']/.test(text) && SERVER_ONLY.test(text)) offenders.push(relative(WEB, file));
    }
  }
  expect(offenders).toEqual([]);
  // Walking the source tree on this disk can take several seconds when other test files read it too.
}, 60_000);
