// `pnpm i18n:draft`: the Stage T English draft job (plan 2026-12-02 T2). Never part of `pnpm test`.
//
// Without I18N_DRAFT_RUN=1 and ANTHROPIC_API_KEY both set it makes no API call: it prints the plan of calls (kinds, units,
// calls, T1's token estimate) and passes. A real run also needs I18N_MAX_CALLS and I18N_MAX_TOKENS (it refuses to start
// without them), stops before any call either cap does not allow, logs each call's billed tokens, writes the kept drafts
// where each kind reads its English (draft.mjs DRAFT_FILES; never over English that exists) and records them as drafts in
// content/i18n/review/en.json. I18N_PILOT=5 runs the pilot's five groups (draft.mjs pilotUnits) and prints the pilot
// report. The logic is in draft.mjs (tests: apps/web/lib/i18n/draft.test.ts); this file reads and writes the files and
// holds the one transport that reaches the API.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { expect, test } from "vitest";
import { FALLBACK_BETA, MODEL } from "@/lib/ai/anthropic";
import { DRAFT_FILES, FULL_KINDS, MAX_OUTPUT, draftJob, fullUnits, ledgerWithDrafts, pilotReport, placeDraft, planCalls, planSummary, systemBlock, usageByKind } from "./draft.mjs";
import { emptyLedger } from "./ledger.mjs";
import { allUnits, presentIn, type Unit } from "./units";

const root = new URL("../../", import.meta.url);
const at = (path: string) => new URL(path, root);
const readJson = (path: string) => (existsSync(at(path)) ? JSON.parse(readFileSync(at(path), "utf8")) : undefined);
function writeJson(path: string, value: unknown) {
  mkdirSync(dirname(fileURLToPath(at(path))), { recursive: true });
  writeFileSync(at(path), `${JSON.stringify(value, null, 2)}\n`);
}

/** Opus 5.5's own default, set explicitly as lib/ai/anthropic.ts does for every call. */
const EFFORT = "medium";
/** A call that runs longer is cut: the run stops there, and the call's tokens stay within its max_tokens (draft.mjs runDraft). */
const TIMEOUT_MS = 600_000;
const LEDGER = "content/i18n/review/en.json";
const STAGED = ["nowTypes", "grade", "legal"] as const;

interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/**
 * The one way this job reaches the API: lib/ai/anthropic.ts's request shape (its model, the server-side refusal fallback,
 * adaptive thinking, an explicit effort, the system block cached) without the structured output, so a draft is checked
 * per unit, not refused per batch; streamed, as there. No retries: a retry would be a billed call I18N_MAX_CALLS does not
 * see. An error says its class and status only, never its message, which may echo the request.
 */
function anthropicTransport(apiKey: string) {
  let client: Anthropic | undefined;
  return async ({ system, user, maxTokens }: { system: string; user: string; maxTokens: number }) => {
    client ??= new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 0 });
    let message: Anthropic.Beta.BetaMessage;
    try {
      message = await client.beta.messages
        .stream({
          model: MODEL,
          max_tokens: maxTokens,
          betas: [FALLBACK_BETA],
          fallbacks: "default",
          thinking: { type: "adaptive", display: "summarized" },
          output_config: { effort: EFFORT },
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: [{ type: "text", text: user }] }],
        })
        .finalMessage();
    } catch (error) {
      const kind = error instanceof Error ? error.constructor.name : "unknown";
      throw new Error(`the API call failed: ${error instanceof Anthropic.APIError ? `${kind}:${error.status ?? "-"}` : kind}`);
    }
    // Per attempt when a fallback ran (lib/ai/anthropic.ts usageOf), else the message's own.
    const u = message.usage;
    const iterations = (u.iterations ?? []).filter((it) => it.type === "message" || it.type === "fallback_message");
    const each: Array<{ input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }> =
      iterations.length > 0 ? iterations : [u];
    const usage: Usage = {
      inputTokens: each.reduce((n, it) => n + it.input_tokens, 0),
      outputTokens: each.reduce((n, it) => n + it.output_tokens, 0),
      cacheReadTokens: each.reduce((n, it) => n + (it.cache_read_input_tokens ?? 0), 0),
      cacheWriteTokens: each.reduce((n, it) => n + (it.cache_creation_input_tokens ?? 0), 0),
    };
    const text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
    return { text, stopReason: message.stop_reason ?? "unknown", usage };
  };
}

