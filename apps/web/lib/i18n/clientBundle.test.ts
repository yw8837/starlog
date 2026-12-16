import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { WESTERN_ZONE_PROBES, englishProbes, koScriptHits, scriptSrcs } from "../../../../scripts/check-client-bundle.mjs";

const WEB = fileURLToPath(new URL("../..", import.meta.url));
const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tree(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "starlog-bundle-"));
  temps.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const TAGLINE = "Your story, told in tarot cards and the Four Pillars";
const CURLY = "We couldn’t find that page: the address may have changed";

describe("English text on Korean pages (client bundle check)", () => {
  it("reads the src of every <script src>, and nothing else", () => {
    const html =
      '<link rel="preload" as="script" href="/_next/static/chunks/p.js"/><script src="/_next/static/chunks/a.js" async=""></script>' +
      '<script>self.__next_f.push([1,"/_next/static/chunks/x.js"])</script><script async="" data-src="/d.js" src=\'/_next/static/chunks/b.js?dpl=1\'></script>';
    expect(scriptSrcs(html)).toEqual(["/_next/static/chunks/a.js", "/_next/static/chunks/b.js?dpl=1"]);
  });

  it("takes a 40-character probe of every English message and decision line that long", () => {
    const web = tree({
      "lib/i18n/messages/en/common.json": JSON.stringify({ nav: { home: "Home" }, site: { tagline: TAGLINE } }),
      "lib/i18n/messages/en/home.json": JSON.stringify({ hero: CURLY }),
      "lib/i18n/messages/ko/common.json": JSON.stringify({ site: { tagline: "타로 카드와 사주로 읽는 당신의 이야기, 스타로그에서 만나 보세요" } }),
    });
    expect(englishProbes(web).sort()).toEqual([CURLY.slice(0, 40), TAGLINE.slice(0, 40)]);

    const answer = "Send it first; the card leans toward an open reply";
    writeFileSync(join(web, "lib/decision.en.generated.json"), JSON.stringify([{ answers: [answer], why: "Short" }]));
    expect(englishProbes(web)).toContain(answer.slice(0, 40));
  });

  it("finds the probes of this tree's English messages", () => {
    expect(englishProbes(WEB)).toContain(TAGLINE.slice(0, 40));
  });

  it("reports a probe in a chunk a Korean page loads, and not in an English page's or an unloaded chunk", () => {
    const page = { routeType: "page" };
    const script = (chunk: string) => `<html><body><p>본문</p><script src="/_next/static/chunks/${chunk}" async=""></script></body></html>`;
    const next = tree({
      "prerender-manifest.json": JSON.stringify({ routes: { "/": page, "/now": page, "/en": page, "/rss.xml": { routeType: "route" } } }),
      "server/app/index.html": script("ko-a.js?dpl=7"),
      "server/app/now.html": script("ko-b.js") + script("ko-c.js"),
      "server/app/en.html": script("en.js"),
      "static/chunks/ko-a.js": 'self.x={tagline:"타로 카드와 사주로"};',
      "static/chunks/ko-b.js": `self.y={tagline:${JSON.stringify(TAGLINE)}};`,
      "static/chunks/ko-c.js": `self.z="${CURLY.replace("’", "\\u2019")}";`,
      "static/chunks/en.js": `self.y={tagline:${JSON.stringify(TAGLINE)}};`,
      "static/chunks/lazy.js": `self.y={tagline:${JSON.stringify(TAGLINE)}};`,
    });
    const probes = [TAGLINE.slice(0, 40), CURLY.slice(0, 40)];
    expect(koScriptHits(next, probes)).toEqual([`static/chunks/ko-b.js: English "${probes[0]}"`, `static/chunks/ko-c.js: English "${probes[1]}"`]);
    expect(koScriptHits(next, ["Not in any chunk at all, forty characters"])).toEqual([]);
  });

  it("reports the western zone table in a chunk a Korean page loads, and not in an English page's chunk", () => {
    const page = { routeType: "page" };
    const script = (chunk: string) => `<html><body><script src="/_next/static/chunks/${chunk}" async=""></script></body></html>`;
    const table = 'new Map([["America/St_Johns",{initial:-12652,transitions:[]}]])';
    const next = tree({
      "prerender-manifest.json": JSON.stringify({ routes: { "/": page, "/en": page } }),
      "server/app/index.html": script("ko.js"),
      "server/app/en.html": script("en.js"),
      "static/chunks/ko.js": `self.t=${table};`,
      "static/chunks/en.js": `self.t=${table};`,
    });
    expect(WESTERN_ZONE_PROBES).toContain("America/St_Johns");
    expect(koScriptHits(next, WESTERN_ZONE_PROBES, "western zone table")).toEqual(['static/chunks/ko.js: western zone table "America/St_Johns"']);
  });
});
