import { describe, expect, it, vi } from "vitest";
import {
  MAX_OUTPUT, draftJob, estimateCall, ledgerWithDrafts, pilotReport, pilotUnits, placeDraft, planCalls, runDraft, runMode, systemBlock, usageByKind,
} from "../../../../scripts/i18n/draft.mjs";
import { emptyLedger, hashKo } from "../../../../scripts/i18n/ledger.mjs";

interface Unit {
  id: string;
  kind: string;
  ko: string;
  phase: "A" | "B";
  lean?: string;
}
interface Request {
  system: string;
  user: string;
  maxTokens: number;
}
const unit = (id: string, kind: string, ko: string, lean?: string): Unit => ({ id, kind, ko, phase: "B", ...(lean ? { lean } : {}) });
const SYSTEM = systemBlock('{"terms":{}}', "# English style guide");
const USAGE = { inputTokens: 1_000, outputTokens: 200, cacheReadTokens: 0, cacheWriteTokens: 0 };

/** A transport that answers every call with `reply` (an object is sent as its JSON) and records the requests. */
function fake(reply: Record<string, unknown> | string, { usage = USAGE, stopReason = "end_turn" } = {}) {
  const sent: Request[] = [];
  const transport = vi.fn(async (request: Request) => {
    sent.push(request);
    return { text: typeof reply === "string" ? reply : JSON.stringify(reply), stopReason, usage };
  });
  return { transport, sent };
}

const run = (units: Unit[], transport: (request: Request) => Promise<unknown>, caps = { maxCalls: 10, maxTokens: 1_000_000 }) =>
  runDraft({ calls: planCalls(units), system: SYSTEM, transport, ...caps });
const reasons = (result: { dropped: Array<{ id: string; reason: string }> }) => Object.fromEntries(result.dropped.map((d) => [d.id, d.reason]));

const SIDE = unit("decision:major-00-fool.upright", "decision", "보따리 하나면 충분해요\n하늘도 보고 발밑도 봐요\n신나는 마음 그대로 출발해요\n첫발은 떼 볼 만해요.", "go");
const SIDE_EN = "One bag is enough\nLook up, and watch your step\nSet off as glad as you are\nThe first step is worth taking.";

