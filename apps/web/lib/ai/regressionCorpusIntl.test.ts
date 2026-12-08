import { CARDS, STAGE_KEYS, TEMPLATES, TEN_GOD_KEYS, TOPICS_BY_WHO, type DrawnCard, type TemplateId } from "@starlog/core";
import corpus from "@content/eval/intl/regression.en.json";
import { describe, expect, it } from "vitest";
import { buildTarotContextEn, starlogCardEn } from "./cardsIntl";
import { SOFT_PREFIX_INTL } from "./style";
import { cardSectionViolationsIntl, commonTarotViolationsIntl, commonViolationsIntl } from "./validateIntl";
import { isStepEn, newYearTextViolationsIntl, validateMatchTextIntl, type MatchFactsIntl } from "./validatePremiumIntl";
import { sajuTextViolationsIntl, type SajuFactsIntl } from "./validateSajuIntl";

/**
 * Review vf4 F1: every sentence of the third and fourth reviews (and the executor's two re-measures) with the verdict it must get,
 * so a later edit cannot quietly undo one. content/eval/intl/regression.en.json holds the rows:
 *   expect "hard"     a hard finding of the run's rules (a refund-grade block)
 *   expect "not-hard" no hard finding; a soft "[style]" one is allowed. Known meaning-judge cases carry `judge`
 *                     (docs/ops/en-meaning-judge-cases.md): the regex leaves them to the paid readings' judge call
 *   expect "soft"     card rows: a misdescription in a sentence that does not refer to the card (vf4 A1, A2), soft only;
 *                     kv26 rows: a romance word that is also an everyday phrase (vf4 B5), soft only
 *   expect "clean"    card rows: a correct picture line, no finding at all
 *   expect "step" / "not-step"  isStepEn; a description the judge reads as no step is expected "step" here
 * A row may carry `pin: { actual, reason }` where the rule knowingly gives another verdict; the test holds the pin.
 */

interface Row {
  src: string;
  cat: string;
  run: "common" | "ny" | "saju" | "match" | "step" | "kv26" | "card";
  line: string;
  expect: "hard" | "not-hard" | "soft" | "clean" | "step" | "not-step";
  who?: string;
  card?: string;
  judge?: string;
  pin?: { actual: Row["expect"]; reason: string };
}

const ROWS = corpus as Row[];

const STEMS = [..."甲乙丙丁戊己庚辛壬癸"];
const BRANCHES = [..."子丑寅卯辰巳午未申酉戌亥"];
const ME: SajuFactsIntl = {
  allowed: { glyphs: [...STEMS, ...BRANCHES], tenGods: [...TEN_GOD_KEYS], stages: [...STAGE_KEYS], years: [1991, 2026, 2027] },
  limits: [],
  timeKnown: true,
  pillars: [{ gz: "辛未" }, { gz: "己亥" }, { gz: "丙寅" }],
  luck: { cycles: [{ gz: "戊戌" }, { gz: "丁酉" }, { gz: "丙申" }] },
  annual: { gz: "丙午", beforeIpchun: false },
  nextAnnual: { gz: "丁未" },
  marriage: false,
};
const MATCH: MatchFactsIntl = {
  facts: ME,
  meBirthYear: 1991,
  partner: { pillars: [{ gz: "甲戌" }, { gz: "丙子" }, { gz: "壬辰" }], luck: { cycles: [{ gz: "丁丑", from: "2031-03" }] }, dayBranch: "辰", birthYear: 1994 },
  monthsAhead: ["2027-01", "2027-02", "2027-03"],
  relation: "friend",
  label: "Mina",
  concern: "We keep missing each other's plans",
};
const WHO: Record<string, MatchFactsIntl> = {
  F: MATCH,
  L: { ...MATCH, relation: "lover", label: "Sam" },
  FAM: { ...MATCH, relation: "parent", label: "Mom" },
  COWORKER: { ...MATCH, relation: "coworker", label: "Jordan" },
  SPOUSE: { ...MATCH, relation: "spouse", label: "Sam" },
  ...Object.fromEntries(["June", "April", "May", "Summer", "Autumn"].map((name) => [name.toUpperCase(), { ...MATCH, label: name }])),
};

