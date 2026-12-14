import "server-only";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { TEMPLATES, computeChart, sajuAbroadEnabled, type DrawnCard, type TemplateId } from "@starlog/core";
import golden from "@content/eval/intl/golden.en.json";
import { SajuBody, TarotInputBody } from "@/lib/api/inputs";
import { BirthBodyIntl } from "@/lib/api/inputsIntl";
import { INTL_PLACES, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { DeepTarotBody } from "@/lib/premium/inputs";
import { MatchBodyIntl, NewYearBodyIntl } from "@/lib/premium/inputsIntl";
import { DEFAULT_SAJU_FORM, findPlace } from "@/lib/sajuForm";
import { TIMEOUT_MS, buildRequest, parseOutput, usageOf, worstCase, type MessagesClient } from "./anthropic";
import { buildTarotContextEn } from "./cardsIntl";
import { generationSetting, type GenerationSetting } from "./config";
import { usdOf } from "./cost";
import { generateSajuReadingIntl, generateTarotReadingIntl, softWarrantsRegenerationIntl } from "./generateIntl";
import { PREMIUM_PART_COUNTS_EN, generateDeepPartIntl, generateMatchPartIntl, generateNewYearPartIntl } from "./generatePremiumIntl";
import { buildMatchFactsIntl } from "./prompts/intl/match";
import { buildNewYearFactsIntl } from "./prompts/intl/newyear";
import { SAJU_HEADINGS_EN, buildSajuFactsIntl } from "./prompts/intl/saju";
import { GenerationError, type GenerationTask, type ReadingProvider, type Usage } from "./provider";
import type { DeepPartAIntl, MatchPartAIntl, NewYearPartAIntl, SajuReadingIntl, TarotReadingIntl } from "./schemasIntl";
import { isSoftViolation, stripBold } from "./style";
import { validateTarotReadingIntl } from "./validateIntl";
import { validateDeepPartAIntl, validateMatchPartAIntl, validateNewYearPartAIntl } from "./validatePremiumIntl";
import { validateSajuReadingIntl } from "./validateSajuIntl";

/**
 * Plan 2026-12-07 task 6.10, design §6.5: the English evaluation's pilot with a cost gate. One real request for each of five
 * products (the tarot and saju readings, the first part of the deep tarot, the compatibility and the 2027 readings) measures
 * tokens, cost and the validators' findings. Run only by scripts/intl-eval.test.ts (`pnpm ai:eval:intl`), never in the default
 * suite; intlSmoke.guard.test.ts tests the gate with fakes.
 *
 * Each item is exactly one HTTP request: its task is the one the app's generator builds (captured, nothing sent), sent once at
 * the app's model, effort and max_tokens through a client with no SDK retry; no validation retry, no raised max_tokens, no
 * meaning judge. A reply cut at max_tokens is recorded as truncated. Before every request, the spend so far plus the request's
 * worst case (anthropic.ts worstCase, cost.ts usdOf) must stay within INTL_CAP_USD and the requests so far under INTL_MAX_CALLS;
 * otherwise that item and every later one are skipped. Server-side fallback is off for the pilot (pilotRequest), so one request
 * bills once and the worst case bounds it. Each item's record is handed over as soon as its request ends (onRecord); the
 * runner refuses to send at all when an earlier run already sent a request (rerunBlock) or a setting differs from the app's
 * defaults (settingsDrift).
 */

export const INTL_PILOT_PRODUCTS = ["tarot", "saju", "tarot-deep", "match", "newyear-2027"] as const;
export type PilotProduct = (typeof INTL_PILOT_PRODUCTS)[number];

/** Parts (requests) one reading of each product makes: premium readings are several (generatePremiumIntl.ts PREMIUM_PART_COUNTS_EN). */
const CALLS_PER_READING: Record<PilotProduct, number> = {
  tarot: 1, saju: 1, "tarot-deep": PREMIUM_PART_COUNTS_EN["tarot-deep"], match: PREMIUM_PART_COUNTS_EN.match, "newyear-2027": PREMIUM_PART_COUNTS_EN["newyear-2027"],
};

// ---- the gate ----

export interface EvalCaps {
  capUsd: number;
  maxCalls: number;
}

/** INTL_CAP_USD (default the owner's 2.5) and INTL_MAX_CALLS (default 5); anything but a positive number (an integer for calls) is refused. */
export function capsFromEnv(env: Readonly<Record<string, string | undefined>>): EvalCaps {
  const cap = env.INTL_CAP_USD?.trim() ? Number(env.INTL_CAP_USD) : 2.5;
  const calls = env.INTL_MAX_CALLS?.trim() ? Number(env.INTL_MAX_CALLS) : 5;
  if (!Number.isFinite(cap) || cap <= 0) throw new Error("INTL_CAP_USD must be a positive number of US dollars");
  if (!Number.isInteger(calls) || calls <= 0) throw new Error("INTL_MAX_CALLS must be a positive whole number");
  return { capUsd: cap, maxCalls: calls };
}

/** Why the next request may not start (null: it may): its worst case would pass the cap, or the request count is used up. */
export function gateReason(spentUsd: number, calls: number, worstUsd: number, caps: EvalCaps): string | null {
  if (calls >= caps.maxCalls) return `INTL_MAX_CALLS: ${calls} of ${caps.maxCalls} requests made`;
  if (spentUsd + worstUsd > caps.capUsd) {
    return `INTL_CAP_USD: spent $${spentUsd.toFixed(4)} + worst case $${worstUsd.toFixed(4)} would pass the cap $${caps.capUsd}`;
  }
  return null;
}

// ---- one request ----

export interface OneShot {
  stopReason: string | null;
  truncated: boolean;
  /** billed usage; empty when the request failed without a reply (its bill is then unknown) */
  usage: Usage[];
  /** the parsed draft, or null (truncated, refused, failed, or not fitting the schema) */
  output: unknown;
  /** an SDK error class (and status), REFUSED, or the parse finding; never request text */
  error: string | null;
  /** the reply's text when it could not be parsed, for the read-through */
  rawText: string | null;
  latencyMs: number;
}

/** The SDK error's class name and status only, as anthropic.ts reports it (the message may echo the request). */
function errorName(error: unknown): string {
  const kind = error instanceof Error ? error.constructor.name : "unknown";
  return error instanceof Anthropic.APIError ? `${kind}:${error.status ?? "-"}` : kind;
}

/** The body type MessagesClient takes (anthropic.ts buildRequest's); `fallbacks` is optional in the API itself. */
type RequestBody = ReturnType<typeof buildRequest>;

/**
 * The body the pilot sends: the app's (anthropic.ts buildRequest, at the task's own max_tokens) without `fallbacks`. With
 * server-side fallback one request can bill twice (a refused primary attempt, then the fallback model at its own price; see
 * the usage iterations in anthropic.test.ts), so worstCase, one billing at body.model's price, would not bound it. Without it
 * a refused primary is a failed item, recorded with its own usage. The beta header stays (it only enables the field).
 */
export function pilotRequest(task: GenerationTask<unknown>): Omit<RequestBody, "fallbacks"> {
  const { fallbacks: _fallbacks, ...body } = buildRequest(task, task.maxTokens);
  return body;
}

/** The worst case of the pilot's request, on the very body that is sent. */
export function pilotWorstUsd(task: GenerationTask<unknown>): number {
  return usdOf([worstCase(pilotRequest(task) as unknown as RequestBody)]);
}

/** One streamed request at the task's own max_tokens, server-side fallback off, and nothing after it. */
export async function sendOnce(sdk: MessagesClient, task: GenerationTask<unknown>): Promise<OneShot> {
  const started = Date.now();
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await sdk.beta.messages.stream(pilotRequest(task) as unknown as RequestBody).finalMessage();
  } catch (error) {
    return { stopReason: null, truncated: false, usage: [], output: null, error: errorName(error), rawText: null, latencyMs: Date.now() - started };
  }
  const latencyMs = Date.now() - started;
  const usage = usageOf(message);
  const rawText = message.content.filter((block) => block.type === "text").map((block) => block.text).join("");
  const base = { stopReason: message.stop_reason, usage, latencyMs };
  if (message.stop_reason === "max_tokens") return { ...base, truncated: true, output: null, error: null, rawText };
  if (message.stop_reason === "refusal") return { ...base, truncated: false, output: null, error: "REFUSED", rawText };
  try {
    return { ...base, truncated: false, output: parseOutput(message, task), error: null, rawText: null };
  } catch (error) {
    return { ...base, truncated: false, output: null, error: error instanceof GenerationError ? error.message : errorName(error), rawText };
  }
}

