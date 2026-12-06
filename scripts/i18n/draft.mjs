// The Stage T draft job (plan 2026-12-02 T2), its pure part: `pnpm i18n:draft` (draft.test.ts) reads and writes the files
// and holds the one transport that reaches the API. Here: the system block (the T2 rules, the glossary, the style guide),
// the calls (units batched per kind), the T1 token estimate of each, the run under the I18N_MAX_CALLS and I18N_MAX_TOKENS
// caps through an injected transport, the checks a draft must pass against its Korean, where a kept draft goes in its
// kind's English file, the ledger entries, and the pilot report. Tests: apps/web/lib/i18n/draft.test.ts.
import { recordDrafts } from "./ledger.mjs";

/** The Korean characters one call carries at most (a longer unit goes alone), as count.test.ts estimates them (T1). */
export const BATCH_CHARS = 2_000;
/** English tokens per Korean source token: T1's estimate, which the pilot measures. */
export const OUT_PER_IN = 1.3;
/** The plan's allowance for redrafts (× 1.2) and the proposed cap's margin over the projection (× 1.5). */
export const REDRAFT = 1.2;
export const CAP_MARGIN = 1.5;
/** One call's output room, thinking included; lowered to what I18N_MAX_TOKENS has left. */
export const MAX_OUTPUT = 32_000;
/** The kinds a full run drafts (plan Stage T), in count.test.ts's order. The pilot adds one chunk of UI messages. */
export const FULL_KINDS = ["decision", "birthCard", "nowTypes", "grade", "legal"];

/**
 * Where a kept draft is written, per kind. decision and birthCard: the files scripts/i18n/units reads their English from.
 * nowTypes, grade and legal have no English file yet (their tasks, 3.3, 5.4 and 5.5, and 1.7, set the shape), so their
 * drafts wait in one file per kind, keyed by unit id. Messages (UI strings) are never written here: their English is
 * written with each extraction task (plan Stage T), and the pilot's UI chunk is measured only.
 */
export const DRAFT_FILES = {
  decision: "content/kb/decision.en.json",
  birthCard: "content/i18n/en/birthCards.json",
  nowTypes: "content/i18n/en/drafts/nowTypes.json",
  grade: "content/i18n/en/drafts/grade.json",
  legal: "content/i18n/en/drafts/legal.json",
};

const CJK = /[ᄀ-ᇿ㄰-㆏가-힣㐀-䶿一-鿿]/;
const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

/** T1's estimate (count.test.ts): 1 token per Hangul or hanja character, 1 per 4 other characters. */
export function tokens(text) {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    if (CJK.test(ch)) cjk++;
    else other++;
  }
  return cjk + Math.ceil(other / 4);
}

const chars = (text) => [...text].length;

/** count.test.ts's batches: up to BATCH_CHARS Korean characters a call, a longer unit alone. */
export function batches(units) {
  const out = [];
  let size = Infinity;
  for (const unit of units) {
    const n = chars(unit.ko);
    if (size + n > BATCH_CHARS) {
      out.push([]);
      size = 0;
    }
    out.at(-1).push(unit);
    size += n;
  }
  return out;
}

/** The calls of a run: each kind's units in batches, kinds in the order they first appear (a call never mixes kinds). */
export function planCalls(units) {
  const kinds = [...new Set(units.map((unit) => unit.kind))];
  return kinds.flatMap((kind) => batches(units.filter((unit) => unit.kind === kind)).map((batch) => ({ kind, units: batch })));
}

