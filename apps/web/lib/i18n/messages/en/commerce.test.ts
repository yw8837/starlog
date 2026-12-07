import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INTL_USD_CENTS } from "@/lib/intlPrice";

/**
 * The English commerce copy (plan 2026-12-07 task 1.5): products, pricing, pay, notify and api, read directly by English
 * modules as lib/sajuGrade.en.ts reads grade.json; no Korean namespace (lib/i18n/messages/index.ts does not list them).
 * Drafts until the owner's native review (O7). lib/i18n/enCopy.test.ts reads every file of this folder as copy, this one
 * too: the words it bans are written below with a bracketed letter, or with a "·" that unmask() takes out, so this file's
 * own text holds none of them.
 */
const DIR = fileURLToPath(new URL(".", import.meta.url));
const WEB = fileURLToPath(new URL("../../../../", import.meta.url));
const FILES = ["products", "pricing", "pay", "notify", "api"] as const;

const read = (name: string): unknown => JSON.parse(readFileSync(join(DIR, `${name}.json`), "utf8"));
const unmask = (text: string) => text.replaceAll("·", "");

const MONTH = "January|February|March|April|May|June|July|August|September|October|November|December";

const BANS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Hangul", /\p{Script=Hangul}/u],
  ["b·eta", /\bb[e]ta\b/i],
  [
    "vendor or model name",
    /\b(?:Cl[a]ude|Anthr[o]pic|Op[u]s|Sonn[e]t|Haik[u]|G[P]T|ChatG[P]T|Open[A]I|Gem[i]ni|LL[M]|Llama|Mistral|Dodo|Toss|Stripe|Paddle|PayPal|Lemon ?Squeezy)\b|\blanguage m[o]del\b/i,
  ],
  // Design 6.3: events stated as coming, sure promises, prophecy words, a dated event. Conditions and suggestions pass.
  [
    "prediction",
    new RegExp(
      [
        String.raw`\byou(?:'ll|’ll|\s+will)\b`,
        String.raw`\bwill\s+happen\b`,
        String.raw`\b(?:is|are|am)\s+going\s+to\b`,
        String.raw`\bguarant[e]e`,
        String.raw`\bdest[i]n(?:ed|y)\b`,
        String.raw`\bcertain\s+to\b`,
        String.raw`\bpredict`,
        String.raw`\bforecast`,
        String.raw`\bprophe(?:cy|sy|t)`,
        String.raw`\bfortune`,
        String.raw`\bin\s+(?:${MONTH})\b[^.]*\bwill\b`,
      ].join("|"),
      "i",
    ),
  ],
  ["score", /\bscores?\b|\brating\b|\b\d+\s?(?:\/|out of)\s?\d+\b|\d\s?%/i],
  ["fake urgency or discount", /\bonly\s+\d+\s+left\b|\bhurry\b|\blimited[- ]time\b|\bcountdown\b|\bends\s+(?:in|soon)\b|\boff\s+today\b|\bwas\s+\$/i],
  ["gender guess", /\b(?:he|she|him|his|her|hers)\b/i],
];

function problems(where: string, text: string): string[] {
  return BANS.filter(([, ban]) => ban.test(text)).map(([name]) => `${where}: ${name}`);
}

/** Every string value of a JSON tree, with its dotted place. */
function strings(node: unknown, where: string): Array<[string, string]> {
  if (typeof node === "string") return [[where, node]];
  if (node !== null && typeof node === "object") return Object.entries(node).flatMap(([key, value]) => strings(value, `${where}.${key}`));
  return [];
}

