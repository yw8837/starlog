import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { bannedReach, rel, sources, WEB } from "../i18n/testing/importWalk";
import * as CORE_EN from "./prompts/intl/core";
import * as LENGTHS_EN from "./prompts/intl/lengths";
import * as STYLE_EN from "./prompts/intl/style";
import * as SCHEMAS_INTL from "./schemasIntl";
import * as VALIDATE_INTL from "./validateIntl";
import * as PREMIUM_INTL from "./validatePremiumIntl";
import * as SAJU_INTL from "./validateSajuIntl";

/**
 * docs/ops/en-validator-parity.md against the English validator tests (plan 2026-12-07 task 6.3): every rule row says "ported as",
 * "not applicable because" or "deferred to 6.x because", every ported id has a case in one of the English validator tests
 * (TESTS below: validateIntl, validateSajuIntl, validatePremiumIntl, generateIntl, newyearIntl, matchIntl; a `rule("<id>", …)`
 * call, read from the syntax tree, whose cases
 * lib/ai/testing/intlFixtures.ts names "<id> fails: …" and "<id> passes: …"), no case names an id the table lacks or does not
 * port, and the table's count line matches its rows. Then the review's guards: the deferred rows (M2), the Korean rule sites the
 * table was written from (M5), no stateful exported regex (L2) and no production path to the test fixtures (L6).
 */

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const TABLE = read("../../../../docs/ops/en-validator-parity.md");
const TESTS = ["./validateIntl.test.ts", "./validateSajuIntl.test.ts", "./validatePremiumIntl.test.ts", "./generateIntl.test.ts", "./newyearIntl.test.ts", "./matchIntl.test.ts"].map(read);

type Status = "ported" | "not applicable" | "deferred";
const ROW = /^\|\s*([A-Z]{2}-\d{2,3})\s*\|(.*)$/;
const STATUSES: ReadonlyArray<readonly [Status, RegExp]> = [
  ["ported", /\|\s*ported as\b/],
  ["not applicable", /\|\s*not applicable because\b/],
  ["deferred", /\|\s*deferred to 6\.\d+ because\b/],
];
const DEFERRED_TASK = /\|\s*deferred to (6\.\d+) because\b/;

function tableRows(table: string): Array<{ id: string; status: Status | null; task: string | null }> {
  return table.split("\n").flatMap((line) => {
    const m = ROW.exec(line.trim());
    if (!m) return [];
    const said = STATUSES.filter(([, re]) => re.test(m[2]!)).map(([status]) => status);
    return [{ id: m[1]!, status: said.length === 1 ? said[0]! : null, task: DEFERRED_TASK.exec(m[2]!)?.[1] ?? null }];
  });
}

/** The ids of the `rule("<id>", …)` calls in a source, from its syntax tree: a comment or a string that spells one is no call (review M5). */
function ruleCallIds(source: string): string[] {
  const file = ts.createSourceFile("cases.ts", source, ts.ScriptTarget.Latest);
  const ids: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "rule") {
      const [first] = node.arguments;
      if (first && ts.isStringLiteralLike(first)) ids.push(first.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return ids;
}
const testedIds = (sources: readonly string[]) => new Set(sources.flatMap(ruleCallIds));

/** Everything wrong between a table and the test sources; [] when they agree. */
function parityProblems(table: string, sources: readonly string[]): string[] {
  const rows = tableRows(table);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) problems.push(`${row.id} is listed twice`);
    seen.add(row.id);
    if (!row.status) problems.push(`${row.id} says not exactly one of "ported as", "not applicable because", "deferred to 6.x because"`);
  }
  const tested = testedIds(sources);
  const status = new Map(rows.map((r) => [r.id, r.status]));
  for (const row of rows) if (row.status === "ported" && !tested.has(row.id)) problems.push(`${row.id} is ported but has no rule("${row.id}") case`);
  for (const id of tested) {
    if (!status.has(id)) problems.push(`${id} has cases but no row in the table`);
    else if (status.get(id) !== "ported") problems.push(`${id} has cases but the table does not port it`);
  }
  const counts = /한국어 규칙 (\d+)개 = ported (\d+)개 \+ not applicable (\d+)개 \+ deferred (\d+)개\(([^)]*)\)/.exec(table);
  const extra = /영어에만 더한 규칙 (\d+)개\(([^)]*)\)/.exec(table);
  if (!counts || !extra) return [...problems, "the count line is missing"];
  const korean = rows.filter((r) => !/^(?:EN|NP)-/.test(r.id));
  const english = rows.filter((r) => /^(?:EN|NP)-/.test(r.id));
  const want = (label: string, stated: number, actual: number) => {
    if (stated !== actual) problems.push(`the count line says ${label} ${stated}, the rows have ${actual}`);
  };
  const by = (list: typeof rows, s: Status) => list.filter((r) => r.status === s).length;
  want("Korean rules", Number(counts[1]), korean.length);
  want("ported", Number(counts[2]), by(korean, "ported"));
  want("not applicable", Number(counts[3]), by(korean, "not applicable"));
  want("deferred", Number(counts[4]), by(korean, "deferred"));
  for (const [, prefix, total, ported, na, deferred] of counts[5]!.matchAll(/([A-Z]{2}) (\d+) = (\d+) \+ (\d+) \+ (\d+)/g)) {
    const mine = korean.filter((r) => r.id.startsWith(`${prefix}-`));
    want(`${prefix} rules`, Number(total), mine.length);
    want(`${prefix} ported`, Number(ported), by(mine, "ported"));
    want(`${prefix} not applicable`, Number(na), by(mine, "not applicable"));
    want(`${prefix} deferred`, Number(deferred), by(mine, "deferred"));
  }
  want("English-only rules", Number(extra[1]), english.length);
  for (const [, prefix, total] of extra[2]!.matchAll(/([A-Z]{2}) (\d+)/g)) want(`${prefix} rules`, Number(total), english.filter((r) => r.id.startsWith(`${prefix}-`)).length);
  for (const r of english) if (r.status !== "ported") problems.push(`${r.id} is English-only and must be ported`);
  return problems;
}

