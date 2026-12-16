// Fails when paid reading text reaches the client bundle (apps/web/.next/static), when an AI
// model or vendor name does (model names stay blind on every user surface; ids like claude-…), or
// when a secret does (Toss secret-key prefixes, and the real values this shell holds).
// Paid text may only travel as server-rendered props of an opened chapter, never in static JS/CSS.
// Also fails when English copy reaches a chunk a prerendered Korean page loads (plan 2026-12-02 Stage 0.3).
// usage: pnpm check:bundle   (after `pnpm build`; `pnpm build` runs it too)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { htmlFile, koRoutes } from "./i18n/ko-html-diff.mjs";
import { serviceAccountProbes } from "./secretProbes.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const staticDir = join(root, "apps/web/.next/static");
const samples = ["content/samples/saju-prologue.ko.json", "content/samples/tarot-contact.ko.json"];
/** P5: the premium samples' whole reading is paid text, rendered on the server by the sample pages only. */
const premiumSamples = ["content/samples/premium/tarot-deep.json", "content/samples/premium/match.json", "content/samples/premium/match-2.json", "content/samples/premium/newyear-2027.json"];
/**
 * Free reference text a client page may legitimately ship (the cards' KB, the core catalog). The placeholder premium
 * samples are mock outputs built from it, so a probe found there is not paid text and is left out.
 */
const freeSources = ["apps/web/lib/kb/cards.generated.json", ...filesUnder(join(root, "packages/core/src")).map((path) => relative(root, path))];

function filesUnder(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else if (/\.(ts|json)$/.test(name)) out.push(path);
  }
  return out;
}

/** Every long string under `paid` (headings excepted: they are the free locked list) and the story body. */
function probesFrom(sample) {
  const out = [];
  const walk = (value, key) => {
    if (typeof value === "string") {
      if (key !== "heading" && value.length >= 20) out.push(value.slice(0, 24));
    } else if (Array.isArray(value)) {
      value.forEach((item) => walk(item, key));
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  walk(sample.paid, "paid");
  if (sample.story?.body) out.push(sample.story.body.slice(0, 24));
  return out;
}

/** P5: every long string of a premium sample's reading (headings excepted, as above), minus free reference text. */
function premiumProbesFrom(sample, freeText) {
  return probesFrom({ paid: sample.reading }).filter((probe) => !freeText.includes(probe));
}

const escapeNonAscii = (text) => text.replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/**
 * The forms a probe can take inside a bundle: as written, with its double quotes escaped (a string
 * literal or JSON inside JS), and each of those with non-ASCII as \uXXXX escapes (either case).
 */
function forms(probe) {
  const quoted = [...new Set([probe, probe.replaceAll('"', '\\"')])];
  return [...new Set(quoted.flatMap((text) => [text, escapeNonAscii(text), escapeNonAscii(text).toLowerCase()]))];
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield path;
  }
}

/** The src of every <script src> of a page, as written. */
export function scriptSrcs(html) {
  return [...html.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi)].map((match) => match[1]);
}

/**
 * English copy (plan 2026-12-02 Stage 0.3): the first 40 characters of every string at least that long in
 * messages/en/*.json and, once it exists, lib/decision.en.generated.json.
 */
export function englishProbes(webDir) {
  const messages = join(webDir, "lib/i18n/messages/en");
  const decision = join(webDir, "lib/decision.en.generated.json");
  const sources = readdirSync(messages).filter((name) => name.endsWith(".json")).map((name) => join(messages, name));
  if (existsSync(decision)) sources.push(decision);
  const out = new Set();
  const walk = (value) => {
    if (typeof value === "string") {
      if (value.length >= 40) out.add(value.slice(0, 40));
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(walk);
    }
  };
  for (const file of sources) walk(JSON.parse(readFileSync(file, "utf8")));
  return [...out];
}

/**
 * Zone ids only the western zone table (zoneTablesWest.ts, loaded by the English code paths alone) carries. Its symbol names do not
 * survive minification, these string literals do; none is in the Korean tables or the Korean pages' own code.
 */
export const WESTERN_ZONE_PROBES = ["America/St_Johns", "Australia/Hobart", "America/Regina", "Europe/London"];

