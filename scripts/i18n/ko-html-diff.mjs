// Korean HTML diff (plan 2026-12-02, Stage 0.2): every prerendered Korean page of two builds, compared after
// removing what changes from build to build while the page stays the same: <script> elements, hashed
// /_next/static/ URLs, the build id, React's <!-- --> text separators and the place of the next-size-adjust meta.
// Prints the routes that differ; exit 1 on any.
// usage: node scripts/i18n/ko-html-diff.mjs <baseDir> <headDir>
//   each dir is a Next build folder (apps/web/.next) or a copy of its prerender-manifest.json, BUILD_ID and server/app/**/*.html
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Every locale but Korean lives under its prefix (apps/web/lib/i18n/locales.ts; koHtmlDiff.test.ts keeps the two in step). */
export const PREFIXED_LOCALES = ["en", "ja", "zh-hant"];
const PREFIXED = new RegExp(`^/(?:${PREFIXED_LOCALES.join("|")})(?:/|$)`);

/** The prerendered pages (route handlers left out) outside the locale prefixes, sorted. */
export function koRoutes(manifest) {
  return Object.entries(manifest.routes)
    .filter(([route, info]) => info.routeType === "page" && !PREFIXED.test(route))
    .map(([route]) => route)
    .sort();
}

/** Where a build keeps a prerendered page: server/app/index.html for /, server/app/<route>.html for the rest. */
export const htmlFile = (dir, route) => join(dir, "server/app", `${route === "/" ? "/index" : route}.html`);

/**
 * Next's font meta. Where it lands in <head> changed between two builds of one commit (/_not-found, gate run 2026-12-04:
 * right after the robots meta in one, after the metadata in the other), so every occurrence, wherever it is in the document
 * (in <head> or not), is moved to the end of it, once per occurrence: its place no longer counts, whether it is there and how
 * often still does.
 */
const SIZE_ADJUST = '<meta name="next-size-adjust" content=""/>';

export function normalizeHtml(html, buildId = "") {
  let out = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/\/_next\/static\/[^"'\s)]+/g, "/_next/static/~")
    .replaceAll("<!-- -->", "");
  const sizeAdjusts = out.split(SIZE_ADJUST).length - 1;
  out = out.replaceAll(SIZE_ADJUST, "") + SIZE_ADJUST.repeat(sizeAdjusts);
  return buildId ? out.replaceAll(buildId, "~build~") : out;
}

function readBuild(dir) {
  const idFile = join(dir, "BUILD_ID");
  const buildId = existsSync(idFile) ? readFileSync(idFile, "utf8").trim() : "";
  return {
    routes: koRoutes(JSON.parse(readFileSync(join(dir, "prerender-manifest.json"), "utf8"))),
    page: (route) => normalizeHtml(readFileSync(htmlFile(dir, route), "utf8"), buildId),
  };
}

/** The Korean routes whose page differs between two builds, a route only one of them has included. */
export function koHtmlDiff(baseDir, headDir) {
  const base = readBuild(baseDir);
  const head = readBuild(headDir);
  const changed = [];
  for (const route of [...new Set([...base.routes, ...head.routes])].sort()) {
    if (!base.routes.includes(route)) changed.push(`${route} (new)`);
    else if (!head.routes.includes(route)) changed.push(`${route} (gone)`);
    else if (base.page(route) !== head.page(route)) changed.push(route);
  }
  return { pages: head.routes.length, changed };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [baseDir, headDir] = process.argv.slice(2);
  if (!baseDir || !headDir) {
    console.error("usage: node scripts/i18n/ko-html-diff.mjs <baseDir> <headDir>");
    process.exit(2);
  }
  const { pages, changed } = koHtmlDiff(baseDir, headDir);
  if (changed.length > 0) {
    console.error(`ko-html-diff: ${changed.length} Korean page(s) changed:`);
    for (const route of changed) console.error(`  ${route}`);
    process.exit(1);
  }
  console.log(`ko-html-diff: ok, ${pages} Korean pages, 0 changed`);
}
