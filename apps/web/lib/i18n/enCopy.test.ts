import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The English copy bans (plan 2026-12-02, Global constraints) over messages/en/** and content/i18n/en/**.
 * Scores in readings, gender guessing and "plain word first, the term in brackets" need a reader, not a pattern.
 */
const WEB = fileURLToPath(new URL("../..", import.meta.url));
const ROOTS = [join(WEB, "lib/i18n/messages/en"), join(WEB, "../../content/i18n/en")];

const BANS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Hangul", /[가-힣ᄀ-ᇿ㄰-㆏]/],
  ["josa", /\{\s*\w+\s*,\s*josa\s*,/],
  // "balance" and "points" are natural saju and tarot English too: the copy says "mix", "spread", "how even".
  ["currency word", /stardust|moonlight|\bpoints\b|\bcredits\b|\bbalance\b/i],
  ["beta", /\bbeta\b/i],
  ["outcome promise", /\bguarantee[ds]?\b|\bwill definitely\b/i],
  ["vendor or model name", /\b(?:Claude|Anthropic|Opus|Sonnet|Haiku|GPT|ChatGPT|OpenAI|Gemini|LLM)\b|\blanguage model\b/i],
];
/** Destiny and fate only where the card Wheel of Fortune is named. */
const FATE = /\b(?:destiny|destined|fate|fated)\b/i;

function problems(where: string, text: string): string[] {
  const out = BANS.filter(([, ban]) => ban.test(text)).map(([name]) => `${where}: ${name}`);
  if (FATE.test(text) && !text.includes("Wheel of Fortune")) out.push(`${where}: destiny or fate`);
  return out;
}

function strings(node: unknown, where: string): Array<[string, string]> {
  if (typeof node === "string") return [[where, node]];
  if (node !== null && typeof node === "object") return Object.entries(node).flatMap(([key, value]) => strings(value, `${where}.${key}`));
  return [];
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/** A JSON file's string values, any other file's whole text. */
function copyOf(path: string): Array<[string, string]> {
  const where = relative(join(WEB, "../.."), path).split(sep).join("/");
  const text = readFileSync(path, "utf8");
  return path.endsWith(".json") ? strings(JSON.parse(text), where) : [[where, text]];
}

describe("English copy", () => {
  it("reports each ban in a fixture, and lets the Wheel of Fortune name fate", () => {
    const fixture = {
      hangul: "Your card is 별",
      josa: "{name, josa, 을/를} drew a card",
      currency: "Collect stardust to open it",
      beta: "A beta feature",
      promise: "Love is guaranteed",
      definitely: "You will definitely meet them",
      vendor: "Written with Claude",
      fate: "It is your destiny",
      wheel: "Wheel of Fortune: the turn of fate",
      plain: "Rest phase (Death, 死): an even mix of the five elements",
    };
    expect(strings(fixture, "fixture").flatMap(([where, text]) => problems(where, text))).toEqual([
      "fixture.hangul: Hangul",
      "fixture.josa: Hangul",
      "fixture.josa: josa",
      "fixture.currency: currency word",
      "fixture.beta: beta",
      "fixture.promise: outcome promise",
      "fixture.definitely: outcome promise",
      "fixture.vendor: vendor or model name",
      "fixture.fate: destiny or fate",
    ]);
  });

  it("keeps every ban in messages/en and content/i18n/en", () => {
    const copy = ROOTS.filter((root) => existsSync(root)).flatMap((root) => files(root).flatMap(copyOf));
    expect(copy.length).toBeGreaterThan(0);
    expect(copy.flatMap(([where, text]) => problems(where, text))).toEqual([]);
  });

  it("names saju as the owner decided (2026-12-02), \"Four Pillars (Saju)\", in the translators' glossary as in the English tab and @starlog/core's English saju terms", () => {
    const glossary = JSON.parse(readFileSync(join(WEB, "../../content/i18n/glossary.json"), "utf8")) as { terms: Record<string, Record<string, string>> };
    const shell = JSON.parse(readFileSync(join(WEB, "lib/i18n/messages/en/shell.json"), "utf8")) as { tabs: { saju: string } };
    const core = JSON.parse(readFileSync(join(WEB, "../../packages/core/src/i18n/data/en.json"), "utf8")) as { saju: { terms: { saju: string } } };
    expect(glossary.terms.saju?.en).toBe("Four Pillars (Saju)");
    expect(shell.tabs.saju).toBe(glossary.terms.saju?.en);
    expect(core.saju.terms.saju).toBe(glossary.terms.saju?.en);
  });
});