/** The probes found in a chunk named by a <script src> of a prerendered Korean page, as `<chunk under nextDir>: English "<probe>"`. */
export function koScriptHits(nextDir, probes, label = "English") {
  const manifest = JSON.parse(readFileSync(join(nextDir, "prerender-manifest.json"), "utf8"));
  const chunks = new Set();
  for (const route of koRoutes(manifest)) {
    for (const src of scriptSrcs(readFileSync(htmlFile(nextDir, route), "utf8"))) {
      const path = src.split(/[?#]/)[0];
      if (path.startsWith("/_next/static/")) chunks.add(path.slice("/_next/".length));
    }
  }
  const hits = [];
  for (const chunk of [...chunks].sort()) {
    const text = readFileSync(join(nextDir, chunk), "utf8");
    for (const probe of probes) {
      if (forms(probe).some((form) => text.includes(form))) hits.push(`${chunk}: ${label} "${probe}"`);
    }
  }
  return hits;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const freeReference = freeSources.map((file) => readFileSync(join(root, file), "utf8")).join(" ");
  const probes = [
    // The review's probe strings, kept verbatim.
    "태어난 달의 지지 자수(子水)는 병화에게 정관",
    "먼저 보내도 괜찮아요. 다만 카드가 힘을 실어",
    ...samples.flatMap((file) => probesFrom(JSON.parse(readFileSync(join(root, file), "utf8")))),
    ...premiumSamples.flatMap((file) => premiumProbesFrom(JSON.parse(readFileSync(join(root, file), "utf8")), freeReference)),
  ];

  // A probe must be real paid text, and never also free text (or the check would be meaningless).
  for (const file of samples) {
    const sample = JSON.parse(readFileSync(join(root, file), "utf8"));
    const freeText = JSON.stringify(sample.free);
    for (const probe of probes) {
      if (freeText.includes(probe)) throw new Error(`probe is free text in ${file}: ${probe}`);
    }
  }

  /**
   * Model and vendor names that must never ship to the browser (case-sensitive, as written). Not the
   * bare word "Gemini": it is also the zodiac sign 쌍둥이자리 in the 별자리 인연 catalog.
   */
  const blindProbes = ["claude-", "Claude", "클로드", "Opus", "오푸스", "Sonnet", "GPT", "gemini-", "Google Gemini", "제미나이"];

  // Secrets must never reach the browser: Toss, Google OAuth (GOCSPX-) and Anthropic (sk-ant-) secret-key
  // prefixes, and the real values when this shell has them (reported by name only, never printed).
  const SECRET_PREFIXES = ["test_gsk_", "live_gsk_", "test_sk_", "live_sk_", "GOCSPX-", "sk-ant-"];
  const SECRET_NAMES = ["TOSS_SECRET_KEY", "KAKAO_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET", "STARLOG_ACCOUNT_SECRET", "STARLOG_SIGNING_SECRET", "STARLOG_CRON_SECRET", "ANTHROPIC_API_KEY", "STARLOG_OWNER_CODE", "REVIEW_LOGIN_ID", "REVIEW_LOGIN_PASSWORD", "TURNSTILE_SECRET_KEY", "PLAY_SERVICE_ACCOUNT_JSON"];
  const secretProbes = [
    ...SECRET_PREFIXES.map((prefix) => ({ label: `secret key prefix ${prefix}`, value: prefix })),
    ...SECRET_NAMES.flatMap((name) => {
      const value = process.env[name]?.trim();
      return value && value.length >= 8 ? [{ label: `value of ${name}`, value }] : [];
    }),
    // The service account's key leaks in pieces too (scripts/secretProbes.mjs).
    ...serviceAccountProbes(process.env.PLAY_SERVICE_ACCOUNT_JSON),
  ];

  if (!existsSync(staticDir)) {
    console.error(`check-client-bundle: ${relative(root, staticDir)} not found. Run \`pnpm build\` first.`);
    process.exit(2);
  }

  let scanned = 0;
  const hits = [];
  for (const path of files(staticDir)) {
    if (!/\.(js|mjs|css|json|txt|html|map)$/.test(path)) continue;
    scanned++;
    const text = readFileSync(path, "utf8");
    for (const probe of probes) {
      if (forms(probe).some((form) => text.includes(form))) hits.push(`${relative(root, path)}: ${probe}`);
    }
    for (const name of blindProbes) {
      if (forms(name).some((form) => text.includes(form))) hits.push(`${relative(root, path)}: model/vendor name "${name}"`);
    }
    for (const probe of secretProbes) {
      if (text.includes(probe.value)) hits.push(`${relative(root, path)}: ${probe.label}`);
    }
  }

  // English copy must not reach a chunk a Korean page loads (plan 2026-12-02 Stage 0.3).
  const enProbes = englishProbes(join(root, "apps/web"));
  hits.push(...koScriptHits(join(root, "apps/web/.next"), enProbes).map((hit) => `apps/web/.next/${hit}`));

  // The western zone table must not reach a chunk a Korean page loads either (plan 2026-12-15): it is ~11 kB gzipped of English-only data.
  hits.push(...koScriptHits(join(root, "apps/web/.next"), WESTERN_ZONE_PROBES, "western zone table").map((hit) => `apps/web/.next/${hit}`));

  if (hits.length > 0) {
    console.error(`check-client-bundle: paid text, model names, secrets or English text on Korean pages found in the client bundle (${hits.length} hits):`);
    for (const hit of hits) console.error(`  ${hit}`);
    process.exit(1);
  }
  console.log(`check-client-bundle: ok, ${probes.length} paid-text probes, ${blindProbes.length} model-name probes, ${secretProbes.length} secret probes, ${enProbes.length} English probes and ${WESTERN_ZONE_PROBES.length} western-zone probes on Korean pages, ${scanned} static files, 0 hits`);
}