/**
 * The server code under `dir`: its .ts and .tsx files but tests and React hooks (use*.ts), which run in the browser and
 * give the client's own codes (NETWORK, TIMEOUT, INVALID of lib/reading/api.ts), worded by the default line.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(?:ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !/^use[A-Z]/.test(name) ? [path] : [];
  });
}

describe("the English commerce copy (plan 2026-12-07 task 1.5)", () => {
  it("reports each ban on a fixture, and lets design 6.3's conditions and suggestions through", () => {
    const fixture = {
      hangul: `Your card is ${String.fromCodePoint(0xbcc4)}`,
      prerelease: unmask("A b·eta feature"),
      vendor: unmask("Written with Cl·aude"),
      model: unmask("Made by a large language m·odel"),
      provider: "Checkout by Dodo",
      youWill: "In this reading you will meet someone",
      youll: "You'll get the job",
      happen: "Something big will happen",
      goingTo: "It is going to be your year",
      promise: unmask("Love is guarant·eed"),
      fixed: unmask("You two are dest·ined"),
      certain: "The plan is certain to work",
      predict: "We predict a calm spring",
      forecast: "Your yearly forecast",
      prophecy: "An ancient prophecy",
      fortune: "Fortune telling for 2027",
      dated: "In March the money will come",
      score: "Your love score",
      outOf: "Compatibility: 8/10",
      percent: "92% match",
      left: "Only 3 left",
      hurry: "Hurry, ends soon",
      was: "Now $9.99, was $19.99",
      gender: "Ask him what she wants",
      // design 6.3's allowed wording
      goodMonth: "A good month to rest and plan",
      watching: "Worth watching: how you share chores",
      ifTry: "If talks feel rushed, try a slower walk together",
      weWill: "We will email you once",
    };
    expect(strings(fixture, "fixture").flatMap(([where, text]) => problems(where, text))).toEqual([
      "fixture.hangul: Hangul",
      "fixture.prerelease: b·eta",
      "fixture.vendor: vendor or model name",
      "fixture.model: vendor or model name",
      "fixture.provider: vendor or model name",
      "fixture.youWill: prediction",
      "fixture.youll: prediction",
      "fixture.happen: prediction",
      "fixture.goingTo: prediction",
      "fixture.promise: prediction",
      "fixture.fixed: prediction",
      "fixture.certain: prediction",
      "fixture.predict: prediction",
      "fixture.forecast: prediction",
      "fixture.prophecy: prediction",
      "fixture.fortune: prediction",
      "fixture.dated: prediction",
      "fixture.score: score",
      "fixture.outOf: score",
      "fixture.percent: score",
      "fixture.left: fake urgency or discount",
      "fixture.hurry: fake urgency or discount",
      "fixture.was: fake urgency or discount",
      "fixture.gender: gender guess",
    ]);
  });

  it("is five JSON files of strings, none of them breaking a ban", () => {
    const copy = FILES.flatMap((name) => strings(read(name), name));
    for (const name of FILES) expect(copy.some(([where]) => where.startsWith(`${name}.`)), name).toBe(true);
    expect(copy.flatMap(([where, text]) => problems(where, text))).toEqual([]);
  });

  it("names each product of the dollar price table once, the new year and compatibility readings as the owner decided (drafts for review)", () => {
    const products = read("products") as Record<string, { name?: unknown; summary?: unknown }>;
    expect(Object.keys(products)).toEqual(Object.keys(INTL_USD_CENTS));
    for (const [id, product] of Object.entries(products)) {
      expect(typeof product.name, id).toBe("string");
      expect(typeof product.summary, id).toBe("string");
    }
    expect(products["newyear-2027"]?.name).toBe("Your 2027: themes to watch");
    expect(products.match?.name).toBe("Compatibility: how you two work together");
  });

  it("carries the disclaimer in the copy rules' words on the pricing page and at checkout", () => {
    for (const name of ["pricing", "pay"] as const) expect((read(name) as { disclaimer?: unknown }).disclaimer, name).toBe("For entertainment and self-reflection.");
  });

  it("has an English line for every error code of lib/api/http.ts, and a default for any other (design B12)", () => {
    const source = readFileSync(join(WEB, "lib/api/http.ts"), "utf8");
    const union = /export type ErrorCode =([^;]+);/.exec(source)?.[1] ?? "";
    const codes = [...union.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1] ?? "");
    expect(codes.length).toBeGreaterThanOrEqual(20);
    const api = read("api") as Record<string, unknown>;
    for (const code of [...codes, "default"]) expect(typeof api[code], code).toBe("string");
  });

  it("has a line for every code the pay and reading routes answer with", () => {
    const dirs = ["app/api/pay", "app/api/tarot", "app/api/saju", "app/api/premium", "app/api/followup", "app/api/readings", "lib/api", "lib/pay", "lib/premium"];
    const used = new Set(
      dirs.flatMap((dir) =>
        files(join(WEB, dir)).flatMap((file) =>
          [...readFileSync(file, "utf8").matchAll(/(?:errorResponse|errorPayload|GenerationError)\(\s*["']([A-Z_]+)["']|\bcode:\s*["']([A-Z_]+)["']/g)].map((m) => m[1] ?? m[2] ?? ""),
        ),
      ),
    );
    expect(used.size).toBeGreaterThan(10);
    const api = read("api") as Record<string, unknown>;
    expect([...used].filter((code) => typeof api[code] !== "string")).toEqual([]);
  });
});
