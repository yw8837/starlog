// English review sheets (plan 2026-12-02 T1): one self-contained HTML page per unit kind,
// docs/i18n/review/en-<kind>-<date>.html, Korean | English | flags | reviewer note, grouped by screen, for the owner to
// read in a browser. The flags are hints for a reader, not a gate. `pnpm i18n:count` (count.test.ts) writes the sheets;
// the functions here are pure but for writeSheet.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** English over this many times the Korean's characters gets a look (a hint until plan 3.4 sets English limits). */
export const OVER_LENGTH = 3;

/** The English copy bans of apps/web/lib/i18n/enCopy.test.ts (plan 2026-12-02, Global constraints), as written there. */
export const BANS = [
  ["Hangul", /[가-힣ᄀ-ᇿ㄰-㆏]/],
  ["josa", /\{\s*\w+\s*,\s*josa\s*,/],
  ["currency word", /stardust|moonlight|\bpoints\b|\bcredits\b|\bbalance\b/i],
  ["beta", /\bbeta\b/i],
  ["outcome promise", /\bguarantee[ds]?\b|\bwill definitely\b/i],
  ["vendor or model name", /\b(?:Claude|Anthropic|Opus|Sonnet|Haiku|GPT|ChatGPT|OpenAI|Gemini|LLM)\b|\blanguage model\b/i],
];
/** Destiny and fate only where the card Wheel of Fortune is named. */
const FATE = /\b(?:destiny|destined|fate|fated)\b/i;

/** Every Korean → English pair of content/i18n/glossary.json: `terms` and the plain-word groups, longest Korean first. */
export function glossaryPairs(glossary) {
  const pairs = [];
  for (const [group, entries] of Object.entries(glossary)) {
    if (group === "schema" || entries === null || typeof entries !== "object") continue;
    for (const entry of Object.values(entries)) {
      if (typeof entry?.ko === "string" && typeof entry?.en === "string") pairs.push({ ko: entry.ko, en: entry.en });
    }
  }
  return pairs.sort((a, b) => b.ko.length - a.ko.length);
}

const chars = (text) => [...text].length;
/** ICU-lite argument names: {name}, {count, plural, …}. */
const placeholders = (text) => [...text.matchAll(/\{\s*(\w+)\s*[,}]/g)].map((m) => m[1]).sort();

/**
 * The flags of one row `{ id, screen, ko, en?, lean? }` (`lean`: a 지금의 한 장 side's, `{ ko, en? }`). A row without English
 * has none: there is nothing to check yet.
 */
export function rowFlags(row, pairs) {
  const { ko, en, lean } = row;
  if (typeof en !== "string" || en.trim() === "") return [];
  const flags = [];
  if (chars(en) > OVER_LENGTH * chars(ko)) flags.push({ code: "length", detail: `${chars(en)} > ${OVER_LENGTH} × ${chars(ko)}` });
  for (const [name, ban] of BANS) if (ban.test(en)) flags.push({ code: "banned", detail: name });
  if (FATE.test(en) && !en.includes("Wheel of Fortune")) flags.push({ code: "banned", detail: "destiny or fate" });
  // longest Korean first, its matches blanked, so 사주주 (Sajuju) does not also ask for 사주 (Four Pillars)
  let rest = ko;
  const lower = en.toLowerCase();
  for (const pair of pairs) {
    if (!rest.includes(pair.ko)) continue;
    rest = rest.split(pair.ko).join("\u0000");
    if (!lower.includes(pair.en.toLowerCase())) flags.push({ code: "glossary", detail: `${pair.ko} → ${pair.en}` });
  }
  const want = placeholders(ko).join(", ");
  const got = placeholders(en).join(", ");
  if (want !== got) flags.push({ code: "placeholder", detail: `{${want}} / {${got}}` });
  if (lean && lean.en !== lean.ko) flags.push({ code: "lean", detail: `${lean.ko} / ${lean.en ?? "-"}` });
  return flags;
}

const FLAG_KO = { length: "길이 초과", banned: "금지어", glossary: "용어집", placeholder: "자리표시자 다름", lean: "판정 방향 다름" };

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const STYLE = `
:root { color-scheme: light dark; --ink: #1d1d1f; --soft: #6e6e73; --line: #d2d2d7; --bg: #fff; --flag: #b3261e; --head: #f5f5f7; }
@media (prefers-color-scheme: dark) { :root { --ink: #f5f5f7; --soft: #a1a1a6; --line: #3a3a3c; --bg: #1c1c1e; --flag: #ff8a80; --head: #2c2c2e; } }
body { margin: 0; padding: 24px 16px; background: var(--bg); color: var(--ink); font: 15px/1.6 system-ui, -apple-system, "Segoe UI", "Malgun Gothic", sans-serif; }
h1 { font-size: 20px; margin: 0 0 4px; }
h2 { font-size: 16px; margin: 28px 0 8px; }
p { margin: 0 0 6px; color: var(--soft); }
.wrap { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; min-width: 720px; table-layout: fixed; }
th, td { border: 1px solid var(--line); padding: 8px; vertical-align: top; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; }
th { background: var(--head); font-weight: 600; }
col.ko, col.en { width: 34%; } col.flags { width: 16%; } col.note { width: 16%; }
.id { display: block; font: 12px/1.4 ui-monospace, Consolas, monospace; color: var(--soft); margin-bottom: 4px; }
.empty { color: var(--soft); font-style: italic; }
.flag { display: block; color: var(--flag); }
`;

/** One kind's sheet: `{ kind, title, date, rows, pairs }`, rows grouped by `screen` in first-seen order. */
export function sheetHtml({ kind, title, date, rows, pairs }) {
  const screens = new Map();
  for (const row of rows) screens.set(row.screen, [...(screens.get(row.screen) ?? []), row]);
  const withEn = rows.filter((row) => typeof row.en === "string" && row.en.trim() !== "").length;
  const flagged = rows.filter((row) => rowFlags(row, pairs).length > 0).length;
  const body = [...screens].map(([screen, group]) => {
    const trs = group.map((row) => {
      const flags = rowFlags(row, pairs).map((f) => `<span class="flag">${escape(`${FLAG_KO[f.code]}: ${f.detail}`)}</span>`).join("");
      const en = typeof row.en === "string" && row.en.trim() !== "" ? escape(row.en) : '<span class="empty">초안 없음</span>';
      return `<tr id="${escape(row.id)}"><td lang="ko"><span class="id">${escape(row.id)}</span>${escape(row.ko)}</td><td lang="en">${en}</td><td>${flags}</td><td class="note" contenteditable="true"></td></tr>`;
    });
    return `<h2>${escape(screen)}</h2>
<div class="wrap"><table><colgroup><col class="ko"><col class="en"><col class="flags"><col class="note"></colgroup>
<thead><tr><th>한국어</th><th>영어</th><th>확인할 점</th><th>검토 메모</th></tr></thead>
<tbody>
${trs.join("\n")}
</tbody></table></div>`;
  });
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(`영어 검토표 · ${title}`)}</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${escape(`영어 검토표 · ${title}`)}</h1>
<p>${escape(`${kind} · ${date} · 단위 ${rows.length}개 · 영어 초안 ${withEn}개 · 확인할 점 있는 줄 ${flagged}개`)}</p>
<p>${escape(`확인할 점은 읽는 사람을 위한 표시예요: 길이 초과(영어가 한국어 글자 수의 ${OVER_LENGTH}배 넘음), 금지어, 용어집, 자리표시자 다름, 판정 방향 다름.`)}</p>
<p>검토 메모 칸에 적은 내용은 저장되지 않아요. 남길 메모는 따로 옮겨 적어 주세요.</p>
${body.join("\n")}
</body>
</html>
`;
}

export const sheetPath = (kind, date) => `docs/i18n/review/en-${kind}-${date}.html`;

/** Writes one kind's sheet under `root` (the repo) and returns its path. */
export function writeSheet(root, sheet) {
  const path = join(root, sheetPath(sheet.kind, sheet.date));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, sheetHtml(sheet));
  return path;
}
