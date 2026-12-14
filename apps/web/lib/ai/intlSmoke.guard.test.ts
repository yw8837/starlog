import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { worstCase, type MessagesClient } from "./anthropic";
import { generationSetting } from "./config";
import { usdOf } from "./cost";
import { PREMIUM_PART_COUNTS_EN } from "./generatePremiumIntl";
import {
  INTL_PILOT_PRODUCTS, buildPilotItems, capsFromEnv, gateReason, pilotWorstUsd, projectionLines, rerunBlock, runItems, sendOnce, sentRuns, settingsDrift,
  summaryMarkdown, type EvalItem, type OneShot,
} from "./intlSmoke.eval";
import type { GenerationTask, Usage } from "./provider";
import { FollowUpAnswerIntlSchema } from "./schemasIntl";

/**
 * Plan 2026-12-07 task 6.10: the English evaluation's cost gate, with fakes only (no network). Every request is checked
 * before it starts against the dollar cap and the request count; each item is one request, never a retry.
 */

type Message = Anthropic.Beta.BetaMessage;

const task = (maxTokens = 1000): GenerationTask<unknown> => ({
  name: "followup", system: "system", user: "user", schema: FollowUpAnswerIntlSchema, model: "claude-opus-5-5", effort: "low", maxTokens,
  mock: () => ({}),
});

const item = (id: string): EvalItem => ({ product: "tarot", inputId: id, task: task(), validate: () => [] });

/** One call's usage: 1,000 in and 1,000 out on claude-opus-5-5 = $0.024. */
const USAGE: Usage = { model: "claude-opus-5-5", inputTokens: 1000, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 };

function fakeSend(result: Partial<OneShot> = {}) {
  const tasks: GenerationTask<unknown>[] = [];
  const send = async (t: GenerationTask<unknown>): Promise<OneShot> => {
    tasks.push(t);
    return { stopReason: "end_turn", truncated: false, usage: [USAGE], output: { kind: "answer" }, error: null, rawText: null, latencyMs: 5, ...result };
  };
  return { send, tasks };
}

function message(stop: Message["stop_reason"], text: string): Message {
  return {
    id: "msg", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason: stop, stop_sequence: null,
    content: [{ type: "text", text, citations: null }],
    usage: { input_tokens: 1000, output_tokens: 1000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, iterations: null },
  } as unknown as Message;
}

function fakeSdk(reply: Message | Error): MessagesClient & { bodies: Array<{ max_tokens: number } & Record<string, unknown>> } {
  const bodies: Array<{ max_tokens: number } & Record<string, unknown>> = [];
  return {
    bodies,
    beta: {
      messages: {
        stream(body) {
          bodies.push(body as typeof body & Record<string, unknown>);
          return {
            on: () => undefined,
            finalMessage: async () => {
              if (reply instanceof Error) throw reply;
              return reply;
            },
          };
        },
      },
    },
  };
}

