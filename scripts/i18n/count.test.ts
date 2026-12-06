// `pnpm i18n:count`: the Stage T inventory (plan 2026-12-02 T1), with no API call. Per kind: units, lines, the Korean's
// characters and the estimated tokens of the English run; then one review sheet per kind,
// docs/i18n/review/en-<kind>-<date>.html (generated, not committed). Every token figure is an estimate until the T2
// pilot measures one: in, 1 token per Hangul or hanja character and 1 per 4 other characters; out, 1.3 × the source's
// tokens; each call sends the system block and one batch of units.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { glossaryPairs, writeSheet } from "./review-sheet.mjs";
import { allUnits, translationIn, type Unit, type UnitKind } from "./units";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

const KINDS: ReadonlyArray<readonly [UnitKind, string]> = [
  ["decision", "지금의 한 장 카드 DB"],
  ["birthCard", "나를 닮은 타로 카드"],
  ["nowTypes", "타로로 별명과 둘의 별명 한 줄"],
  ["grade", "사주 등급 문구와 계산 안내"],
  ["legal", "개인정보처리방침과 이용약관 (참고 번역 목록)"],
];

/** The Korean characters one call carries at most (a longer unit goes alone): an assumption until T2 sets its batches. */
const BATCH_CHARS = 2_000;
/** English tokens per Korean source token, until the pilot measures it. */
const OUT_PER_IN = 1.3;
const CJK = /[ᄀ-ᇿ㄰-㆏가-힣㐀-䶿一-鿿]/;

const chars = (text: string) => [...text].length;

function tokens(text: string): number {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    if (CJK.test(ch)) cjk++;
    else other++;
  }
  return cjk + Math.ceil(other / 4);
}

function batches(units: readonly Unit[]): Unit[][] {
  const out: Unit[][] = [];
  let size = Infinity;
  for (const unit of units) {
    const n = chars(unit.ko);
    if (size + n > BATCH_CHARS) {
      out.push([]);
      size = 0;
    }
    out.at(-1)!.push(unit);
    size += n;
  }
  return out;
}

const sum = (units: readonly Unit[], of: (unit: Unit) => number) => units.reduce((total, unit) => total + of(unit), 0);
const num = (n: number) => n.toLocaleString("en-US");

test("Stage T inventory and token estimate, English", () => {
  // the system block as it stands: the T2 rules are not written yet, so they are not in it
  const system = read("content/i18n/glossary.json") + read("content/i18n/style/en.md");
  const systemTokens = tokens(system);
  const units = allUnits("en");
  const rows = KINDS.map(([kind]) => {
    const own = units.filter((unit) => unit.kind === kind);
    const calls = batches(own).length;
    const source = sum(own, (unit) => tokens(unit.ko));
    const input = calls * systemTokens + source;
    const output = Math.ceil(source * OUT_PER_IN);
    return { kind, units: own.length, lines: sum(own, (unit) => unit.ko.split("\n").length), chars: sum(own, (unit) => chars(unit.ko)), calls, input, output };
  });
  const total = rows.reduce((t, r) => ({ ...t, units: t.units + r.units, lines: t.lines + r.lines, chars: t.chars + r.chars, calls: t.calls + r.calls, input: t.input + r.input, output: t.output + r.output }), {
    kind: "total" as UnitKind | "total",
    units: 0, lines: 0, chars: 0, calls: 0, input: 0, output: 0,
  });

  const head = ["kind", "units", "lines", "all chars of Korean source", "calls (est.)", "input tokens (est.)", "output tokens (est.)", "total tokens (est.)"];
  const line = (cells: string[]) => cells.map((cell, i) => (i === 0 ? cell.padEnd(10) : cell.padStart(head[i]!.length))).join("  ");
  console.log(
    [
      "Stage T inventory, English. No API call: units, lines and characters are counted; every token and call figure is an estimate.",
      line(head),
      ...[...rows, total].map((r) => line([r.kind, num(r.units), num(r.lines), num(r.chars), num(r.calls), num(r.input), num(r.output), num(r.input + r.output)])),
      `system block per call (est.): content/i18n/glossary.json + content/i18n/style/en.md, ${num(chars(system))} chars, about ${num(systemTokens)} tokens; the T2 rules are not written yet and not in it`,
      `estimate method: in = 1 token per Hangul or hanja character + 1 per 4 other characters; out = ${OUT_PER_IN} x the source's tokens; a call = the system block + up to ${num(BATCH_CHARS)} Korean characters of units; total = sum over calls of (system block + batch) + out`,
    ].join("\n"),
  );

  // the plan's counts (Stage T): 780 DB strings in 156 sides (624 + the 156 whyStarlog, R3 as revised 2026-12-07),
  // 22 x 5 birth-card lines, 12 nicknames x 2 + 4 pair lines
  const of = (kind: UnitKind) => rows.find((r) => r.kind === kind)!;
  expect([of("decision").units, of("decision").lines]).toEqual([156, 780]);
  expect([of("birthCard").units, of("birthCard").lines]).toEqual([22, 110]);
  expect([of("nowTypes").units, of("nowTypes").lines]).toEqual([16, 28]);
  expect(of("grade").units).toBeGreaterThan(0);
  expect(of("legal").units).toBeGreaterThan(0);
  expect(new Set(units.map((unit) => unit.id)).size).toBe(units.length);
});

test("review sheets, English (docs/i18n/review/en-<kind>-<date>.html)", () => {
  // the owner's date (Seoul), not UTC's: "en-CA" formats it YYYY-MM-DD
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const pairs = glossaryPairs(JSON.parse(read("content/i18n/glossary.json")));
  const units = allUnits("en");
  for (const [kind, title] of KINDS) {
    const rows = units
      .filter((unit) => unit.kind === kind)
      .map((unit) => {
        const english = translationIn("en", unit);
        return { id: unit.id, screen: unit.screen ?? kind, ko: unit.ko, en: english?.text, lean: unit.lean === undefined ? undefined : { ko: unit.lean, en: english?.lean } };
      });
    console.log(`${kind}: ${rows.length} rows, ${rows.filter((row) => row.en).length} with English -> ${writeSheet(fileURLToPath(root), { kind, title, date, rows, pairs })}`);
  }
});