describe("draft checks (plan 2026-12-02 T2)", () => {
  it("drop a draft whose placeholders differ from the Korean, and keep one that keeps them", async () => {
    const units = [unit("messages:common:hi", "messages", "{name}님 안녕하세요"), unit("messages:common:count", "messages", "{count}장")];
    const result = await run(units, fake({ "messages:common:hi": "Hello, {nam}", "messages:common:count": "{count} cards" }).transport);
    expect(reasons(result)).toEqual({ "messages:common:hi": "placeholders" });
    expect([...result.kept]).toEqual([["messages:common:count", "{count} cards"]]);
  });

  it("read a plural's argument, not its branches, and a grade template's {expression} and {…} as placeholders", async () => {
    const units = [
      unit("messages:common:cards", "messages", "{count, plural, other {#장}}"),
      unit("grade:a", "grade", "{year}년에는 {…} 기운이 와요"),
      unit("grade:b", "grade", "{year}년에는 {…} 기운이 와요"),
      unit("grade:c", "grade", "{label(els[0]!)}이 많아요"),
    ];
    const result = await run(units, fake({
      "messages:common:cards": "{count, plural, one {# card} other {# cards}}",
      "grade:a": "In {year}, {…} energy arrives",
      "grade:b": "In {year}, energy arrives",
      "grade:c": "Plenty of {label(els[0])}",
    }).transport);
    expect(reasons(result)).toEqual({ "grade:b": "placeholders", "grade:c": "placeholders" });
  });

  it("drop a unit the reply leaves out, and never keep an id the Korean does not have", async () => {
    const units = [unit("nowTypes:a", "nowTypes", "결단형\n바로 가는 편"), unit("nowTypes:b", "nowTypes", "신중형\n한 번 더 보는 편")];
    const result = await run(units, fake({ "nowTypes:a": "The Decider\nGoes right away", "nowTypes:c": "Made up\nLine" }).transport);
    expect(reasons(result)).toEqual({ "nowTypes:b": "missing" });
    expect([...result.kept.keys()]).toEqual(["nowTypes:a"]);
  });

  it("drop a draft with Hangul left in it, or with other lines than the Korean", async () => {
    const units = [unit("nowTypes:a", "nowTypes", "결단형\n바로 가는 편"), unit("nowTypes:b", "nowTypes", "신중형\n한 번 더 보는 편")];
    const result = await run(units, fake({ "nowTypes:a": "The 결단 type\nGoes right away", "nowTypes:b": "The Careful One" }).transport);
    expect(reasons(result)).toEqual({ "nowTypes:a": "hangul", "nowTypes:b": "lines" });
    expect(result.kept.size).toBe(0);
  });

  it("drop the whole batch of a refused, cut-off or unreadable reply", async () => {
    for (const [reply, stopReason, reason] of [[{ [SIDE.id]: SIDE_EN }, "refusal", "refused"], ['{"decision:', "max_tokens", "cut off"], ["Sure! Here it is.", "end_turn", "unreadable reply"]] as const) {
      const result = await run([SIDE], fake(reply, { stopReason }).transport);
      expect(reasons(result), reason).toEqual({ [SIDE.id]: reason });
    }
  });

  it("keep the ids: each kept draft sits under its unit's id, and a decision side keeps its Korean lean in the English file", async () => {
    const birth = unit("birthCard:fool", "birthCard", "호기심\n용기\n가벼움\n어디로 가요?\n한 발 내디뎌 봐요");
    const result = await run([SIDE, birth], fake({ [SIDE.id]: SIDE_EN, [birth.id]: "Curious\nBrave\nLight\nWhere to?\nTake one step" }).transport);
    expect([...result.kept.keys()]).toEqual([SIDE.id, birth.id]);
    const db = placeDraft(undefined, SIDE, result.kept.get(SIDE.id));
    expect(db).toEqual({
      schema: "starlog-decision/1",
      cards: { "major-00-fool": { upright: { lean: "go", answers: SIDE_EN.split("\n").slice(0, 3), why: "The first step is worth taking." } } },
    });
    // a side with its Starlog picture's line as a fifth line (the decision units since 2026-12-07) keeps it as whyStarlog
    const starlog = "Even at the cliff's edge the cat smiles and lifts one foot forward.";
    expect(placeDraft(undefined, SIDE, `${SIDE_EN}\n${starlog}`).cards["major-00-fool"].upright).toEqual({
      lean: "go", answers: SIDE_EN.split("\n").slice(0, 3), why: "The first step is worth taking.", whyStarlog: starlog,
    });
    expect(placeDraft({ other: 1 }, birth, result.kept.get(birth.id))).toEqual({
      other: 1,
      fool: { traits: ["Curious", "Brave", "Light"], asks: "Where to?", nudge: "Take one step" },
    });
    expect(placeDraft(undefined, unit("grade:LINE", "grade", "가"), "A line")).toEqual({ "grade:LINE": "A line" });
  });
});

