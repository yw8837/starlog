import { STAGE_KEYS, TEN_GOD_KEYS } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { DEEP_TAROT_SYSTEM_EN } from "./prompts/intl/deepTarot";
import { MATCH_SYSTEM_EN } from "./prompts/intl/match";
import { NEWYEAR_SYSTEM_EN } from "./prompts/intl/newyear";
import { SAJU_SYSTEM_EN } from "./prompts/intl/saju";
import { TAROT_SYSTEM_EN } from "./prompts/intl/tarot";
import { commonViolationsIntl } from "./validateIntl";
import { newYearTextViolationsIntl, validateMatchTextIntl, type MatchFactsIntl } from "./validatePremiumIntl";
import { sajuTextViolationsIntl, type SajuFactsIntl } from "./validateSajuIntl";

/**
 * Review vf2 H3: a prompt must never ask for a sentence its own validator refuses. Every quoted example the five English system
 * prompts give as a way to write is run through that product's checks; the examples they give as what not to write are skipped.
 * The facts allow every glyph, Ten God and life stage, so an example is judged on its wording, not on one chart.
 */

const NEGATION = /\b(?:no|never|not|don't|do\s+not|avoid|instead\s+of|rather\s+than|nor|without|neither|leave\s+(?:\w+\s+)?out|refuse[sd]?)\b/i;
/** A clause that opens on (or ends with) an instruction to write gives a way to write, whatever it set aside before it. */
const DO_OPENING = /^(?:give|write|say|use|speak|name|describe|try|ask|keep|call|open|put|offer)\b/i;
const DO_CLOSING = /\b(?:write|say|use)$/i;
/** A section that is a list of what not to write: "# Never", or a lead line such as "Leave these out entirely …:". */
const NEVER_HEADING = /^#+\s*(?:never|don't|do\s+not|avoid)\b/i;
/** Between two quotes of one list: a comma, "or", "and". */
const LIST_GAP = /^[\s,;]*(?:(?:or|and)\s+)?$/;

interface Example {
  text: string;
  allowed: boolean;
}

/** Where the clause before a quote starts: after the last ". ", "; " or ": ", or after the list dash. */
const clauseStart = (before: string) => {
  let start = /^\s*-\s*/.exec(before)?.[0].length ?? 0;
  for (const m of before.matchAll(/[.!?;:]\s+/g)) start = Math.max(start, (m.index ?? 0) + m[0].length);
  return start;
};
const tidy = (s: string) => s.replace(/^[\s),;]+/, "").replace(/\(\s*$/, "").trim();

function examplesOf(prompt: string): Example[] {
  const out: Example[] = [];
  let lead = "";
  for (const line of prompt.split("\n")) {
    const bullet = /^\s*-\s/.test(line);
    if (!bullet) lead = line;
    let prevEnd = -1;
    let prevAllowed = true;
    for (const m of line.matchAll(/"([^"]*)"/g)) {
      const at = m.index ?? 0;
      let allowed: boolean;
      if (prevEnd >= 0 && LIST_GAP.test(line.slice(prevEnd, at))) allowed = prevAllowed;
      else {
        const start = clauseStart(line.slice(0, at));
        // what stands right before the quote decides first ("…, never as "this month""), then the clause it sits in
        const tail = tidy(line.slice(Math.max(start, prevEnd), at));
        const clause = tidy(line.slice(start, at));
        const after = line.slice(at + m[0].length);
        if (/^\)?\s*(?:is|are)\s+fine\b/i.test(after) || DO_OPENING.test(tail) || DO_CLOSING.test(tail)) allowed = true;
        else if (NEGATION.test(tail)) allowed = false;
        else if (DO_OPENING.test(clause)) allowed = true;
        else if (NEGATION.test(clause)) allowed = false;
        else allowed = !(bullet && (NEVER_HEADING.test(lead) || (/:\s*$/.test(lead) && NEGATION.test(lead))));
      }
      if (m[1]!.trim().length >= 3) out.push({ text: m[1]!, allowed });
      prevEnd = at + m[0].length;
      prevAllowed = allowed;
    }
  }
  return out;
}

const STEMS = [..."甲乙丙丁戊己庚辛壬癸"];
const BRANCHES = [..."子丑寅卯辰巳午未申酉戌亥"];
const FACTS: SajuFactsIntl = {
  allowed: {
    glyphs: [...STEMS, ...BRANCHES],
    tenGods: [...TEN_GOD_KEYS],
    stages: [...STAGE_KEYS],
    years: [1991, 2021, 2026, 2027, 2028, 2031],
  },
  limits: [],
  timeKnown: true,
  pillars: [{ gz: "辛未" }, { gz: "己亥" }, { gz: "丙寅" }, { gz: "甲午" }],
  luck: { cycles: [{ gz: "戊戌" }, { gz: "丁酉" }, { gz: "丙申" }] },
  annual: { gz: "丙午", beforeIpchun: false },
  nextAnnual: { gz: "丁未" },
  monthly: { current: { gz: "庚子" }, next: { gz: "辛丑" } },
  marriage: false,
};
const MATCH: MatchFactsIntl = {
  facts: FACTS,
  meBirthYear: 1991,
  partner: { pillars: [{ gz: "甲戌" }, { gz: "丙子" }, { gz: "壬辰" }], luck: { cycles: [{ gz: "丁丑", from: "2031-03" }] }, dayBranch: "辰", birthYear: 1994 },
  monthsAhead: ["2027-01", "2027-02", "2027-03"],
  relation: "friend",
  label: "Mina",
  concern: "",
};