describe("the cost gate", () => {
  it("lets a request start only while spend + its worst case stays within the cap and the count is under the limit", () => {
    const caps = { capUsd: 2.5, maxCalls: 5 };
    expect(gateReason(0, 0, 0.5, caps)).toBeNull();
    expect(gateReason(2, 4, 0.5, caps)).toBeNull();
    expect(gateReason(2.01, 0, 0.5, caps)).toMatch(/cap/);
    expect(gateReason(0, 5, 0.01, caps)).toMatch(/requests/);
  });

  it("reads INTL_CAP_USD and INTL_MAX_CALLS, defaulting to the owner's $2.50 and 5, and refuses a value that is not a positive number", () => {
    expect(capsFromEnv({})).toEqual({ capUsd: 2.5, maxCalls: 5 });
    expect(capsFromEnv({ INTL_CAP_USD: "1", INTL_MAX_CALLS: "2" })).toEqual({ capUsd: 1, maxCalls: 2 });
    expect(() => capsFromEnv({ INTL_CAP_USD: "0" })).toThrow(/INTL_CAP_USD/);
    expect(() => capsFromEnv({ INTL_MAX_CALLS: "two" })).toThrow(/INTL_MAX_CALLS/);
    expect(() => capsFromEnv({ INTL_MAX_CALLS: "2.5" })).toThrow(/INTL_MAX_CALLS/);
  });

  it("makes no request when the cap is below the first item's worst case, and records every item as skipped", async () => {
    const { send, tasks } = fakeSend();
    const records = await runItems([item("a"), item("b")], send, { capUsd: 0.01, maxCalls: 5 });
    expect(tasks).toHaveLength(0);
    expect(records.map((r) => r.status)).toEqual(["skipped: cap", "skipped: cap"]);
    expect(records[0]!.skipReason).toMatch(/cap/);
  });

  it("stops after INTL_MAX_CALLS requests: max 2 → exactly 2 requests, the rest skipped", async () => {
    const { send, tasks } = fakeSend();
    const records = await runItems([item("a"), item("b"), item("c"), item("d")], send, { capUsd: 2.5, maxCalls: 2 });
    expect(tasks).toHaveLength(2);
    expect(records.map((r) => r.status)).toEqual(["sent", "sent", "skipped: cap", "skipped: cap"]);
  });

  it("adds each request's real cost, and stops before a request whose worst case would pass the cap", async () => {
    const { send, tasks } = fakeSend();
    // worst case of task(): 1,000 output tokens ($0.02) + (10 prompt chars + 3,000) cache-write tokens ($0.01505) = $0.03505;
    // the second request would reach $0.024 + $0.03505 > $0.05
    const records = await runItems([item("a"), item("b"), item("c")], send, { capUsd: 0.05, maxCalls: 5 });
    expect(tasks).toHaveLength(1);
    expect(records[0]!.usd).toBeCloseTo(0.024, 6);
    expect(records.slice(1).every((r) => r.status === "skipped: cap")).toBe(true);
  });

  it("counts a failed request at its worst case (its bill is unknown), and goes on", async () => {
    const { send, tasks } = fakeSend({ usage: [], output: null, error: "APIConnectionError" });
    const records = await runItems([item("a"), item("b")], send, { capUsd: 2.5, maxCalls: 5 });
    expect(tasks).toHaveLength(2);
    expect(records[0]!.usd).toBeCloseTo(records[0]!.worstUsd, 9);
    expect(records[0]!.validator).toBeNull();
  });

  it("records a truncated reply as truncated, with no validator result and no second request", async () => {
    const { send, tasks } = fakeSend({ stopReason: "max_tokens", truncated: true, output: null });
    const records = await runItems([item("a")], send, { capUsd: 2.5, maxCalls: 5 });
    expect(tasks).toHaveLength(1);
    expect(records[0]).toMatchObject({ status: "sent", truncated: true, stopReason: "max_tokens", validator: null });
  });

  it("splits the validator's findings into hard, soft and no-prediction (NP-xx) hits", async () => {
    const { send } = fakeSend();
    const validate = () => ["[NP-01] Do not say what will happen.", "[style] [KV-54] tells", "[EN-01] other"];
    const [record] = await runItems([{ ...item("a"), validate }], send, { capUsd: 2.5, maxCalls: 5 });
    expect(record!.validator).toMatchObject({ pass: false, hard: ["[NP-01] Do not say what will happen.", "[EN-01] other"], soft: ["[style] [KV-54] tells"] });
    expect(record!.validator!.noPrediction).toEqual(["[NP-01] Do not say what will happen."]);
  });
});