const num = (n: number) => Math.round(n).toLocaleString("en-US");
const ratio = (n: number) => n.toFixed(2);

function table(head: string[], rows: string[][]): string[] {
  const widths = head.map((cell, i) => Math.max(cell.length, ...rows.map((row) => row[i]!.length)));
  const line = (cells: string[]) => cells.map((cell, i) => (i === 0 ? cell.padEnd(widths[i]!) : cell.padStart(widths[i]!))).join("  ");
  return [line(head), ...rows.map(line)];
}

type PlanRow = { kind: string; units: number; calls: number; in: number; out: number };
const planTable = (plan: { rows: PlanRow[]; total: Omit<PlanRow, "kind"> }) =>
  table(
    ["kind", "units", "calls", "input tokens (est.)", "output tokens (est.)", "total tokens (est.)"],
    [...plan.rows, { kind: "total", ...plan.total }].map((r) => [r.kind, num(r.units), num(r.calls), num(r.in), num(r.out), num(r.in + r.out)]),
  );

test("English drafts (plan 2026-12-02 T2): a dry run unless I18N_DRAFT_RUN=1", async () => {
  const env = process.env;
  const system = systemBlock(readFileSync(at("content/i18n/glossary.json"), "utf8"), readFileSync(at("content/i18n/style/en.md"), "utf8"));
  const units = allUnits("en");
  const staged: Record<string, Record<string, string>> = Object.fromEntries(STAGED.map((kind) => [kind, readJson(DRAFT_FILES[kind]) ?? {}]));
  // I18N_SKIP_KINDS=legal: kinds a full run leaves out (the owner's call, 2026-12-06: no legal drafts in the first run).
  const skipped = new Set((env.I18N_SKIP_KINDS ?? "").split(",").map((kind) => kind.trim()).filter(Boolean));
  const hasEnglish = (unit: Unit) => skipped.has(unit.kind) || presentIn("en", unit) || staged[unit.kind]?.[unit.id] !== undefined;
  const log = (line: string) => console.log(line);
  const apiKey = env.ANTHROPIC_API_KEY?.trim() ?? "";
  const job = await draftJob({ env, units, hasEnglish, system, transport: anthropicTransport(apiKey), log });
  const full = planSummary(planCalls(fullUnits(units, hasEnglish)), system);

  const mode = job.mode.pilot
    ? "pilot (I18N_PILOT=5): one decision side, one birth card, three NOW_TYPES, one grade template set, one UI chunk"
    : `full run: the units of ${FULL_KINDS.join(", ")} with no English yet`;
  const setOrNot = (name: string) => `${name} ${env[name]?.trim() ? "set" : "not set"}`;
  const head = [
    `Stage T English drafts, ${job.mode.run ? "REAL RUN: API calls" : `DRY RUN, no API call (${"why" in job.mode ? job.mode.why : ""})`}.`,
    `mode: ${mode}`,
    `model ${MODEL} (lib/ai/anthropic.ts MODEL = lib/ai/config.ts DEFAULT_MODEL), effort ${EFFORT}, adaptive thinking, the refusal fallback on; up to ${num(MAX_OUTPUT)} output tokens a call (thinking included), lowered to what I18N_MAX_TOKENS has left`,
    `a real run needs I18N_DRAFT_RUN=1, ANTHROPIC_API_KEY, I18N_MAX_CALLS and I18N_MAX_TOKENS; now: ${["I18N_DRAFT_RUN", "ANTHROPIC_API_KEY", "I18N_MAX_CALLS", "I18N_MAX_TOKENS", "I18N_PILOT"].map(setOrNot).join(", ")}`,
    ...planTable(job.plan),
    `system block per call: the T2 rules + content/i18n/glossary.json + content/i18n/style/en.md, ${num([...system].length)} chars, about ${num(job.plan.systemTokens)} tokens (est.)`,
    "estimate method (T1, count.test.ts): in = 1 token per Hangul or hanja character + 1 per 4 other characters of the system block and the user turn; out = 1.3 x the Korean's tokens; thinking is not in it until the pilot measures it",
  ];
  if (job.mode.pilot) {
    head.push(...job.calls.map((call: { kind: string; units: Unit[] }, i: number) => `call ${i + 1}: ${call.kind}, ${call.units.length} units: ${call.units.length > 3 ? `${call.units[0]!.id} … ${call.units.at(-1)!.id}` : call.units.map((u) => u.id).join(", ")}`));
  } else {
    const has = FULL_KINDS.map((kind) => `${kind} ${units.filter((u) => u.kind === kind && hasEnglish(u)).length}`);
    head.push(`units with English already or of a kind left out (I18N_SKIP_KINDS: ${[...skipped].join(", ") || "none"}), not sent: ${has.join(", ")}`);
  }
  console.log(head.join("\n"));
  if (!job.run) return;

  // Real run: write the kept drafts where their kind reads them, never over English that exists, then the ledger.
  const { run } = job;
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const kept = [...run.kept].map(([id, draft]) => [byId.get(id)!, draft] as const);
  const toWrite = kept.filter(([unit]) => unit.kind in DRAFT_FILES && !hasEnglish(unit));
  const files = new Map<string, unknown>();
  for (const [unit, draft] of toWrite) {
    const path = DRAFT_FILES[unit.kind as keyof typeof DRAFT_FILES];
    files.set(path, placeDraft(files.has(path) ? files.get(path) : readJson(path), unit, draft));
  }
  for (const [path, value] of files) writeJson(path, value);
  if (toWrite.length) writeJson(LEDGER, ledgerWithDrafts(readJson(LEDGER) ?? emptyLedger("en"), toWrite.map(([unit]) => unit)));

  const reasons = new Map<string, number>();
  for (const d of run.dropped as Array<{ reason: string }>) reasons.set(d.reason, (reasons.get(d.reason) ?? 0) + 1);
  const dropped = [...reasons].map(([reason, n]) => `${reason} ${n}`);
  const usage = Object.entries(usageByKind(run.results)).map(([kind, u]) => [kind, num(u.calls), num(u.units), num(u.input), num(u.cacheRead), num(u.cacheWrite), num(u.output), num(u.total)]);
  console.log(
    [
      ...(run.stopped ? [run.stopped.detail, `not sent: ${run.skipped.length} units`] : []),
      "billed tokens per kind:",
      ...table(["kind", "calls", "units", "input", "cache read", "cache write", "output", "total"], usage),
      `total billed: ${num(run.spent)} tokens in ${run.results.length} calls`,
      `kept ${kept.length} drafts, dropped ${run.dropped.length}${dropped.length ? ` (${dropped.join(", ")})` : ""}`,
      `written: ${toWrite.length} drafts to ${[...files.keys()].join(", ") || "no file"}; ${toWrite.length ? `${LEDGER}: ${toWrite.length} entries recorded as draft` : "ledger unchanged"}; not written (English exists, or UI messages): ${kept.length - toWrite.length}`,
    ].join("\n"),
  );

  if (job.mode.pilot) {
    const report = pilotReport(run.results, full.rows);
    console.log(
      [
        "Pilot report (measured: billed tokens of the pilot's calls):",
        ...table(
          ["kind", "calls", "units", "input", "output", "tokens per unit", "input / est.", "output / est."],
          report.measured.map((m: { kind: string; calls: number; units: number; in: number; out: number; perUnit: number; ratioIn: number; ratioOut: number }) => [m.kind, num(m.calls), num(m.units), num(m.in), num(m.out), num(m.perUnit), ratio(m.ratioIn), ratio(m.ratioOut)]),
        ),
        "tokens per unit = (input + output) / units sent; each pilot call carries the whole system block for one to three units, so the projection scales T1's per-call estimate instead of multiplying these:",
        ...table(
          ["kind", "units", "calls", "input (est.)", "output (est.)", "input x", "output x", "projection x 1.2"],
          report.full.map((r: PlanRow & { ratioIn: number; ratioOut: number; pooled: boolean; projection: number }) => [r.kind, num(r.units), num(r.calls), num(r.in), num(r.out), `${ratio(r.ratioIn)}${r.pooled ? " (pooled)" : ""}`, `${ratio(r.ratioOut)}${r.pooled ? " (pooled)" : ""}`, num(r.projection)]),
        ),
        `projection for the full run: ${num(report.projection)} tokens in ${num(report.calls)} calls (x 1.2 for redrafts)`,
        `proposed hard caps: I18N_MAX_TOKENS=${report.cap} (projection x 1.5), I18N_MAX_CALLS=${report.callsCap} (calls x 1.2 x 1.5)`,
      ].join("\n"),
    );
  }
  expect(run.stopped?.reason, run.stopped?.detail).not.toBe("error");
});
