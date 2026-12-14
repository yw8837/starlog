// English evaluation pilot (plan 2026-12-07 task 6.10, design §6.5). Real API calls, costs money; never in `pnpm test`.
// One request for each of five English products (tarot reading, saju reading, the first part of the deep tarot, the compatibility
// and the 2027 readings), each gated first: spend so far + the request's worst case ≤ INTL_CAP_USD (default 2.5) and requests so
// far < INTL_MAX_CALLS (default 5), else it and every later item are skipped. No validation retry, no raised max_tokens, no SDK
// retry, server-side fallback off. Writes each item's JSON (and refreshes summary.md) as soon as its request ends, to
// content/eval/intl/runs/<YYYY-MM-DD-HHmmss>/. Never prints the key.
// Refuses to send when an earlier run already sent a request (unless INTL_ALLOW_RERUN=1, with the owner's OK) or when an item's
// model / effort / max_tokens differ from the app's defaults (STARLOG_MODEL* / STARLOG_EFFORT* in the shell or apps/web/.env.local).
// STARLOG_AI=mock: a dry run that builds the items and prints the checks and each worst case; nothing is sent or written.
// usage: INTL_CAP_USD=2.5 INTL_MAX_CALLS=5 pnpm ai:eval:intl
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "vitest";
import {
  buildPilotItems, capsFromEnv, evalClient, pilotWorstUsd, rerunBlock, runItems, sendOnce, settingsDrift, summaryMarkdown,
} from "@/lib/ai/intlSmoke.eval";

const pad = (n: number) => String(n).padStart(2, "0");
const RUNS_DIR = fileURLToPath(new URL("../content/eval/intl/runs/", import.meta.url));

test("intl eval pilot", async () => {
  // the English saju form's births abroad (the golden saju-based inputs are born in Singapore and Malaysia)
  process.env.NEXT_PUBLIC_SAJU_ABROAD = "1";
  const caps = capsFromEnv(process.env);
  const items = await buildPilotItems();
  const checks = settingsDrift(items);
  const rerun = rerunBlock(RUNS_DIR, process.env);
  const setting = (s: { model: string; effort: string; maxTokens: number }) => `${s.model} / ${s.effort} / ${s.maxTokens}`;
  console.log([
    `ai:eval:intl · cap $${caps.capUsd} · at most ${caps.maxCalls} requests · server-side fallback off`,
    ...items.map((item, i) => {
      const c = checks[i]!;
      return `- ${item.product} (${item.inputId}): ${item.task.name} · captured ${setting(c.captured)} · app default ${setting(c.app)} · ${c.same ? "same" : "DIFFERS"} · worst case $${pilotWorstUsd(item.task).toFixed(4)}`;
    }),
    `earlier runs: ${rerun ?? "none sent a request"}`,
  ].join("\n"));

  if (process.env.STARLOG_AI === "mock") {
    console.log("ai:eval:intl: STARLOG_AI=mock, dry run: nothing was sent and nothing was written.");
    return;
  }
  const drift = checks.filter((c) => !c.same);
  if (drift.length) throw new Error(`ai:eval:intl: settings differ from the app's defaults (${drift.map((c) => c.product).join(", ")}); unset STARLOG_MODEL* / STARLOG_EFFORT*. Nothing was sent.`);
  if (rerun) throw new Error(`ai:eval:intl: ${rerun}. Nothing was sent.`);
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new Error("ai:eval:intl: ANTHROPIC_API_KEY is not set (shell or apps/web/.env.local); nothing was sent.");

  const now = new Date();
  const folder = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const dir = new URL(`../content/eval/intl/runs/${folder}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });

  const client = evalClient(key);
  const records = await runItems(items, (task) => sendOnce(client, task), caps, (record, sofar) => {
    const i = sofar.length - 1;
    const { task } = items[i]!;
    writeFileSync(
      new URL(`${i + 1}-${record.product}.json`, dir),
      JSON.stringify({ ...record, promptChars: { system: task.system.length, shared: task.shared?.length ?? 0, user: task.user.length } }, null, 2),
    );
    writeFileSync(new URL("summary.md", dir), summaryMarkdown(sofar, caps, folder));
    console.log(`${record.product}: ${record.status}${record.skipReason ? ` (${record.skipReason})` : ""} · $${record.usd.toFixed(4)} · ${record.truncated ? "truncated · " : ""}${record.validator ? (record.validator.pass ? "validator pass" : "validator fail") : record.validatorError ? "validator threw" : record.error ?? "no output"}`);
  });
  console.log(`\n${summaryMarkdown(records, caps, folder)}\nOutput: content/eval/intl/runs/${folder}/`);
});
