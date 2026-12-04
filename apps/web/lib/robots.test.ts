import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { noindexHeaders } from "./robots";

afterEach(() => vi.unstubAllEnvs());

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex" }];
const SHARE_IMAGES = { source: "/api/og/:path*", headers: NOINDEX };

const nodeRequire = createRequire(import.meta.url);
const { buildCustomRoute } = nodeRequire("next/dist/lib/build-custom-route") as {
  buildCustomRoute: (type: "header", route: object) => { regex: string };
};
const { getPathMatch } = nodeRequire("next/dist/shared/lib/router/utils/path-match") as {
  getPathMatch: (source: string, options: { strict: boolean; removeUnnamedParams: boolean }) => (pathname: string) => unknown;
};

/** The paths an entry sends its header with: the Worker tests the manifest regex, Next's server its own matcher; both must agree here. */
function sentOn(entry: { source: string }, paths: readonly string[]): string[] {
  const worker = new RegExp(buildCustomRoute("header", entry).regex);
  const next = getPathMatch(entry.source, { strict: true, removeUnnamedParams: true });
  return paths.filter((path) => {
    expect(Boolean(next(path)), `${entry.source} ${path}: Next's server and the Worker agree`).toBe(worker.test(path));
    return worker.test(path);
  });
}

describe("X-Robots-Tag: noindex", () => {
  it("is sent with the share images in every build", () => {
    for (const [publicFlag, previewFlag] of [[undefined, undefined], [undefined, "en"], ["en", undefined]] as const) {
      build(publicFlag, previewFlag);
      expect(noindexHeaders()[0], `${publicFlag} ${previewFlag}`).toEqual(SHARE_IMAGES);
    }
  });

  it("covers everything under a preview locale's prefix: pages, OG images and anything else that is not HTML", () => {
    build(undefined, "en");
    expect(noindexHeaders()).toEqual([SHARE_IMAGES, { source: "/:locale([eE][nN])/:path*", headers: NOINDEX }]);
    const english = noindexHeaders()[1] as { source: string };
    const paths = ["/en", "/en/login", "/en/opengraph-image", "/en/a/b.png", "/", "/english", "/enx", "/ko/en", "/login"];
    expect(sentOn(english, paths)).toEqual(["/en", "/en/login", "/en/opengraph-image", "/en/a/b.png"]);
  });

  it("covers /EN, /En/… and every other letter case the same in Next's server and the Worker (Next ignores case, the Worker tests the regex as written)", () => {
    build(undefined, "en");
    const english = noindexHeaders()[1] as { source: string };
    const paths = ["/EN", "/En/login", "/eN/opengraph-image", "/EN/a/b.png", "/ENGLISH", "/ENX", "/KO/EN", "/LOGIN"];
    expect(sentOn(english, paths)).toEqual(["/EN", "/En/login", "/eN/opengraph-image", "/EN/a/b.png"]);
  });

  it("is not added once English is public, nor in a build that does not route it (the rewrite sends /en to the Korean 404 there)", () => {
    for (const [publicFlag, previewFlag] of [["en", undefined], ["en", "en"], [undefined, undefined], [undefined, "ja"]] as const) {
      build(publicFlag, previewFlag);
      expect(noindexHeaders().map((entry) => entry.source), `${publicFlag} ${previewFlag}`).not.toContain("/:locale([eE][nN])/:path*");
    }
  });

  it("follows the preview list as written, whatever the letter case and spacing", () => {
    build(undefined, " EN ,ja");
    expect(noindexHeaders().map((entry) => entry.source)).toEqual(["/api/og/:path*", "/:locale([eE][nN])/:path*", "/:locale([jJ][aA])/:path*"]);
  });
});