describe("records as they come", () => {
  it("hands each record to onRecord as soon as it exists, skipped ones too, with the records so far", async () => {
    const { send } = fakeSend();
    const seen: Array<[string, string, number]> = [];
    await runItems([item("a"), item("b"), item("c")], send, { capUsd: 2.5, maxCalls: 2 }, (record, records) => seen.push([record.inputId, record.status, records.length]));
    expect(seen).toEqual([["a", "sent", 1], ["b", "sent", 2], ["c", "skipped: cap", 3]]);
  });

  it("a validator that throws is recorded with the output kept, and the run goes on", async () => {
    const { send, tasks } = fakeSend();
    const validate = () => {
      throw new TypeError("cannot read body");
    };
    const records = await runItems([{ ...item("a"), validate }, item("b")], send, { capUsd: 2.5, maxCalls: 5 });
    expect(tasks).toHaveLength(2);
    expect(records[0]).toMatchObject({ status: "sent", validator: null, validatorError: "TypeError: cannot read body", output: { kind: "answer" } });
    expect(records[1]!.validator).not.toBeNull();
    expect(summaryMarkdown(records, { capUsd: 2.5, maxCalls: 5 }, "t")).toContain("the validator threw (TypeError: cannot read body)");
  });

  it("every record and the summary say server-side fallback was off", async () => {
    const { send } = fakeSend();
    const records = await runItems([item("a")], send, { capUsd: 2.5, maxCalls: 5 });
    expect(records[0]!.serverFallback).toBe("off");
    const summary = summaryMarkdown(records, { capUsd: 2.5, maxCalls: 5 }, "t");
    expect(summary).toMatch(/fallback was \*\*off\*\*/);
    expect(summary).toMatch(/premium part is taken to cost what its measured part 1 cost/);
  });
});

describe("one run only (INTL_ALLOW_RERUN)", () => {
  let runs: string;
  beforeEach(() => {
    runs = mkdtempSync(join(tmpdir(), "intl-runs-"));
  });
  afterEach(() => rmSync(runs, { recursive: true, force: true }));
  const record = (folder: string, file: string, text: string) => {
    mkdirSync(join(runs, folder), { recursive: true });
    writeFileSync(join(runs, folder, file), text);
  };

  it("lets the first run send: no folder, or only skipped items and summaries", () => {
    expect(rerunBlock(join(runs, "missing"), {})).toBeNull();
    record("2026-12-14-120000", "1-tarot.json", JSON.stringify({ status: "skipped: cap" }));
    record("2026-12-14-120000", "summary.md", "status sent");
    expect(sentRuns(runs)).toEqual([]);
    expect(rerunBlock(runs, {})).toBeNull();
  });

  it("refuses once a run recorded a sent request (or a JSON that does not parse), unless INTL_ALLOW_RERUN=1", () => {
    record("2026-12-14-120000", "1-tarot.json", JSON.stringify({ status: "sent" }));
    record("2026-12-14-130000", "2-saju.json", "{ cut off");
    expect(sentRuns(runs)).toEqual(["2026-12-14-120000", "2026-12-14-130000"]);
    expect(rerunBlock(runs, {})).toMatch(/INTL_ALLOW_RERUN=1/);
    expect(rerunBlock(runs, { INTL_ALLOW_RERUN: "1" })).toBeNull();
    expect(rerunBlock(runs, { INTL_ALLOW_RERUN: "yes" })).not.toBeNull();
  });
});

