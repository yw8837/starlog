import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { glossaryPairs, rowFlags, sheetHtml, sheetPath, writeSheet } from "../../../../scripts/i18n/review-sheet.mjs";

const glossary = {
  schema: "starlog-glossary/1",
  terms: {
    brand: { ko: "스타로그", en: "Starlog", ja: "Starlog", "zh-hant": "Starlog" },
    rabbitName: { ko: "사주주", en: "Sajuju" },
    saju: { ko: "사주", en: "Four Pillars (Saju)" },
  },
  elements: { 수: { ko: "물(수)", en: "Water (水)", status: "draft" } },
};
const pairs = glossaryPairs(glossary);

interface Row {
  id: string;
  screen: string;
  ko: string;
  en?: string;
  lean?: { ko: string; en?: string };
}
const row = (ko: string, en?: string, extra: Partial<Row> = {}): Row => ({ id: "fixture:1", screen: "/now", ko, en, ...extra });
const codes = (r: Row) => rowFlags(r, pairs).map((flag: { code: string }) => flag.code);

describe("review sheet flags (plan 2026-12-02 T1)", () => {
  it("raise nothing on a faithful draft, nor on an English cell that has no draft yet", () => {
    expect(codes(row("스타로그에서 한 장 뽑아요", "Draw one card at Starlog"))).toEqual([]);
    expect(codes(row("스타로그에서 한 장 뽑아요"))).toEqual([]);
    expect(codes(row("스타로그에서 한 장 뽑아요", ""))).toEqual([]);
  });

  it("flag English over three times the Korean's characters", () => {
    expect(codes(row("가 보기", "x".repeat(12)))).toEqual([]);
    expect(codes(row("가 보기", "x".repeat(13)))).toEqual(["length"]);
  });

  it("flag each banned word of the English copy rules, and let the Wheel of Fortune name fate", () => {
    for (const en of ["A beta feature", "Collect stardust", "Love is guaranteed", "You will definitely meet", "Written with Claude", "It is your destiny", "Your card is 별"]) {
      expect(codes(row("카드 한 장을 뽑아 보세요", en)), en).toEqual(["banned"]);
    }
    expect(rowFlags(row("카드 한 장을 뽑아 보세요", "A beta"), pairs)[0]?.detail).toBe("beta");
    expect(codes(row("운명의 수레바퀴", "Wheel of Fortune: fate"))).toEqual([]);
  });

  it("flag a glossary term the English misses, the longest Korean term first, ignoring case", () => {
    expect(codes(row("사주주가 오늘 당신의 사주를 차근차근 봐요", "Sajuju reads your Four Pillars (Saju)"))).toEqual([]);
    expect(codes(row("사주주가 봐요", "Sajuju reads it"))).toEqual([]);
    expect(codes(row("스타로그", "starlog"))).toEqual([]);
    const miss = rowFlags(row("사주를 봐요", "Reads your BaZi"), pairs);
    expect(miss.map((flag: { code: string }) => flag.code)).toEqual(["glossary"]);
    expect(miss[0]?.detail).toContain("Four Pillars (Saju)");
    expect(codes(row("물(수)이 비어 있어요", "Water is missing"))).toEqual(["glossary"]);
    expect(codes(row("물(수)이 비어 있어요", "Water (水) is missing"))).toEqual([]);
  });

  it("flag placeholders that differ", () => {
    expect(codes(row("{name}님의 카드", "{name}'s card"))).toEqual([]);
    expect(codes(row("{name}님의 카드", "Your card"))).toEqual(["placeholder"]);
    expect(codes(row("{count}장", "{n} cards"))).toEqual(["placeholder"]);
  });

  it("flag a 지금의 한 장 side whose English lean is not the Korean one", () => {
    const ko = "가 보는 쪽으로 기울어요";
    expect(codes(row(ko, "Go for it", { lean: { ko: "go", en: "go" } }))).toEqual([]);
    expect(codes(row(ko, "Wait a little", { lean: { ko: "go", en: "wait" } }))).toEqual(["lean"]);
    expect(codes(row(ko, "Go for it", { lean: { ko: "go" } }))).toEqual(["lean"]);
    expect(codes(row(ko, undefined, { lean: { ko: "go" } }))).toEqual([]);
  });
});

describe("review sheet page", () => {
  const rows: Row[] = [
    { id: "decision:a.upright", screen: "/now", ko: "가 봐요\n<b>굵게</b>" },
    { id: "decision:a.reversed", screen: "/now", ko: "기다려요", en: "Go <i>now</i>", lean: { ko: "wait", en: "go" } },
    { id: "birthCard:fool", screen: "/birth-card/fool", ko: "첫걸음", en: "First step" },
  ];
  const html = sheetHtml({ kind: "decision", title: "지금의 한 장 카드 DB", date: "2026-12-05", rows, pairs });

  it("is one self-contained page: no script, stylesheet link or address to fetch, and the text escaped", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).not.toMatch(/<script\b|<link\b|https?:\/\//i);
    expect(html).toContain("&lt;b&gt;굵게&lt;/b&gt;");
    expect(html).toContain("Go &lt;i&gt;now&lt;/i&gt;");
  });

  it("groups the rows by screen under Korean | English | flags | reviewer note, with empty English cells marked", () => {
    expect([...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1])).toEqual(["/now", "/birth-card/fool"]);
    expect([...html.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]).slice(0, 4)).toEqual(["한국어", "영어", "확인할 점", "검토 메모"]);
    expect(html.match(/<tr id="/g)).toHaveLength(3);
    expect(html).toContain("초안 없음");
    expect(html).toContain('id="decision:a.reversed"');
    expect(html).toMatch(/판정 방향 다름/);
  });

  it("says that what is typed in the reviewer note cells is not saved", () => {
    expect(html).toContain("<p>검토 메모 칸에 적은 내용은 저장되지 않아요. 남길 메모는 따로 옮겨 적어 주세요.</p>");
  });

  it("is written to docs/i18n/review/en-<kind>-<date>.html", () => {
    expect(sheetPath("decision", "2026-12-05")).toBe("docs/i18n/review/en-decision-2026-12-05.html");
    const root = mkdtempSync(join(tmpdir(), "review-sheet-"));
    try {
      const path = writeSheet(root, { kind: "decision", title: "지금의 한 장 카드 DB", date: "2026-12-05", rows, pairs });
      expect(path).toBe(join(root, "docs/i18n/review/en-decision-2026-12-05.html"));
      expect(readFileSync(path, "utf8")).toBe(html);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