describe("hard stops", () => {
  const three = [SIDE, unit("birthCard:fool", "birthCard", "호기심\n용기\n가벼움\n어디로 가요?\n한 발 내디뎌 봐요"), unit("nowTypes:a", "nowTypes", "결단형\n바로 가는 편")];

  it("stop before the call that I18N_MAX_CALLS does not allow", async () => {
    const { transport } = fake({});
    const result = await run(three, transport, { maxCalls: 2, maxTokens: 1_000_000 });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(result.stopped?.reason).toBe("calls");
    expect(result.skipped).toEqual(["nowTypes:a"]);
  });

  it("stop before a call whose estimate does not fit what I18N_MAX_TOKENS has left, and lower max_tokens to it", async () => {
    const calls = planCalls(three);
    const first = estimateCall(SYSTEM, calls[0]);
    const second = estimateCall(SYSTEM, calls[1]);
    // the first call bills 1,200 (USAGE); the second's input estimate fits, its output estimate does not
    const maxTokens = 1_200 + second.in + second.out - 1;
    const { transport, sent } = fake({});
    const result = await runDraft({ calls, system: SYSTEM, transport, maxCalls: 10, maxTokens });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(sent[0]!.maxTokens).toBe(Math.min(MAX_OUTPUT, maxTokens - first.in));
    expect(result.stopped?.reason).toBe("tokens");
    expect(result.spent).toBe(1_200);
    expect(result.skipped).toEqual(["birthCard:fool", "nowTypes:a"]);

    const none = fake({});
    expect((await run(three, none.transport, { maxCalls: 10, maxTokens: first.in })).stopped?.reason).toBe("tokens");
    expect(none.transport).not.toHaveBeenCalled();
  });

  it("stop at a failed call and keep the drafts the earlier calls returned", async () => {
    const transport = vi
      .fn()
      .mockResolvedValueOnce({ text: JSON.stringify({ [SIDE.id]: SIDE_EN }), stopReason: "end_turn", usage: USAGE })
      .mockRejectedValueOnce(new Error("the API call failed: APIConnectionError"));
    const result = await run(three, transport);
    expect(transport).toHaveBeenCalledTimes(2);
    expect(result.stopped).toMatchObject({ reason: "error", detail: "the API call failed: APIConnectionError" });
    expect([...result.kept.keys()]).toEqual([SIDE.id]);
    expect(result.skipped).toEqual(["birthCard:fool", "nowTypes:a"]);
  });
});

describe("the switch, the key and the caps", () => {
  const KEY = "sk-ant-test-key-never-printed";

  it("call nothing unless I18N_DRAFT_RUN=1 and the API key are both set: the plan comes back instead", async () => {
    for (const env of [{}, { I18N_DRAFT_RUN: "1" }, { ANTHROPIC_API_KEY: KEY, I18N_MAX_CALLS: "5", I18N_MAX_TOKENS: "50000" }, { I18N_DRAFT_RUN: "yes", ANTHROPIC_API_KEY: KEY }]) {
      const { transport } = fake({});
      const job = await draftJob({ env, units: [SIDE], hasEnglish: () => false, system: SYSTEM, transport });
      expect(job.mode.run, JSON.stringify(env)).toBe(false);
      expect(job.run).toBeUndefined();
      expect(job.plan.rows.map((row: { kind: string; units: number; calls: number }) => [row.kind, row.units, row.calls])).toEqual([["decision", 1, 1]]);
      expect(transport).not.toHaveBeenCalled();
    }
  });

  it("refuse a real run without both caps, and never say the key", () => {
    for (const caps of [{}, { I18N_MAX_CALLS: "5" }, { I18N_MAX_TOKENS: "50000" }, { I18N_MAX_CALLS: "0", I18N_MAX_TOKENS: "50000" }, { I18N_MAX_CALLS: "5", I18N_MAX_TOKENS: "5e4" }]) {
      const env = { I18N_DRAFT_RUN: "1", ANTHROPIC_API_KEY: KEY, ...caps };
      expect(() => runMode(env), JSON.stringify(caps)).toThrow(/refusing to start/);
      try {
        runMode(env);
      } catch (error) {
        expect(String(error)).not.toContain(KEY);
      }
    }
    expect(runMode({ I18N_DRAFT_RUN: "1", ANTHROPIC_API_KEY: KEY, I18N_MAX_CALLS: "5", I18N_MAX_TOKENS: "50000" })).toEqual({ pilot: false, run: true, maxCalls: 5, maxTokens: 50_000 });
    expect(() => runMode({ I18N_PILOT: "3" })).toThrow(/only 5/);
  });

  it("run the calls once the switch, the key and the caps are set", async () => {
    const { transport } = fake({ [SIDE.id]: SIDE_EN });
    const env = { I18N_DRAFT_RUN: "1", ANTHROPIC_API_KEY: KEY, I18N_MAX_CALLS: "5", I18N_MAX_TOKENS: "50000" };
    const job = await draftJob({ env, units: [SIDE], hasEnglish: () => false, system: SYSTEM, transport });
    expect(transport).toHaveBeenCalledTimes(1);
    expect([...job.run!.kept.keys()]).toEqual([SIDE.id]);
  });

  it("send only units with no English yet in a full run", async () => {
    const other = unit("decision:major-01-magician.upright", "decision", "가\n나\n다\n라", "go");
    const job = await draftJob({ env: {}, units: [SIDE, other], hasEnglish: (u: Unit) => u.id === SIDE.id, system: SYSTEM, transport: fake({}).transport });
    expect(job.calls.flatMap((call: { units: Unit[] }) => call.units.map((u) => u.id))).toEqual([other.id]);
  });
});