/** The T2 rules, ahead of the glossary and the style guide in every call's system block. */
export const RULES = `You draft English copy for Starlog, a tarot and Four Pillars (Saju) web app, from its Korean originals. A reviewer reads every draft before it ships.

Each request gives a <kind>, a <korean> JSON object of ids and Korean values, and for the card DB a <leans> object.
Reply with one JSON object and nothing else: the same ids, each value the English draft of that id's Korean.

Rules:
- Values only: never change, add, drop or rename an id.
- Keep every placeholder exactly as written, braces included: {name}, {count}, {grade.nick}, {…}. In a plural such as {count, plural, other {# cards}}, translate only the words inside the branches.
- Keep the lines: a Korean value of N lines is an English value of N lines, in the same order.
- No Hangul in the English.
- Never name a vendor, a model or the technology behind the app, and never call anything a beta.
- No promises of outcomes: never guaranteed, will definitely, 100%, destiny or fate (the card name Wheel of Fortune is fine).
- No scores, points or ratings the Korean does not have.
- Use the glossary's English for its terms and follow the style guide below.

The card DB (kind decision): each value is one card side, three short answers, the line that says why from the 1909 deck's picture, and then the same why from the Starlog deck's picture, whose figures are animals (usually a cat or a rabbit; some cards show other animals or none), never people. Keep each picture of the card and the same lean (go, wait or rethink, given in <leans>). Write a short English oracle line, not a word-for-word translation.`;

/** The system block every call sends, the same bytes each time (cached): the rules, the glossary, the style guide. */
export const systemBlock = (glossary, style) => `${RULES}\n\n<glossary>\n${glossary.trim()}\n</glossary>\n\n<style>\n${style.trim()}\n</style>\n`;

/** One call's user turn: the kind, the leans of a card side, and the Korean values by id. */
export function userMessage(call) {
  const leans = call.units.filter((unit) => unit.lean !== undefined);
  return [
    `<kind>${call.kind}</kind>`,
    ...(leans.length ? [`<leans>\n${JSON.stringify(Object.fromEntries(leans.map((unit) => [unit.id, unit.lean])), null, 1)}\n</leans>`] : []),
    `<korean>\n${JSON.stringify(Object.fromEntries(call.units.map((unit) => [unit.id, unit.ko])), null, 1)}\n</korean>`,
  ].join("\n");
}

/** T1's estimate of one call: in, the system block and the user turn; out, 1.3 × the Korean's tokens. */
export function estimateCall(system, call) {
  return {
    in: tokens(system) + tokens(userMessage(call)),
    out: Math.ceil(OUT_PER_IN * call.units.reduce((n, unit) => n + tokens(unit.ko), 0)),
  };
}

/** The plan of calls per kind: units, calls and T1's estimate of their tokens. */
export function planSummary(calls, system) {
  const rows = [];
  for (const call of calls) {
    const est = estimateCall(system, call);
    let row = rows.find((r) => r.kind === call.kind);
    if (!row) rows.push((row = { kind: call.kind, units: 0, calls: 0, in: 0, out: 0 }));
    row.units += call.units.length;
    row.calls += 1;
    row.in += est.in;
    row.out += est.out;
  }
  const total = rows.reduce((t, r) => ({ units: t.units + r.units, calls: t.calls + r.calls, in: t.in + r.in, out: t.out + r.out }), { units: 0, calls: 0, in: 0, out: 0 });
  return { rows, total, systemTokens: tokens(system) };
}

/**
 * The pilot's units (I18N_PILOT=5): the first decision side (three answers and why), the first birth card, the first three
 * NOW_TYPES nicknames (not the pair lines), the first grade template set (a sajuGrade.ts declaration, not the how page) and
 * one UI chunk, the first batch of messages. Taken whether or not their English exists: the pilot measures; the job never
 * writes over English that exists.
 */
export function pilotUnits(units) {
  const first = (keep, n = 1) => units.filter(keep).slice(0, n);
  return [
    ...first((unit) => unit.kind === "decision"),
    ...first((unit) => unit.kind === "birthCard"),
    ...first((unit) => unit.kind === "nowTypes" && !unit.id.startsWith("nowTypes:pair."), 3),
    ...first((unit) => unit.kind === "grade" && !unit.id.startsWith("grade:how.")),
    ...(batches(units.filter((unit) => unit.kind === "messages"))[0] ?? []),
  ];
}

/** A full run's units: those of the Stage T kinds with no English yet. */
export const fullUnits = (units, hasEnglish) => FULL_KINDS.flatMap((kind) => units.filter((unit) => unit.kind === kind && !hasEnglish(unit)));

