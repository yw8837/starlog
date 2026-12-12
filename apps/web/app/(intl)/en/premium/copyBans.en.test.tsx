// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import chapter from "@/lib/i18n/messages/en/chapter.json";
import premium from "@/lib/i18n/messages/en/premium.json";
import DeepTarotLanding from "./deep-tarot/page";
import MatchLanding from "./match/page";
import NewYearLanding from "./newyear-2027/page";

/**
 * The English premium copy bans (plan 2026-12-07 task 8.5), mirroring app/(ko)/premium/copyBans.test.tsx with the English
 * reading rules (design 6.3, D8): no vendor or model name, no beta framing, no accuracy or secret-method claim, no prediction
 * words, no score, no fake urgency or discount, no gender guess; over the new English copy (messages/en/premium.json and
 * chapter.json), every landing in every flag state, and no text under 13px in the English premium and chapter styles. The
 * banned words are written with a bracketed letter, so this file's own text holds none of them.
 */

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});

const MONTH = "January|February|March|April|May|June|July|August|September|October|November|December";
const BANS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Hangul", /\p{Script=Hangul}/u],
  ["b-eta or launch promotion", /\bb[e]ta\b|\blaunch (?:offer|special|price)\b/i],
  ["vendor or model name", /\b(?:Cl[a]ude|Anthr[o]pic|Op[u]s|Sonn[e]t|Haik[u]|G[P]T|ChatG[P]T|Open[A]I|Gem[i]ni|LL[M]|Llama|Mistral)\b|\blanguage m[o]del\b|\bA[I][- ]written\b/i],
  ["accuracy or secret-method claim", /\baccura(?:te|cy)\b|\bsecr[e]t\b|\bprov[e]n\b|\bhit rate\b|\bscientific/i],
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

function strings(node: unknown, where: string): Array<[string, string]> {
  if (typeof node === "string") return [[where, node]];
  if (node !== null && typeof node === "object") return Object.entries(node).flatMap(([key, value]) => strings(value, `${where}.${key}`));
  return [];
}

/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
const EN = join(WEB, "app/(intl)/en");
function cssUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? cssUnder(path) : name.endsWith(".module.css") ? [path] : [];
  });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("English premium copy and type size (plan 2026-12-07 task 8.5)", () => {
  it("each ban catches its fixture, and plain conditions and suggestions pass", () => {
    const fixture = {
      vendor: "Written by Cl" + "aude",
      claim: "Our sec" + "ret method",
      prediction: "In March you" + " will meet someone",
      score: "Your match: 87%",
      urgency: "Hu" + "rry, only 3 left",
      gender: "Ask h" + "er first",
      plain: "If plans pile up in March, one quiet evening may help. Where you two tend to clash, agree on one step first.",
    };
    expect(strings(fixture, "fixture").flatMap(([where, text]) => problems(where, text))).toEqual([
      "fixture.vendor: vendor or model name",
      "fixture.claim: accuracy or secret-method claim",
      "fixture.prediction: prediction",
      "fixture.score: score",
      "fixture.urgency: fake urgency or discount",
      "fixture.gender: gender guess",
    ]);
  });

  it("the new English copy: messages/en/premium.json and chapter.json", () => {
    const copy = [...strings(premium, "premium"), ...strings(chapter, "chapter")];
    expect(copy.length).toBeGreaterThan(40);
    expect(copy.flatMap(([where, text]) => problems(where, text))).toEqual([]);
  });

  it("every landing's main column, with sales on, with the notify form, and with neither", async () => {
    for (const [sales, notify] of [
      ["1", ""],
      ["", "1"],
      ["", ""],
    ] as const) {
      vi.stubEnv("NEXT_PUBLIC_EN_SALES", sales);
      vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", notify);
      for (const Landing of [NewYearLanding, MatchLanding, DeepTarotLanding]) {
        // The landing's own copy: the page's main column (the footer's business details and language switch are the shell's).
        const { container } = render(await Landing());
        const main = container.querySelector("main");
        expect(main).not.toBeNull();
        expect(problems(`${screen.getByRole("heading", { level: 1 }).textContent} sales=${sales} notify=${notify}`, main?.textContent ?? "")).toEqual([]);
        cleanup();
      }
    }
  });

  it("never sets text under 13px in the English premium and chapter styles", () => {
    const files = [...cssUnder(join(EN, "premium")), ...cssUnder(join(EN, "chapter"))];
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const file of files) {
      const css = readFileSync(file, "utf8");
      for (const [, size] of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) expect(Number(size), file).toBeGreaterThanOrEqual(13);
      expect(css, file).not.toMatch(/font-size:\s*var\(--fs-tab\)/);
    }
  });
});
