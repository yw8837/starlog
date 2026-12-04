import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { koHtmlDiff, koRoutes, normalizeHtml, PREFIXED_LOCALES } from "../../../../scripts/i18n/ko-html-diff.mjs";
import { LOCALES } from "./locales";

const SCRIPT = fileURLToPath(new URL("../../../../scripts/i18n/ko-html-diff.mjs", import.meta.url));
const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A build folder as the gate keeps it: prerender-manifest.json, BUILD_ID and server/app/<route>.html. */
function build(buildId: string, pages: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "starlog-ko-html-"));
  temps.push(dir);
  const routes: Record<string, { routeType: string }> = { "/rss.xml": { routeType: "route" } };
  for (const [route, html] of Object.entries(pages)) {
    routes[route] = { routeType: "page" };
    const file = join(dir, "server/app", `${route === "/" ? "/index" : route}.html`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
  }
  writeFileSync(join(dir, "prerender-manifest.json"), JSON.stringify({ version: 4, routes }));
  writeFileSync(join(dir, "BUILD_ID"), `${buildId}\n`);
  return dir;
}

const html = (text: string, chunk: string, buildId: string) =>
  `<html><head><link rel="stylesheet" href="/_next/static/chunks/${chunk}.css"/><script src="/_next/static/chunks/${chunk}.js" async=""></script></head>` +
  `<body><p>${text}<!-- -->님</p><script>self.__next_f.push([1,"${buildId} ${chunk}"])</script><img src="/x.webp?b=${buildId}"/></body></html>`;

describe("Korean HTML diff", () => {
  it("prefixes every locale but Korean, and counts only the pages outside those prefixes", () => {
    expect(PREFIXED_LOCALES).toEqual(LOCALES.filter((locale) => locale !== "ko"));
    const page = { routeType: "page" };
    const manifest = { routes: { "/now": page, "/": page, "/en": page, "/en/now": page, "/ja/faq": page, "/zh-hant": page, "/english-guide": page, "/_not-found": page, "/rss.xml": { routeType: "route" } } };
    expect(koRoutes(manifest)).toEqual(["/", "/_not-found", "/english-guide", "/now"]);
  });

  it("ignores scripts, hashed asset URLs, the build id and React's text separators", () => {
    expect(normalizeHtml(html("오늘의 카드", "3h_0y9v26ewk_", "S24BhODWC5qwIFLZVumN-"), "S24BhODWC5qwIFLZVumN-")).toBe(
      normalizeHtml(html("오늘의 카드", "05rieyq2sp2n_", "Q9x7Kd2LmPa0VbN3cR1e-"), "Q9x7Kd2LmPa0VbN3cR1e-"),
    );
    expect(normalizeHtml(html("오늘의 카드", "3h_0y9v26ewk_", "S24BhODWC5qwIFLZVumN-"), "S24BhODWC5qwIFLZVumN-")).not.toMatch(/<script|3h_0y9v26ewk_|S24BhODWC5qwIFLZVumN-|<!-- -->/);
  });

  it("ignores where in the document (in <head> or not) Next puts its next-size-adjust meta, and nothing else: another meta moving, or the tag in one build only, is a change", () => {
    const head = (...tags: string[]) => `<html><head>${tags.join("")}</head><body><p>홈</p></body></html>`;
    const sizeAdjust = '<meta name="next-size-adjust" content=""/>';
    const robots = '<meta name="robots" content="noindex"/>';
    const theme = '<meta name="theme-color" content="#0D0A26"/>';
    const title = "<title>스타로그</title>";
    // /_not-found of the gate run on 2026-12-04: right after the robots meta in one build, after the metadata in the other.
    expect(normalizeHtml(head(robots, sizeAdjust, theme, title))).toBe(normalizeHtml(head(robots, theme, title, sizeAdjust)));
    expect(normalizeHtml(head(robots, sizeAdjust, theme, title))).not.toBe(normalizeHtml(head(theme, robots, sizeAdjust, title)));
    expect(normalizeHtml(head(robots, sizeAdjust, theme, title))).not.toBe(normalizeHtml(head(robots, theme, title)));
  });

  it("reports a changed text node, a new page and a gone page; English pages never count", () => {
    const base = build("base-id", { "/": html("홈", "a1", "base-id"), "/now": html("지금의 한 장", "a2", "base-id"), "/faq": html("자주 묻는 질문", "a3", "base-id"), "/en": html("Home", "a4", "base-id") });
    const head = build("head-id", { "/": html("홈", "b1", "head-id"), "/now": html("지금 한 장", "b2", "head-id"), "/terms": html("약관", "b3", "head-id"), "/en": html("Start", "b4", "head-id") });
    expect(koHtmlDiff(base, head)).toEqual({ pages: 3, changed: ["/faq (gone)", "/now", "/terms (new)"] });
  });

  it("prints the changed routes and exits 1; exits 0 when no Korean page changed", () => {
    const base = build("base-id", { "/": html("홈", "a1", "base-id"), "/en": html("Home", "a2", "base-id") });
    const same = build("same-id", { "/": html("홈", "c1", "same-id"), "/en": html("Start", "c2", "same-id") });
    const changed = build("head-id", { "/": html("처음", "b1", "head-id"), "/en": html("Home", "b2", "head-id") });

    const ok = spawnSync(process.execPath, [SCRIPT, base, same], { encoding: "utf8" });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain("ko-html-diff: ok, 1 Korean pages, 0 changed");

    const failed = spawnSync(process.execPath, [SCRIPT, base, changed], { encoding: "utf8" });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain("1 Korean page(s) changed");
    expect(failed.stderr).toMatch(/^ {2}\/$/m);
  });
});