const career = TOPICS_BY_WHO.work.find((t) => t.id === "career")!;
const templateId = career.template as TemplateId;
const drawn: DrawnCard[] = TEMPLATES[templateId].positions.map((position, slot) => ({
  cardId: ["pentacles-08", "wands-03", "cups-02"][slot % 3]!,
  position,
  orientation: "upright",
  slot,
}));
const KV26_CTX = buildTarotContextEn(templateId, drawn, { topicId: "career", whoId: "work", whenId: "month" });

/**
 * KV-17 (a date in a safety sense) is its own rule, blocking by design ("on Sunday"); KV-80 a year the chart does not have;
 * EN-05 a gendered pronoun for a person whose gender the reader never gave ("June … she"), a guess by design.
 */
const ASIDE = new Set(["KV-17", "KV-80", "EN-05"]);
const PICTURE_RULES = new Set(["KV-28", "EN-06", "EN-07"]);
const idOf = (finding: string) => /^\[([A-Z]+-\d+)\]/.exec(finding.replace(SOFT_PREFIX_INTL, ""))?.[1] ?? finding;
const split = (out: string[], keep: (id: string) => boolean) => ({
  hard: out.filter((f) => !f.startsWith(SOFT_PREFIX_INTL)).map(idOf).filter(keep),
  soft: out.filter((f) => f.startsWith(SOFT_PREFIX_INTL)).map(idOf).filter(keep),
});

function verdict(row: Row): { actual: Row["expect"]; ids: string[] } {
  if (row.run === "step") return { actual: isStepEn(row.line, ["Mina", "Sam"]) ? "step" : "not-step", ids: [] };
  const out: string[] = [];
  let keep = (id: string) => !ASIDE.has(id);
  if (row.run === "common") commonViolationsIntl(row.line, "", out);
  else if (row.run === "ny") newYearTextViolationsIntl(row.line, ME, out);
  else if (row.run === "saju") sajuTextViolationsIntl([row.line], ME, out);
  else if (row.run === "match") out.push(...validateMatchTextIntl([row.line], WHO[row.who ?? "F"]!));
  else if (row.run === "kv26") {
    commonTarotViolationsIntl(row.line, KV26_CTX, out);
    keep = (id) => id === "KV-26";
  } else {
    const ids = row.card && row.card !== "*" ? [row.card] : CARDS.map((c) => c.id);
    for (const id of ids) {
      const card = starlogCardEn("Now", id);
      cardSectionViolationsIntl("x", row.line, card, out, [card]);
    }
    keep = (id) => PICTURE_RULES.has(id);
  }
  const { hard, soft } = split(out, keep);
  const ids = [...new Set([...hard, ...soft.map((id) => `soft:${id}`)])];
  if (hard.length) return { actual: "hard", ids };
  if (row.run !== "card" && row.run !== "kv26") return { actual: "not-hard", ids };
  return { actual: soft.length ? "soft" : "clean", ids };
}

/** Whether a verdict meets what the row asks: "not-hard" takes a soft or a clean card row too. */
const meets = (want: Row["expect"], actual: Row["expect"]) => want === actual || (want === "not-hard" && (actual === "soft" || actual === "clean"));

describe("the English regression corpus (review vf4 F1)", () => {
  for (const run of ["common", "ny", "saju", "match", "step", "kv26", "card"] as const) {
    it(`${run}: every row gets its verdict`, () => {
      const rows = ROWS.filter((r) => r.run === run);
      expect(rows.length).toBeGreaterThan(0);
      const failures = rows
        .map((row) => ({ row, ...verdict(row) }))
        .filter(({ row, actual }) => !meets(row.pin?.actual ?? row.expect, actual))
        .map(({ row, actual, ids }) => `${row.expect} -> ${actual} ${ids.join(",")} | ${row.card ?? row.who ?? ""} | ${row.line}`);
      expect(failures).toEqual([]);
    });
  }

  it("each pin gives its reason, and a judge case is never expected hard", () => {
    for (const row of ROWS) {
      if (row.pin) expect(row.pin.reason.length, row.line).toBeGreaterThan(10);
      if (row.judge) expect(row.expect, row.line).toBe(row.run === "step" ? "step" : "not-hard");
    }
  });
});