/** The pilot's client: the app's timeout, and no SDK retry (anthropic.ts allows one), so an item is one HTTP request at most. */
export function evalClient(apiKey: string): MessagesClient {
  return new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 0 });
}

// ---- the run ----

export interface EvalItem {
  product: PilotProduct | string;
  inputId: string;
  task: GenerationTask<unknown>;
  /** the app's validator for this task, on the draft without bold marks (generateIntl.ts generateValidatedIntl) */
  validate: (draft: unknown) => string[];
}

export interface ValidatorResult {
  /** no hard finding: usable as the app counts it */
  pass: boolean;
  /** the app would regenerate this first draft (a hard finding, or soft ones under the ≥3 rule) */
  wouldRegenerate: boolean;
  hard: string[];
  soft: string[];
  /** the no-prediction rules' findings (NP-xx), hard or soft */
  noPrediction: string[];
}

export interface ItemRecord {
  product: string;
  inputId: string;
  task: string;
  model: string;
  effort: string;
  maxTokens: number;
  status: "sent" | "skipped: cap";
  skipReason: string | null;
  worstUsd: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  models: string[];
  /** the real cost, or the worst case when the request failed without a bill */
  usd: number;
  usageKnown: boolean;
  /** server-side fallback was off for every pilot request (pilotRequest) */
  serverFallback: "off";
  stopReason: string | null;
  truncated: boolean;
  latencyMs: number | null;
  error: string | null;
  output: unknown;
  rawText: string | null;
  validator: ValidatorResult | null;
  /** the validator threw (the paid output is kept) */
  validatorError: string | null;
}