const positiveInt = (value) => (/^\d+$/.test(value?.trim() ?? "") && Number(value) > 0 ? Number(value) : null);

/**
 * What the environment allows: a real run only with I18N_DRAFT_RUN=1 and the API key set (else a dry run, the plan
 * only), and then only with both caps, I18N_MAX_CALLS and I18N_MAX_TOKENS (else it refuses to start). Never echoes a value.
 */
export function runMode(env) {
  const pilot = env.I18N_PILOT?.trim();
  if (pilot && pilot !== "5") throw new Error(`I18N_PILOT="${pilot}": only 5 is defined (plan T2), or leave it unset for the full run`);
  const mode = { pilot: pilot === "5" };
  if (env.I18N_DRAFT_RUN?.trim() !== "1") return { ...mode, run: false, why: "I18N_DRAFT_RUN is not 1" };
  if (!env.ANTHROPIC_API_KEY?.trim()) return { ...mode, run: false, why: "ANTHROPIC_API_KEY is not set" };
  const maxCalls = positiveInt(env.I18N_MAX_CALLS);
  const maxTokens = positiveInt(env.I18N_MAX_TOKENS);
  if (!maxCalls || !maxTokens) throw new Error("a real run needs I18N_MAX_CALLS and I18N_MAX_TOKENS, both whole numbers above 0: refusing to start");
  return { ...mode, run: true, maxCalls, maxTokens };
}

/**
 * Every top-level {…} placeholder, sorted: an ICU argument's name ({name}, the `count` of {count, plural, other {#장}},
 * whose branches are text), a grade template's {expression} or {…} (scripts/i18n/units/grade.ts) whole.
 */
function placeholders(text) {
  const names = [];
  let depth = 0;
  let name = null;
  for (const ch of text) {
    if (ch === "{") {
      if (depth === 0) name = "";
      depth++;
    } else if (ch === "}") {
      if (depth > 0) depth--;
      if (depth === 0 && name !== null) names.push(name.trim());
      if (depth === 0) name = null;
    } else if (depth === 1 && name !== null) {
      if (ch === ",") {
        names.push(name.trim());
        name = null;
      } else name += ch;
    }
  }
  return names.sort().join("\n");
}

/** Why a draft cannot be kept, or null when it can: it keeps its unit's placeholders and lines and has no Hangul. */
export function checkDraft(unit, draft) {
  if (typeof draft !== "string" || draft.trim() === "") return "missing";
  if (HANGUL.test(draft)) return "hangul";
  if (placeholders(draft) !== placeholders(unit.ko)) return "placeholders";
  if (draft.split("\n").length !== unit.ko.split("\n").length) return "lines";
  return null;
}

/** The reply's JSON object (a code fence or a word around it tolerated), or null. */
export function parseReply(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1));
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const billed = (usage) => usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
const num = (n) => Math.round(n).toLocaleString("en-US");

/**
 * Runs the calls in order through `transport({ system, user, maxTokens })`, which resolves to `{ text, stopReason, usage:
 * { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens } }`. Hard stops, checked before each call: no call past
 * `maxCalls`; no call whose estimate (T1) does not fit what `maxTokens` has left after the tokens billed so far, and each
 * call's max_tokens lowered to that room, so its output cannot run past the cap. A failed call stops the run; the drafts
 * already returned are kept. Returns the kept drafts by id, the dropped units with their reason, each call's usage, the
 * tokens billed, and where and why the run stopped early, if it did.
 */