const PRODUCTS: Record<string, { prompt: string; check: (text: string) => string[] }> = {
  tarot: { prompt: TAROT_SYSTEM_EN, check: (t) => { const o: string[] = []; commonViolationsIntl(t, "", o); return o; } },
  "deep tarot": { prompt: DEEP_TAROT_SYSTEM_EN, check: (t) => { const o: string[] = []; commonViolationsIntl(t, "", o); return o; } },
  saju: { prompt: SAJU_SYSTEM_EN, check: (t) => { const o: string[] = []; sajuTextViolationsIntl([t], FACTS, o); return o; } },
  "new year": { prompt: NEWYEAR_SYSTEM_EN, check: (t) => { const o: string[] = []; newYearTextViolationsIntl(t, FACTS, o); return o; } },
  compatibility: { prompt: MATCH_SYSTEM_EN, check: (t) => validateMatchTextIntl([t], MATCH) },
};

/** Hard refusals only: a style note is a nudge the retry does not hang on. */
const hardOnly = (violations: string[]) => violations.filter((v) => !v.startsWith("[style]"));

describe("the prompts never ask for what their validator refuses (review vf2 H3)", () => {
  it.each(Object.keys(PRODUCTS))("%s: every example given as a way to write passes the product's checks", (name) => {
    const { prompt, check } = PRODUCTS[name]!;
    const allowed = examplesOf(prompt).filter((e) => e.allowed);
    expect(allowed.length).toBeGreaterThan(15);
    const refused = allowed.map((e) => ({ example: e.text, violations: hardOnly(check(e.text)) })).filter((r) => r.violations.length);
    expect(refused).toEqual([]);
  });

  it("the period example leads with the month and gives the step, and the compatibility prompt speaks of the year instead", () => {
    const newYear = examplesOf(NEWYEAR_SYSTEM_EN);
    expect(newYear).toContainEqual({ text: "In March, try a slower morning", allowed: true });
    expect(newYear.map((e) => e.text)).not.toContain("March is a good month to try a slower morning");
    const match = examplesOf(MATCH_SYSTEM_EN);
    expect(match).toContainEqual({ text: "this year, try one shared evening a week", allowed: true });
    expect(match.map((e) => e.text)).not.toContain("In March, try a slower morning");
  });

  it("the sorting reads the lists of what not to write as such, and the ways to write as such", () => {
    const saju = examplesOf(SAJU_SYSTEM_EN);
    const sorted = (text: string) => saju.find((e) => e.text === text)?.allowed;
    for (const never of ["you will meet", "they will call", "definitely", "meant to be", "the odds", "trust the process", "boosts your luck", "this month", "the Indirect Wealth rises"]) {
      expect(sorted(never), never).toBe(false);
    }
    for (const way of ["if a message comes, keep it light", "you may notice", "now", "in the coming weeks", "if you move …, if you stay …", "Yang Fire Horse (丙午)", "putting your talents to use (Eating God, 食神)"]) {
      expect(sorted(way), way).toBe(true);
    }
  });

  it("the reader's first-person words and the bare chip label sort as what not to write, the chip named in a sentence and the second-person paraphrase as ways to write (review 2026-12-16)", () => {
    const tarot = examplesOf(TAROT_SYSTEM_EN);
    const sorted = (text: string) => tarot.find((e) => e.text === text)?.allowed;
    for (const never of ["Hold on where I am", "Employed", "where I am, as you put it", "that reliability is part of why new projects keep landing on you"]) {
      expect(sorted(never), never).toBe(false);
    }
    for (const way of ["since you're employed", "you want to hold on where you are"]) expect(sorted(way), way).toBe(true);
  });
});

describe("the scenes name no weekday or month (pilot 2026-12-15: \"a free Saturday\", \"a Friday evening\")", () => {
  const RULE = /A scene names no weekday, month or clock time: write "([^"]+)", never "[^"]+"/g;
  for (const [name, { prompt }] of Object.entries(PRODUCTS)) {
    it(name, () => {
      expect([...prompt.matchAll(RULE)].length, name).toBeGreaterThan(0);
    });
  }
  it("each product gives its own scene example, not one line copied everywhere (review LOW-10)", () => {
    const examples = new Set(Object.values(PRODUCTS).flatMap(({ prompt }) => [...prompt.matchAll(RULE)].map((m) => m[1])));
    expect(examples.size).toBeGreaterThanOrEqual(5);
  });
});