const NO_PREDICTION = /\[NP-\d+\]/;

/** Every string of a draft without bold marks, as generateIntl.ts withoutBold does before the checks. */
const withoutBold = (value: unknown): unknown =>
  typeof value === "string" ? stripBold(value)
  : Array.isArray(value) ? value.map(withoutBold)
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutBold(item)]))
  : value;

function judge(violations: string[]): ValidatorResult {
  const hard = violations.filter((v) => !isSoftViolation(v));
  return {
    pass: hard.length === 0,
    wouldRegenerate: hard.length > 0 || softWarrantsRegenerationIntl(violations),
    hard,
    soft: violations.filter(isSoftViolation),
    noPrediction: violations.filter((v) => NO_PREDICTION.test(v)),
  };
}

/** The validator's findings, or the error it threw (a validator bug never loses a paid result). */
function validated(item: EvalItem, output: unknown): { validator: ValidatorResult | null; validatorError: string | null } {
  if (output === null) return { validator: null, validatorError: null };
  try {
    return { validator: judge(item.validate(output)), validatorError: null };
  } catch (error) {
    return { validator: null, validatorError: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
}

/**
 * The items in order, each gated before its one request; the first item the gate stops ends the run (it and the rest are
 * skipped). `onRecord` gets each record as soon as it exists, with the records so far, so a paid result is saved at once.
 */
export async function runItems(
  items: readonly EvalItem[], send: (task: GenerationTask<unknown>) => Promise<OneShot>, caps: EvalCaps,
  onRecord: (record: ItemRecord, records: readonly ItemRecord[]) => void = () => {},
): Promise<ItemRecord[]> {
  const records: ItemRecord[] = [];
  const keep = (record: ItemRecord) => {
    records.push(record);
    onRecord(record, records);
  };
  let spent = 0;
  let calls = 0;
  let stopped: string | null = null;
  for (const item of items) {
    const { task } = item;
    const worstUsd = pilotWorstUsd(task);
    const base = {
      product: item.product, inputId: item.inputId, task: task.name, model: task.model ?? "default", effort: task.effort, maxTokens: task.maxTokens, worstUsd,
      serverFallback: "off" as const,
    };
    stopped ??= gateReason(spent, calls, worstUsd, caps);
    if (stopped) {
      keep({
        ...base, status: "skipped: cap", skipReason: stopped, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, models: [], usd: 0, usageKnown: true,
        stopReason: null, truncated: false, latencyMs: null, error: null, output: null, rawText: null, validator: null, validatorError: null,
      });
      continue;
    }
    calls++;
    const shot = await send(task);
    const usageKnown = shot.usage.length > 0;
    const usd = usageKnown ? usdOf(shot.usage) : worstUsd;
    spent += usd;
    const output = shot.output === null ? null : withoutBold(shot.output);
    keep({
      ...base, status: "sent", skipReason: null,
      tokens: shot.usage.reduce((s, u) => ({ input: s.input + u.inputTokens, output: s.output + u.outputTokens, cacheRead: s.cacheRead + u.cacheReadTokens, cacheWrite: s.cacheWrite + u.cacheWriteTokens }), { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }),
      models: [...new Set(shot.usage.map((u) => u.model))], usd, usageKnown,
      stopReason: shot.stopReason, truncated: shot.truncated, latencyMs: shot.latencyMs, error: shot.error, output, rawText: shot.rawText,
      ...validated(item, output),
    });
  }
  return records;
}

// ---- before sending: one run only, and the app's own settings ----

/** An item JSON's status; a file that does not parse counts as sent (it may be a paid result). */
const recordedSent = (path: string): boolean => {
  try {
    return (JSON.parse(readFileSync(path, "utf8")) as { status?: unknown }).status === "sent";
  } catch {
    return true;
  }
};

/** Run folders under `runsDir` with an item JSON that recorded a sent request (summary.md and other files are not read). */
export function sentRuns(runsDir: string): string[] {
  if (!existsSync(runsDir)) return [];
  return readdirSync(runsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => readdirSync(join(runsDir, name)).some((file) => file.endsWith(".json") && recordedSent(join(runsDir, name, file))))
    .sort();
}

/** The owner approved five requests once: why nothing may be sent (an earlier run sent requests), unless INTL_ALLOW_RERUN=1. */
export function rerunBlock(runsDir: string, env: Readonly<Record<string, string | undefined>>): string | null {
  if (env.INTL_ALLOW_RERUN === "1") return null;
  const done = sentRuns(runsDir);
  return done.length ? `an earlier pilot already sent requests (runs/${done.join(", runs/")}); set INTL_ALLOW_RERUN=1 only with the owner's OK` : null;
}

export interface SettingCheck {
  product: string;
  task: string;
  app: GenerationSetting;
  captured: GenerationSetting;
  same: boolean;
}

/**
 * Each item's model, effort and max_tokens against the app's defaults (generationSetting with no variables): the smoke config
 * loads apps/web/.env.local, whose STARLOG_MODEL* / STARLOG_EFFORT* would otherwise change what is measured.
 */
export function settingsDrift(items: readonly EvalItem[]): SettingCheck[] {
  return items.map((item) => {
    const app = generationSetting(item.task.name, {} as NodeJS.ProcessEnv);
    const captured = { model: item.task.model ?? app.model, effort: item.task.effort, maxTokens: item.task.maxTokens };
    return { product: item.product, task: item.task.name, app, captured, same: app.model === captured.model && app.effort === captured.effort && app.maxTokens === captured.maxTokens };
  });
}

// ---- the five items, from the golden set ----

type Drawn = { cardId: string; orientation: "upright" | "reversed" };
interface TarotEntry { id: string; input: unknown; context: { templateId: TemplateId }; cards: Drawn[] }
interface SajuEntry { id: string; body: unknown }
interface GoldenEn {
  evalNow: string;
  products: { tarot: TarotEntry[]; saju: SajuEntry[]; "tarot-deep": TarotEntry[]; match: SajuEntry[]; "newyear-2027": SajuEntry[] };
}
type Birth = ReturnType<typeof BirthBodyIntl.parse>;

const SajuBodyEn = SajuBody.safeExtend({ birth: BirthBodyIntl });
const chartOf = (birth: Birth) => computeChart(toSajuInputIntl({ ...DEFAULT_SAJU_FORM, ...birth }));
const placeLabel = (birth: Birth) => INTL_PLACES.find((p) => p.id === birth.placeId)!.label;
const abroad = (birth: { placeId: string }) => findPlace(birth.placeId) === undefined;
const drawnOf = (templateId: TemplateId, cards: readonly Drawn[]): DrawnCard[] =>
  TEMPLATES[templateId].positions.map((position, slot) => ({ cardId: cards[slot]!.cardId, orientation: cards[slot]!.orientation, position, slot }));

/** The task the app's generator would send, captured before anything is sent (the capturing provider throws at once). */
async function captureTask(generate: (provider: ReadingProvider) => Promise<unknown>): Promise<GenerationTask<unknown>> {
  let captured: GenerationTask<unknown> | undefined;
  const provider: ReadingProvider = {
    name: "mock",
    async generate(task) {
      captured = { ...(task as GenerationTask<unknown>) };
      throw new GenerationError("UPSTREAM", ["EvalCapture"]);
    },
  };
  await generate(provider).catch(() => undefined);
  if (!captured) throw new Error("intl eval: the generator built no task");
  return captured;
}

function first<T extends { id: string }>(entries: readonly T[], ok: (entry: T) => boolean, what: string): T {
  const entry = entries.find(ok);
  if (!entry) throw new Error(`intl eval: no golden input for ${what}`);
  return entry;
}

/**
 * The five items: the first golden input of each product, the saju-based ones the first born abroad (design §6.4, §7). Needs
 * NEXT_PUBLIC_SAJU_ABROAD=1, or an abroad birth would be computed as a Korean one.
 */
export async function buildPilotItems(g: GoldenEn = golden as unknown as GoldenEn): Promise<EvalItem[]> {
  if (!sajuAbroadEnabled()) throw new Error("intl eval: set NEXT_PUBLIC_SAJU_ABROAD=1 (births abroad are otherwise computed as Korean)");
  const now = Date.parse(g.evalNow);

  const tarot = first(g.products.tarot, () => true, "tarot");
  const tarotCtx = buildTarotContextEn(tarot.context.templateId, drawnOf(tarot.context.templateId, tarot.cards), TarotInputBody.parse(tarot.input));

  const sajuEntry = first(g.products.saju, (e) => abroad(SajuBodyEn.parse(e.body).birth), "saju born abroad");
  const sajuBody = SajuBodyEn.parse(sajuEntry.body);
  const saju = buildSajuFactsIntl(chartOf(sajuBody.birth), now, { loveStatus: sajuBody.loveStatus, workStatus: sajuBody.workStatus }, { placeLabel: placeLabel(sajuBody.birth) });

  const deep = first(g.products["tarot-deep"], () => true, "tarot-deep");
  const deepCtx = buildTarotContextEn(deep.context.templateId, drawnOf(deep.context.templateId, deep.cards), DeepTarotBody.shape.input.parse(deep.input));

  const matchEntry = first(g.products.match, (e) => { const b = MatchBodyIntl.parse(e.body); return abroad(b.me.birth) || abroad(b.partner.birth); }, "match born abroad");
  const mb = MatchBodyIntl.parse(matchEntry.body);
  const match = buildMatchFactsIntl(
    chartOf(mb.me.birth), chartOf(mb.partner.birth),
    { relation: mb.relation, label: mb.partner.label, concern: mb.concern, meProfile: { loveStatus: mb.me.loveStatus, workStatus: mb.me.workStatus } },
    now, { placeLabel: placeLabel(mb.me.birth) },
  );

  const newyearEntry = first(g.products["newyear-2027"], (e) => abroad(NewYearBodyIntl.parse(e.body).birth), "newyear-2027 born abroad");
  const nb = NewYearBodyIntl.parse(newyearEntry.body);
  const newyear = buildNewYearFactsIntl(chartOf(nb.birth), { loveStatus: nb.loveStatus, workStatus: nb.workStatus }, { placeLabel: placeLabel(nb.birth) });

  return [
    {
      product: "tarot", inputId: tarot.id, task: await captureTask((p) => generateTarotReadingIntl(p, tarotCtx)),
      // the app checks the reading with the teaser's written cards put in; this pilot reads with none (written: 0)
      validate: (d) => validateTarotReadingIntl(d as TarotReadingIntl, tarotCtx, { written: 0 }),
    },
    {
      product: "saju", inputId: sajuEntry.id, task: await captureTask((p) => generateSajuReadingIntl(p, saju)),
      validate: (d) => validateSajuReadingIntl(d as SajuReadingIntl, saju.check, { headings: SAJU_HEADINGS_EN }),
    },
    {
      product: "tarot-deep", inputId: deep.id, task: await captureTask((p) => generateDeepPartIntl(p, deepCtx, 0, [])),
      validate: (d) => validateDeepPartAIntl(d as DeepPartAIntl, deepCtx),
    },
    {
      product: "match", inputId: matchEntry.id, task: await captureTask((p) => generateMatchPartIntl(p, match, 0, [])),
      validate: (d) => validateMatchPartAIntl(d as MatchPartAIntl, match.check),
    },
    {
      product: "newyear-2027", inputId: newyearEntry.id, task: await captureTask((p) => generateNewYearPartIntl(p, newyear, 0, [])),
      validate: (d) => validateNewYearPartAIntl(d as NewYearPartAIntl, newyear.check),
    },
  ];
}

// ---- the report ----

const usd = (n: number) => `$${n.toFixed(2)}`;
const int = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * The §6.5 sample's estimate from the measured calls: per product, `inputs × parts = calls`, `calls × tokens per call = total`
 * and the dollars. Every part of a premium reading is taken to cost what its measured first part cost; first attempts only
 * (no regeneration, no meaning judge).
 */
export function projectionLines(records: readonly ItemRecord[], inputs: number): string[] {
  let total = 0;
  const rows = records.filter((r) => r.status === "sent" && r.usageKnown).map((r) => {
    const calls = inputs * (CALLS_PER_READING[r.product as PilotProduct] ?? 1);
    const perCall = r.tokens.input + r.tokens.cacheWrite + r.tokens.cacheRead + r.tokens.output;
    total += calls * r.usd;
    return `| ${r.product} | ${inputs} × ${calls / inputs} = ${calls} | ${calls} × ${int(perCall)} (in ${int(r.tokens.input + r.tokens.cacheWrite + r.tokens.cacheRead)}, out ${int(r.tokens.output)}) = ${int(calls * perCall)} | ${calls} × ${usd(r.usd)} = ${usd(calls * r.usd)} |`;
  });
  const missing = INTL_PILOT_PRODUCTS.filter((p) => !records.some((r) => r.product === p && r.status === "sent" && r.usageKnown));
  return [
    "| product | readings × parts = calls | calls × tokens per call = total tokens | USD |",
    "|---|---|---|---|",
    ...rows,
    "",
    `Projected total for the measured products: **${usd(total)}** (first attempts only; a regeneration or the paid readings' meaning judge adds calls).`,
    "Each premium part is taken to cost what its measured part 1 cost; later parts carry the earlier parts' text in their prompt, so they may cost more.",
    ...(missing.length ? [`Not measured in this run (skipped or failed without a bill): ${missing.join(", ")}.`] : []),
    `Follow-up (${inputs} inputs): not measured in this pilot (no follow-up item); it needs a measured call before the full run is priced.`,
  ];
}

export function summaryMarkdown(records: readonly ItemRecord[], caps: EvalCaps, folder: string, inputs = 10): string {
  const spent = records.reduce((sum, r) => sum + r.usd, 0);
  const sent = records.filter((r) => r.status === "sent").length;
  const cell = (r: ItemRecord) => r.status !== "sent" ? `skipped: cap` : r.validator ? (r.validator.pass ? "pass" : `fail (${r.validator.hard.length} hard)`) : r.validatorError ? "validator threw" : `no output${r.error ? ` (${r.error.slice(0, 60)})` : ""}`;
  return [
    `# English evaluation pilot (${folder})`,
    "",
    `Requests: ${sent} of ${caps.maxCalls} allowed · spent **$${spent.toFixed(4)}** of the $${caps.capUsd} cap${records.some((r) => !r.usageKnown) ? " (a failed request counted at its worst case)" : ""}.`,
    "One request per item: no validation retry, no raised max_tokens, no SDK retry, no meaning judge.",
    "Server-side fallback was **off** for the pilot (no `fallbacks` in the request), so each request billed once at its own model; production sends with fallback on.",
    "",
    "| product | input | model / effort / max_tokens | tokens in (cache w/r) | tokens out | USD | validator | no-prediction hits | truncated | seconds |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...records.map((r) =>
      `| ${r.product} | ${r.inputId} | ${r.model} / ${r.effort} / ${r.maxTokens} | ${int(r.tokens.input)} (${int(r.tokens.cacheWrite)}/${int(r.tokens.cacheRead)}) | ${int(r.tokens.output)} | ${r.usd.toFixed(4)} | ${cell(r)} | ${r.validator ? r.validator.noPrediction.length : "-"} | ${r.truncated ? "yes" : "no"} | ${r.latencyMs === null ? "-" : (r.latencyMs / 1000).toFixed(1)} |`),
    "",
    `## Projection for the §6.5 sample (${inputs} inputs per product)`,
    "",
    ...projectionLines(records, inputs),
    "",
    "## Findings",
    "",
    ...records.flatMap((r) => r.status !== "sent" ? [`- ${r.product}: ${r.skipReason}`]
      : r.validatorError ? [`- ${r.product}: the validator threw (${r.validatorError}); the output is in the item JSON`]
      : !r.validator ? [`- ${r.product}: no output (${r.truncated ? "truncated at max_tokens" : r.error ?? "unknown"})`]
      : [`- ${r.product}: ${r.validator.pass ? "pass" : "fail"}${r.validator.wouldRegenerate ? ", the app would regenerate" : ""}`, ...[...r.validator.hard, ...r.validator.soft].map((v) => `  - ${v}`)]),
    "",
  ].join("\n");
}