export async function runDraft({ calls, system, transport, maxCalls, maxTokens, log = (_line) => {} }) {
  const kept = new Map();
  const dropped = [];
  const results = [];
  let spent = 0;
  let stopped = null;
  for (const [i, call] of calls.entries()) {
    const est = estimateCall(system, call);
    const room = maxTokens - spent - est.in;
    const where = `call ${i + 1} of ${calls.length} (${call.kind}, ${call.units.length} units)`;
    if (results.length >= maxCalls) stopped = { reason: "calls", at: i, detail: `stopped before ${where}: I18N_MAX_CALLS=${maxCalls} calls made` };
    else if (room < est.out) {
      stopped = { reason: "tokens", at: i, detail: `stopped before ${where}: its estimate (in ${num(est.in)}, out ${num(est.out)}) does not fit the ${num(maxTokens - spent)} tokens I18N_MAX_TOKENS has left` };
    }
    if (stopped) break;
    const request = { system, user: userMessage(call), maxTokens: Math.min(MAX_OUTPUT, room) };
    let reply;
    try {
      reply = await transport(request);
    } catch (error) {
      stopped = { reason: "error", at: i, detail: error instanceof Error ? error.message : "unknown error" };
      break;
    }
    spent += billed(reply.usage);
    results.push({ kind: call.kind, units: call.units.length, est, usage: reply.usage, stopReason: reply.stopReason, maxTokens: request.maxTokens });
    const json = reply.stopReason === "end_turn" ? parseReply(reply.text) : null;
    const batchReason = reply.stopReason === "refusal" ? "refused" : reply.stopReason === "max_tokens" ? "cut off" : json ? null : "unreadable reply";
    let keptHere = 0;
    for (const unit of call.units) {
      const draft = typeof json?.[unit.id] === "string" ? json[unit.id].replace(/\r\n/g, "\n").trim() : json?.[unit.id];
      const reason = batchReason ?? checkDraft(unit, draft);
      if (reason) dropped.push({ id: unit.id, kind: unit.kind, reason });
      else {
        kept.set(unit.id, draft);
        keptHere++;
      }
    }
    const u = reply.usage;
    log(
      `${where}: max_tokens ${num(request.maxTokens)} -> input ${num(u.inputTokens)} (cache read ${num(u.cacheReadTokens)}, cache write ${num(u.cacheWriteTokens)}), ` +
        `output ${num(u.outputTokens)}, ${reply.stopReason}; kept ${keptHere}, dropped ${call.units.length - keptHere}; ` +
        `${num(spent)} of ${num(maxTokens)} tokens and ${results.length} of ${maxCalls} calls used`,
    );
  }
  const skipped = stopped ? calls.slice(stopped.at).flatMap((call) => call.units.map((unit) => unit.id)) : [];
  return { kept, dropped, results, spent, stopped, skipped };
}

/** Dry run or real run as the environment says; the transport is called only in a real run. */
export async function draftJob({ env, units, hasEnglish, system, transport, log = (_line) => {} }) {
  const mode = runMode(env);
  const calls = planCalls(mode.pilot ? pilotUnits(units) : fullUnits(units, hasEnglish));
  const plan = planSummary(calls, system);
  if (!mode.run) return { mode, calls, plan };
  return { mode, calls, plan, run: await runDraft({ calls, system, transport, maxCalls: mode.maxCalls, maxTokens: mode.maxTokens, log }) };
}

/** Billed tokens per kind over the calls made. */
export function usageByKind(results) {
  const out = {};
  for (const r of results) {
    const k = (out[r.kind] ??= { calls: 0, units: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });
    k.calls += 1;
    k.units += r.units;
    k.input += r.usage.inputTokens;
    k.output += r.usage.outputTokens;
    k.cacheRead += r.usage.cacheReadTokens;
    k.cacheWrite += r.usage.cacheWriteTokens;
    k.total += billed(r.usage);
  }
  return out;
}

/**
 * The pilot report from its calls' `results` and the full run's plan rows (planSummary): per kind measured, the tokens
 * per unit (billed in and out over the units sent; the system block counts once per call) and the measured / estimated
 * ratios of input and output; per full-run kind, the projection = (T1 estimate in × measured in ratio + T1 estimate out
 * × measured out ratio) × 1.2 for redrafts. A pilot call carries one to three units with the whole system block, so
 * "units × measured mean" would count the system block once per unit; scaling T1's per-call estimate counts it once per
 * call, as the full run sends it. A kind the pilot did not measure (legal) takes the ratios pooled over the measured
 * Stage T kinds (the UI chunk's are its own). Proposed caps: tokens = projection × 1.5, calls = calls × 1.2 × 1.5.
 */