/**
 * Review M2: the rows whose English rule waits for the task that writes its product part (6.4 prompts, 6.5 new year, 6.6
 * compatibility). Tasks 6.5 and 6.6 ported the last of them, so none waits; a row deferred again fails here.
 */
const DEFERRED: Readonly<Record<string, string>> = {};

type Sites = { pushes: number; tuples: number; ids: number; regexes: number };
/**
 * The Korean rule sites the table was written from (HEAD b0872e5a), counted on the syntax tree: `.push(` calls, `[regex, …]`
 * tuples, `{ id: "…" }` entries, and regexes (literals and RegExp()). A tripwire (review M5): when a count moves, a Korean rule
 * may have come or gone; re-read the file, bring the table and the English validators in step, then move the pin.
 */
const KOREAN_SITES: Readonly<Record<string, Sites>> = {
  "validate.ts": { pushes: 85, tuples: 29, ids: 0, regexes: 112 },
  "validateSajuTopics.ts": { pushes: 26, tuples: 0, ids: 0, regexes: 33 },
  "validatePremium.ts": { pushes: 36, tuples: 3, ids: 0, regexes: 19 },
  "style.ts": { pushes: 1, tuples: 0, ids: 11, regexes: 18 },
  "voice.ts": { pushes: 19, tuples: 11, ids: 0, regexes: 35 },
  "care.ts": { pushes: 0, tuples: 0, ids: 0, regexes: 1 },
};

function ruleSites(source: string): Sites {
  const file = ts.createSourceFile("rules.ts", source, ts.ScriptTarget.Latest);
  const sites: Sites = { pushes: 0, tuples: 0, ids: 0, regexes: 0 };
  const isRegExpCall = (node: ts.Node) => (ts.isNewExpression(node) || ts.isCallExpression(node)) && ts.isIdentifier(node.expression) && node.expression.text === "RegExp";
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "push") sites.pushes++;
    if (ts.isArrayLiteralExpression(node) && node.elements[0]?.kind === ts.SyntaxKind.RegularExpressionLiteral) sites.tuples++;
    if (ts.isObjectLiteralExpression(node) && node.properties.some((p) => ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "id" && ts.isStringLiteralLike(p.initializer))) sites.ids++;
    if (node.kind === ts.SyntaxKind.RegularExpressionLiteral || isRegExpCall(node)) sites.regexes++;
    ts.forEachChild(node, visit);
  };
  visit(file);
  return sites;
}

/** Every RegExp an exported value holds, walking arrays and plain objects (not class instances such as schemas). */
function regexesIn(value: unknown, seen = new Set<unknown>()): RegExp[] {
  if (value instanceof RegExp) return [value];
  if (!value || typeof value !== "object" || seen.has(value)) return [];
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return [];
  seen.add(value);
  return Object.values(value).flatMap((v) => regexesIn(v, seen));
}
const INTL_MODULES: Record<string, Record<string, unknown>> = {
  validateIntl: VALIDATE_INTL, validateSajuIntl: SAJU_INTL, validatePremiumIntl: PREMIUM_INTL, schemasIntl: SCHEMAS_INTL,
  "prompts/intl/core": CORE_EN, "prompts/intl/style": STYLE_EN, "prompts/intl/lengths": LENGTHS_EN,
};