describe("one request per item", () => {
  it("sends no server-side fallback, and the worst case is computed on the body that is sent", async () => {
    const sdk = fakeSdk(message("end_turn", JSON.stringify({ kind: "clarify", answer: "Hello there." })));
    const t = task(16000);
    await sendOnce(sdk, t);
    const sent = sdk.bodies[0]!;
    expect(Object.keys(sent)).not.toContain("fallbacks");
    expect(pilotWorstUsd(t)).toBe(usdOf([worstCase(sent as never)]));
  });

  it("sends one stream at the task's own max_tokens and parses the reply", async () => {
    const sdk = fakeSdk(message("end_turn", JSON.stringify({ kind: "clarify", answer: "Hello there." })));
    const shot = await sendOnce(sdk, task(16000));
    expect(sdk.bodies.map((b) => b.max_tokens)).toEqual([16000]);
    expect(shot).toMatchObject({ stopReason: "end_turn", truncated: false, error: null, output: { kind: "clarify", answer: "Hello there." } });
    expect(shot.usage).toEqual([USAGE]);
  });

  it("a reply cut at max_tokens is recorded as truncated: no raised cap, no second request", async () => {
    const sdk = fakeSdk(message("max_tokens", '{"kind":"clarify","ans'));
    const shot = await sendOnce(sdk, task(16000));
    expect(sdk.bodies).toHaveLength(1);
    expect(shot).toMatchObject({ stopReason: "max_tokens", truncated: true, output: null, rawText: '{"kind":"clarify","ans' });
    expect(shot.usage).toEqual([USAGE]);
  });

  it("an upstream error is recorded by its class name, once", async () => {
    class APIConnectionError extends Error {}
    const sdk = fakeSdk(new APIConnectionError("secret request text"));
    const shot = await sendOnce(sdk, task());
    expect(sdk.bodies).toHaveLength(1);
    expect(shot).toMatchObject({ error: "APIConnectionError", usage: [], output: null });
  });

  it("output that does not fit the schema is kept as text with the parse finding", async () => {
    const sdk = fakeSdk(message("end_turn", '{"nope":1}'));
    const shot = await sendOnce(sdk, task());
    expect(shot.output).toBeNull();
    expect(shot.error).toMatch(/QUALITY/);
    expect(shot.rawText).toBe('{"nope":1}');
  });
});

describe("the five pilot items", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("one per product, from the first suitable golden input (saju-based ones born abroad), at the app's own settings", async () => {
    const items = await buildPilotItems();
    expect(items.map((i) => i.product)).toEqual([...INTL_PILOT_PRODUCTS]);
    expect(items.map((i) => i.inputId)).toEqual(["work-overload", "singapore-morning", "career-new-path", "lovers-weekends", "singapore-student"]);
    expect(items.map((i) => i.task.name)).toEqual(["tarot-reading", "saju-reading", "deep-tarot-part", "match-part", "newyear-part"]);
    for (const i of items) {
      const { model, effort, maxTokens } = generationSetting(i.task.name);
      expect({ model: i.task.model, effort: i.task.effort, maxTokens: i.task.maxTokens }, i.product).toEqual({ model, effort, maxTokens });
      expect(i.task.user.length, i.product).toBeGreaterThan(0);
    }
    // the abroad births reach the prompt as their places
    expect(items[1]!.task.user).toContain("Singapore");
  });

  it("compares each item's settings with the app's defaults: the same with no variables, a difference when .env-style variables change one", async () => {
    expect(settingsDrift(await buildPilotItems()).every((c) => c.same)).toBe(true);
    vi.stubEnv("STARLOG_EFFORT_TAROT_FULL", "high");
    const drift = settingsDrift(await buildPilotItems()).filter((c) => !c.same);
    expect(drift.map((c) => c.product)).toEqual(["tarot"]);
    expect(drift[0]).toMatchObject({ app: { effort: "medium", maxTokens: 16000 }, captured: { effort: "high", maxTokens: 32000 } });
  });

  it("refuses to build without NEXT_PUBLIC_SAJU_ABROAD=1 (an abroad birth would be computed as Korean)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
    await expect(buildPilotItems()).rejects.toThrow(/NEXT_PUBLIC_SAJU_ABROAD/);
  });

  it("the projection multiplies each product's measured call by its calls in the §6.5 sample (premium parts included)", async () => {
    const { send } = fakeSend();
    const records = await runItems((await buildPilotItems()).map((i) => ({ ...i, validate: () => [] })), send, { capUsd: 100, maxCalls: 5 });
    const lines = projectionLines(records, 10).join("\n");
    expect(lines).toContain(`| tarot | 10 × 1 = 10 |`);
    expect(lines).toContain(`| newyear-2027 | 10 × ${PREMIUM_PART_COUNTS_EN["newyear-2027"]} = 30 |`);
    // 10 + 10 + 20 + 20 + 30 calls at $0.024 each
    expect(lines).toContain("$2.16");
    expect(lines).toMatch(/follow-up.*not measured/i);
  });
});