export function pilotReport(results, full) {
  const sums = [];
  for (const r of results) {
    let m = sums.find((x) => x.kind === r.kind);
    if (!m) sums.push((m = { kind: r.kind, calls: 0, units: 0, in: 0, out: 0, estIn: 0, estOut: 0 }));
    m.calls += 1;
    m.units += r.units;
    m.in += r.usage.inputTokens + r.usage.cacheReadTokens + r.usage.cacheWriteTokens;
    m.out += r.usage.outputTokens;
    m.estIn += r.est.in;
    m.estOut += r.est.out;
  }
  const measured = sums.map((m) => ({ ...m, perUnit: (m.in + m.out) / m.units, ratioIn: m.in / m.estIn, ratioOut: m.out / m.estOut }));
  const stageT = measured.filter((m) => FULL_KINDS.includes(m.kind));
  const sum = (key) => stageT.reduce((n, m) => n + m[key], 0);
  const pooled = { ratioIn: sum("in") / sum("estIn"), ratioOut: sum("out") / sum("estOut") };
  const rows = full.map((row) => {
    const m = measured.find((x) => x.kind === row.kind);
    const ratio = m ?? pooled;
    return { ...row, ratioIn: ratio.ratioIn, ratioOut: ratio.ratioOut, pooled: !m, projection: (row.in * ratio.ratioIn + row.out * ratio.ratioOut) * REDRAFT };
  });
  const projection = Math.round(rows.reduce((n, row) => n + row.projection, 0));
  const calls = full.reduce((n, row) => n + row.calls, 0);
  return { measured, pooled, full: rows, projection, cap: Math.ceil(projection * CAP_MARGIN), calls, callsCap: Math.ceil(calls * REDRAFT * CAP_MARGIN) };
}

/** `file` (a kind's English JSON, undefined before the first draft) with `unit`'s kept draft in its kind's shape. */
export function placeDraft(file, unit, draft) {
  const lines = draft.split("\n");
  if (unit.kind === "decision") {
    // decision:<cardId>.<upright|reversed>, the Korean file's shape (scripts/i18n/units/decision.ts); lean from the Korean
    const [cardId, side] = unit.id.slice("decision:".length).split(".");
    const db = file ?? { schema: "starlog-decision/1", cards: {} };
    const sideEn = { lean: unit.lean, answers: lines.slice(0, 3), why: lines[3], ...(lines[4] === undefined ? {} : { whyStarlog: lines[4] }) };
    return { ...db, cards: { ...db.cards, [cardId]: { ...db.cards[cardId], [side]: sideEn } } };
  }
  if (unit.kind === "birthCard") {
    // birthCard:<slug>, the Lines shape without basis (scripts/i18n/units/birthCard.ts)
    return { ...file, [unit.id.slice("birthCard:".length)]: { traits: lines.slice(0, 3), asks: lines[3], nudge: lines[4] } };
  }
  if (unit.kind in DRAFT_FILES) return { ...file, [unit.id]: draft };
  throw new Error(`${unit.id}: the draft job writes no ${unit.kind} English`);
}

/**
 * The ledger with each written unit recorded as a draft of its current Korean (ledger.mjs recordDrafts). An earlier
 * entry of the unit goes first, so a new draft never inherits a reviewed status; entries sorted by id, as ledger-write does.
 */
export function ledgerWithDrafts(ledger, units) {
  const ids = new Set(units.map((unit) => unit.id));
  const entries = Object.fromEntries(Object.entries(ledger.entries).filter(([id]) => !ids.has(id)));
  const next = recordDrafts({ ...ledger, entries }, units);
  return { ...next, entries: Object.fromEntries(Object.entries(next.entries).sort(([a], [b]) => a.localeCompare(b))) };
}