/** Production code: apps/web's app, components, lib and ai-proxy, and its top-level config and worker, without the testing helpers. */
const TESTING = /(?:^|\/)testing\//;
const productionFiles = () =>
  [...["app", "components", "lib", "ai-proxy"].flatMap((dir) => sources(join(WEB, dir))), ...["next.config.ts", "open-next.config.ts", "worker.mjs"].map((f) => join(WEB, f))].filter(
    (file) => !TESTING.test(rel(file)),
  );

describe("docs/ops/en-validator-parity.md", () => {
  it("has rows for every Korean and English-only rule", () => {
    const rows = tableRows(TABLE);
    expect(rows.length).toBe(226);
    expect(rows.filter((r) => r.status === "ported").length).toBe(169);
    expect(rows.filter((r) => r.status === "deferred").length).toBe(0);
  });

  it("agrees with the English validator tests", () => expect(parityProblems(TABLE, TESTS)).toEqual([]));

  it("defers exactly the rows review M2 named, each to its task (review M2)", () => {
    const deferred = Object.fromEntries(tableRows(TABLE).filter((r) => r.status === "deferred").map((r) => [r.id, r.task]));
    expect(deferred).toEqual(DEFERRED);
  });

  it("finds a ported id without a case, a case without a row, a deferred id with cases and a wrong count; a comment or a string is no case", () => {
    const table = [
      "**개수: 한국어 규칙 2개 = ported 2개 + not applicable 0개 + deferred 0개(KV 2 = 2 + 0 + 0). 영어에만 더한 규칙 0개(EN 0), 전부 ported.**",
      "| KV-01 | a | b | ported as `KV-01` |",
      "| KV-02 | a | b | ported as `KV-02` |",
      "| KV-03 | a | b | not applicable because c |",
      "| KV-04 | a | b | deferred to 6.5 because d |",
    ].join("\n");
    const cases = [
      'rule("KV-01", f, "a", "b");',
      'rule("KV-03", f, "a", "b");',
      'rule("KV-99", f, "a", "b");',
      '// rule("KV-02", f, "a", "b");\nconst s = \'rule("KV-02", f, "a", "b")\';',
      'rule(\n  "KV-04",\n  f,\n  "a",\n  "b",\n);',
    ];
    expect(parityProblems(table, cases)).toEqual([
      'KV-02 is ported but has no rule("KV-02") case',
      "KV-03 has cases but the table does not port it",
      "KV-99 has cases but no row in the table",
      "KV-04 has cases but the table does not port it",
      "the count line says Korean rules 2, the rows have 4",
      "the count line says not applicable 0, the rows have 1",
      "the count line says deferred 0, the rows have 1",
      "the count line says KV rules 2, the rows have 4",
      "the count line says KV not applicable 0, the rows have 1",
      "the count line says KV deferred 0, the rows have 1",
    ]);
  });
});

describe("the review's guards", () => {
  it("the Korean validators still have the rule sites the table was written from (review M5)", () => {
    const found = Object.fromEntries(Object.keys(KOREAN_SITES).map((f) => [f, ruleSites(read(`./${f}`))]));
    expect(found).toEqual(KOREAN_SITES);
  });

  it("counts a rule site on the syntax tree: a tuple over two lines counts, a push in a comment does not", () => {
    expect(ruleSites('const T = [\n  [\n    /a/,\n    "x",\n  ],\n];\n// out.push("no");\nout.push(new RegExp("b"));')).toEqual({ pushes: 1, tuples: 1, ids: 0, regexes: 2 });
  });

  it("the English modules export no RegExp with the g or y flag, whose lastIndex would carry between calls (review L2)", () => {
    expect(regexesIn({ a: [/x/g, { b: /y/ }] }).map((re) => re.flags)).toEqual(["g", ""]);
    const stateful = Object.entries(INTL_MODULES).flatMap(([name, mod]) =>
      Object.entries(mod).flatMap(([key, value]) => regexesIn(value).filter((re) => re.global || re.sticky).map((re) => `${name}.${key} /${re.flags}`)),
    );
    expect(stateful).toEqual([]);
  });

  it(
    "no production file reaches lib/ai/testing/intlFixtures.ts or any other testing helper (review L6)",
    () => {
      const starts = productionFiles();
      expect(starts.length).toBeGreaterThan(100);
      expect(starts.map(rel)).toContain("lib/ai/validateIntl.ts");
      expect(bannedReach(starts, { modules: TESTING, texts: [] })).toEqual([]);
      // the walk does see the fixtures where they are imported: from the tests
      expect(bannedReach([join(WEB, "lib/ai/validateIntl.test.ts")], { modules: TESTING, texts: [] })).toEqual(["lib/ai/validateIntl.test.ts: lib/ai/testing/intlFixtures.ts"]);
    },
    120_000,
  );
});