describe("pilot (I18N_PILOT=5)", () => {
  it("picks exactly one decision side, one birth card, three NOW_TYPES, one grade template set and one UI chunk", () => {
    const units = [
      unit("messages:common:a", "messages", "홈"),
      unit("messages:common:b", "messages", "가".repeat(1_500)),
      unit("messages:common:c", "messages", "나".repeat(600)),
      unit("core:card:fool", "core", "바보"),
      unit("decision:a.upright", "decision", "가\n나\n다\n라", "go"),
      unit("decision:a.reversed", "decision", "가\n나\n다\n라", "wait"),
      unit("birthCard:fool", "birthCard", "가\n나\n다\n라\n마"),
      unit("birthCard:magician", "birthCard", "가\n나\n다\n라\n마"),
      unit("nowTypes:pair.same.same", "nowTypes", "둘이 같아요"),
      unit("nowTypes:a", "nowTypes", "가\n나"),
      unit("nowTypes:b", "nowTypes", "가\n나"),
      unit("nowTypes:c", "nowTypes", "가\n나"),
      unit("nowTypes:d", "nowTypes", "가\n나"),
      unit("grade:how.intro", "grade", "등급은 이렇게 봐요"),
      unit("grade:GRADE_LINES", "grade", "가\n나"),
      unit("grade:compareLine", "grade", "가"),
      unit("legal:privacy:제1조", "legal", "개인정보"),
    ];
    const picked = pilotUnits(units);
    expect(picked.map((u: Unit) => u.id)).toEqual([
      "decision:a.upright",
      "birthCard:fool",
      "nowTypes:a",
      "nowTypes:b",
      "nowTypes:c",
      "grade:GRADE_LINES",
      // the UI chunk: the first batch of messages (up to 2,000 Korean characters)
      "messages:common:a",
      "messages:common:b",
    ]);
    expect(planCalls(picked).map((call: { kind: string; units: Unit[] }) => [call.kind, call.units.length])).toEqual([
      ["decision", 1],
      ["birthCard", 1],
      ["nowTypes", 3],
      ["grade", 1],
      ["messages", 2],
    ]);
  });

  it("sums the usage per kind", () => {
    const results = [
      { kind: "decision", units: 1, est: { in: 1, out: 1 }, usage: { inputTokens: 100, outputTokens: 10, cacheReadTokens: 5, cacheWriteTokens: 0 } },
      { kind: "birthCard", units: 1, est: { in: 1, out: 1 }, usage: { inputTokens: 300, outputTokens: 30, cacheReadTokens: 0, cacheWriteTokens: 7 } },
      { kind: "decision", units: 2, est: { in: 1, out: 1 }, usage: { inputTokens: 200, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 } },
    ];
    expect(usageByKind(results)).toEqual({
      decision: { calls: 2, units: 3, input: 300, output: 30, cacheRead: 5, cacheWrite: 0, total: 335 },
      birthCard: { calls: 1, units: 1, input: 300, output: 30, cacheRead: 0, cacheWrite: 7, total: 337 },
    });
  });

  it("reports measured tokens per unit, the projection (the T1 estimate scaled by the pilot, × 1.2) and the cap (× 1.5)", () => {
    const results = [
      { kind: "decision", units: 1, est: { in: 1_000, out: 100 }, usage: { inputTokens: 1_200, outputTokens: 300, cacheReadTokens: 0, cacheWriteTokens: 0 } },
      { kind: "birthCard", units: 1, est: { in: 1_000, out: 200 }, usage: { inputTokens: 900, outputTokens: 400, cacheReadTokens: 100, cacheWriteTokens: 0 } },
      // the UI chunk is measured, but the full run drafts no messages and its ratio stays out of the pooled one
      { kind: "messages", units: 40, est: { in: 2_000, out: 500 }, usage: { inputTokens: 9_000, outputTokens: 9_000, cacheReadTokens: 0, cacheWriteTokens: 0 } },
    ];
    const full = [
      { kind: "decision", units: 10, calls: 2, in: 3_000, out: 1_000 },
      { kind: "birthCard", units: 4, calls: 1, in: 1_500, out: 800 },
      { kind: "legal", units: 2, calls: 2, in: 5_000, out: 1_000 },
    ];
    const report = pilotReport(results, full);
    expect(report.measured.map((m: { kind: string; perUnit: number; ratioIn: number; ratioOut: number }) => [m.kind, m.perUnit, m.ratioIn, m.ratioOut])).toEqual([
      ["decision", 1_500, 1.2, 3],
      ["birthCard", 1_400, 1, 2],
      ["messages", 450, 4.5, 18],
    ]);
    // decision (3,000 × 1.2 + 1,000 × 3) × 1.2 = 7,920; birthCard (1,500 × 1 + 800 × 2) × 1.2 = 3,720;
    // legal, not in the pilot, at the pooled ratios of decision and birthCard (in 2,200 / 2,000, out 700 / 300):
    // (5,000 × 1.1 + 1,000 × 7/3) × 1.2 = 9,400
    expect(report.full.map((row: { kind: string; projection: number; pooled: boolean }) => [row.kind, Math.round(row.projection), row.pooled])).toEqual([
      ["decision", 7_920, false],
      ["birthCard", 3_720, false],
      ["legal", 9_400, true],
    ]);
    expect(report.projection).toBe(21_040);
    expect(report.cap).toBe(31_560);
    // 5 calls × 1.2 × 1.5
    expect(report.callsCap).toBe(9);
  });
});

describe("ledger entries", () => {
  it("record each written draft as a draft of its current Korean, a stale or reviewed entry included, sorted by id", () => {
    const b = unit("birthCard:fool", "birthCard", "가");
    const ledger = { ...emptyLedger("en"), entries: { [SIDE.id]: { koHash: hashKo(SIDE.ko), status: "reviewed", reviewer: "Sam", date: "2026-12-01" }, "a:other": { koHash: "x", status: "draft", reviewer: null, date: null } } };
    const next = ledgerWithDrafts(ledger, [SIDE, b]);
    expect(Object.keys(next.entries)).toEqual(["a:other", b.id, SIDE.id]);
    expect(next.entries[SIDE.id]).toEqual({ koHash: hashKo(SIDE.ko), status: "draft", reviewer: null, date: null });
    expect(next.entries[b.id]).toEqual({ koHash: hashKo("가"), status: "draft", reviewer: null, date: null });
    expect(next.entries["a:other"]).toEqual(ledger.entries["a:other"]);
  });
});
