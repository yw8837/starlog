import { useCallback, useSyncExternalStore } from "react";
import { TOPICS_BY_WHO, getCard, type Orientation, type TopicDef, type When, type Who } from "@starlog/core";
import { SITE } from "./config";
import { FRONT_DECKS, deckPrefs, type FrontDeck } from "./deck";
import { FLOW_LOGIN_BACKUP_KEY, dropFlowBackup, freshBackup, isRecord, pruneFlowBackup, readFlowBackup } from "./flowBackupPrune";
import { isStale } from "./freshStart";
import { useFlowVisit } from "./useFlowVisit";
import { CUSTOM_MAX, WHO_MAX, cleanPart, composeFlowQuestion, flowQuote } from "./question";
import type { DrawTemplateId, DrawnCardData, TarotInput } from "./reading/types";

/**
 * Tarot question flow (builder → situation → draw → result), kept in sessionStorage.
 * The question, chosen conditions, typed parts, note and the signed draw never go into a URL
 * (spec §4.4); URLs only carry the display flag handled by `withFlags`.
 */

export const WHO_OPTIONS: ReadonlyArray<{ value: Who; label: string }> = [
  { value: "me", label: "나" },
  { value: "us", label: "나와 그 사람" },
  { value: "work", label: "나의 일" },
  { value: "group", label: "우리 모임" },
];

export const WHEN_OPTIONS: ReadonlyArray<{ value: When; label: string }> = [
  { value: "today", label: "오늘" },
  { value: "week", label: "이번 주" },
  { value: "month", label: "이번 달" },
  { value: "year", label: "올해" },
];

/** The spread a typed 무엇 is read with: the 누구 chip decides. */
export const CUSTOM_TEMPLATE: Readonly<Record<Who, DrawTemplateId>> = {
  me: "self-flow",
  us: "relationship",
  work: "work",
  group: "group",
};

export const NOTE_MAX = 100;
export const FLOW_KEY = "starlog.tarot-flow";

/** The cards the server dealt for this question, with the signed token the readings need. */
export interface FlowDraw {
  templateId: DrawTemplateId;
  drawToken: string;
  cards: DrawnCardData[];
  /** Set once the full reading was opened and saved, so the same draw is never opened twice. */
  chapterId?: string;
}

/**
 * 이어 읽기 (spec 2026-11-26 beyond trend §3): the card drawn on /now, laid face up in the first position of a standard
 * three-card spread (the server deals the others: /api/tarot/draw `keep`). `worry`: the sentence typed there, written
 * into the builder's 무엇 직접 쓰기 when 누구 is first picked; only one that fits it (CUSTOM_MAX) is kept. In this tab's
 * storage only, never in an address.
 */
export interface FlowKeep {
  cardId: string;
  orientation: Orientation;
  worry?: string;
}

/** 내 카드로 보기: a card laid by hand or by the camera, from the visitor's own deck. */
export interface LaidCard {
  cardId: string;
  orientation: Orientation;
}

export interface FlowState {
  who?: Who;
  /** Detail on 누구 (not with 나), e.g. "엄마". */
  whoText?: string;
  topicId?: string;
  /** The user's own 무엇; replaces the topic chip. */
  topicText?: string;
  when?: When;
  /** The user's own 언제; replaces the time chip. */
  whenText?: string;
  /** condition id → chosen option */
  conditions: Record<string, string>;
  note: string;
  draw?: FlowDraw;
  /**
   * "deep": the same question, drawn and read as 켈틱 크로스 10장 (P5 심층 타로), chosen on the 다리 화면
   * (/tarot/start) or from 내 정보. The standard screens never read it: their template and gates stay as
   * they were, and a premium switch that is off drops it (components/tarot/DeepSpreadGate.tsx).
   */
  spread?: "deep";
  /** 이어 읽기: /now's card for the first position (FlowKeep); dropped while SITE.features.beyond.carry is off. */
  keep?: FlowKeep;
  /**
   * 내 카드로 보기: the cards come from the visitor's own deck (/tarot/own), not from the screen's draw. Its value is the
   * picture the reading describes: the 1909 one, or the Starlog deck when those cards are on the table.
   */
  own?: FrontDeck;
  /** The own cards laid so far, by position (null: still empty); kept so a refresh or a step back loses none. */
  laid?: (LaidCard | null)[];
  /** When the flow was last saved (ms); the builder starts clean once it is 30 minutes old. */
  savedAt?: number;
}

export const EMPTY_FLOW: FlowState = Object.freeze({ conditions: Object.freeze({}), note: "" }) as FlowState;

/** Topics the builder offers under 누구. 오늘의 운 (one card) lives on /today now. */
export function builderTopics(who: Who): TopicDef[] {
  return TOPICS_BY_WHO[who].filter((topic) => topic.template !== "daily");
}

export function findTopic(who: Who | undefined, topicId: string | undefined): TopicDef | undefined {
  if (!who || !topicId) return undefined;
  return TOPICS_BY_WHO[who].find((topic) => topic.id === topicId);
}

export function allowedWhens(topic: TopicDef | undefined): When[] {
  return topic?.whens ?? WHEN_OPTIONS.map((option) => option.value);
}

/** A typed part as the user typed it (capped), or undefined when there is nothing but spaces. */
function typedPart(value: unknown, max = CUSTOM_MAX): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.slice(0, max);
  return text.trim() ? text : undefined;
}

const DRAW_TEMPLATES: readonly DrawTemplateId[] = ["relationship-contact", "relationship", "work", "choice", "self-flow", "group", "deep-tarot"];

function sanitizeDraw(value: unknown): FlowDraw | undefined {
  if (!isRecord(value) || typeof value.drawToken !== "string" || !value.drawToken || value.drawToken.length > 4096) return undefined;
  const templateId = DRAW_TEMPLATES.find((t) => t === value.templateId);
  if (!templateId || !Array.isArray(value.cards) || value.cards.length === 0) return undefined;
  const cards: DrawnCardData[] = [];
  for (const card of value.cards) {
    if (!isRecord(card) || typeof card.position !== "string" || typeof card.cardId !== "string") return undefined;
    if (card.orientation !== "upright" && card.orientation !== "reversed") return undefined;
    cards.push({ position: card.position, cardId: card.cardId, orientation: card.orientation });
  }
  const chapterId = typeof value.chapterId === "string" ? value.chapterId : undefined;
  return { templateId, drawToken: value.drawToken, cards, ...(chapterId ? { chapterId } : {}) };
}

function knownCard(cardId: unknown): cardId is string {
  if (typeof cardId !== "string") return false;
  try {
    getCard(cardId);
    return true;
  } catch {
    return false;
  }
}

/** A kept card the deck knows, on a side that exists, with a worry only when it fits 무엇 직접 쓰기; none while carry is off. */
function sanitizeKeep(value: unknown): FlowKeep | undefined {
  if (!SITE.features.beyond.carry || !isRecord(value) || !knownCard(value.cardId)) return undefined;
  if (value.orientation !== "upright" && value.orientation !== "reversed") return undefined;
  const worry = typeof value.worry === "string" && value.worry.trim() && value.worry.length <= CUSTOM_MAX ? value.worry : undefined;
  return { cardId: value.cardId, orientation: value.orientation, ...(worry ? { worry } : {}) };
}

/** Own cards the deck knows, each once, by position; undefined for anything else, or while the feature is off. */
function sanitizeLaid(value: unknown): (LaidCard | null)[] | undefined {
  if (!Array.isArray(value) || value.length > 10) return undefined;
  const seen = new Set<string>();
  return value.map((card) => {
    if (!isRecord(card) || !knownCard(card.cardId) || seen.has(card.cardId)) return null;
    if (card.orientation !== "upright" && card.orientation !== "reversed") return null;
    seen.add(card.cardId);
    return { cardId: card.cardId, orientation: card.orientation };
  });
}

/** Keeps only values the catalog still knows, so stale or edited storage can never break a page. */
export function sanitizeFlow(value: unknown): FlowState {
  if (!isRecord(value)) return EMPTY_FLOW;
  const who = WHO_OPTIONS.find((option) => option.value === value.who)?.value;
  const whoText = who && who !== "me" ? typedPart(value.whoText, WHO_MAX) : undefined;
  // A typed 무엇 replaces the chip (and its situation chips); a typed 언제 replaces the time chip.
  const topicText = who ? typedPart(value.topicText) : undefined;
  const topic = topicText ? undefined : findTopic(who, typeof value.topicId === "string" ? value.topicId : undefined);
  const whenText = typedPart(value.whenText);
  // A `when` may be picked before the topic; once a topic is set it must allow it.
  const when = whenText ? undefined : allowedWhens(topic).find((w) => w === value.when);

  const conditions: Record<string, string> = {};
  const rawConditions = isRecord(value.conditions) ? value.conditions : {};
  for (const condition of topic?.conditions ?? []) {
    const chosen = rawConditions[condition.id];
    if (typeof chosen === "string" && condition.options.includes(chosen)) conditions[condition.id] = chosen;
  }

  const note = typeof value.note === "string" ? value.note.slice(0, NOTE_MAX) : "";
  const draw = sanitizeDraw(value.draw);
  const savedAt = typeof value.savedAt === "number" && Number.isFinite(value.savedAt) ? value.savedAt : undefined;
  const spread = value.spread === "deep" ? ("deep" as const) : undefined;
  const keep = sanitizeKeep(value.keep);
  const own = SITE.features.ownCards ? FRONT_DECKS.find((deck) => deck === value.own) : undefined;
  const laid = own ? sanitizeLaid(value.laid) : undefined;
  return {
    ...(who ? { who } : {}),
    ...(whoText ? { whoText } : {}),
    ...(topic ? { topicId: topic.id } : {}),
    ...(topicText ? { topicText } : {}),
    ...(when ? { when } : {}),
    ...(whenText ? { whenText } : {}),
    conditions,
    note,
    ...(draw ? { draw } : {}),
    ...(spread ? { spread } : {}),
    ...(keep ? { keep } : {}),
    ...(own ? { own } : {}),
    ...(laid ? { laid } : {}),
    ...(savedAt !== undefined ? { savedAt } : {}),
  };
}

export interface FlowSummary {
  question: string;
  template: DrawTemplateId;
  /** Only the conditions the user chose, in the topic's order. */
  conditions: Array<{ label: string; value: string }>;
  note: string;
  /** A typed 무엇: no situation chips, a topic-neutral note example. */
  custom: boolean;
  /** A typed 무엇 said rather than named (a wish, an exclamation): shown under the question, not in it. */
  quote?: string;
  /** The chip topic (absent for a typed 무엇). */
  topic?: TopicDef;
}

/** The question as built so far, or null until 누구 · 무엇 · 언제 are all given. */
export function summarizeFlow(flow: FlowState | null): FlowSummary | null {
  if (!flow?.who) return null;
  const custom = Boolean(flow.topicText);
  const topic = custom ? undefined : findTopic(flow.who, flow.topicId);
  if (!custom && (!topic || topic.template === "daily")) return null;
  const question = composeFlowQuestion({ who: flow.who, whoText: flow.whoText, topic, topicText: flow.topicText, when: flow.when, whenText: flow.whenText });
  if (!question) return null;
  return {
    question,
    template: topic ? (topic.template as DrawTemplateId) : CUSTOM_TEMPLATE[flow.who],
    conditions: (topic?.conditions ?? []).flatMap((condition) => {
      const value = flow.conditions[condition.id];
      return value ? [{ label: condition.label, value }] : [];
    }),
    note: flow.note,
    custom,
    ...(topic ? { topic } : {}),
    ...(custom && flowQuote({ topicText: flow.topicText }) ? { quote: flowQuote({ topicText: flow.topicText })! } : {}),
  };
}

/** Where the result screen sends a flow it cannot read yet: no question, or no draw for it. */
export function resultGate(flow: FlowState): "builder" | "draw" | "ready" {
  const summary = summarizeFlow(flow);
  if (!summary) return "builder";
  // Sessions from before the server dealt the cards have no draw: they restart the draw cleanly.
  if (!flow.draw || flow.draw.templateId !== summary.template) return "draw";
  return "ready";
}

/** The 켈틱 크로스 10장 result screen. */
export const DEEP_RESULT_PATH = "/premium/deep-tarot/result";

/** Where the ten-card result screen sends a flow it cannot read yet: no question, or no ten-card draw for it. */
export function deepResultGate(flow: FlowState): "builder" | "draw" | "ready" {
  if (!summarizeFlow(flow)) return "builder";
  return flow.draw?.templateId === "deep-tarot" ? "ready" : "draw";
}

/** Where the draw goes once the cards are face up, by the spread the flow stands on. */
export const spreadResultHref = (spread: "deep" | "standard") => (spread === "deep" ? DEEP_RESULT_PATH : "/tarot/result");

/** The `input` for /api/tarot/teaser and /api/tarot/reading (history is added by the caller). */
export function tarotInput(flow: FlowState, summary: FlowSummary): TarotInput {
  const topicText = cleanPart(flow.topicText);
  const whoText = cleanPart(flow.whoText);
  const whenText = cleanPart(flow.whenText);
  const note = flow.note.trim();
  return {
    topicId: summary.topic ? summary.topic.id : "custom",
    ...(flow.who ? { whoId: flow.who } : {}),
    ...(flow.when && !whenText ? { whenId: flow.when } : {}),
    question: summary.question.slice(0, 120),
    conditions: summary.conditions,
    ...(note ? { note } : {}),
    ...(summary.custom && topicText ? { topicText } : {}),
    ...(whoText ? { whoText } : {}),
    ...(whenText ? { whenText } : {}),
  };
}

/** The picture a reading of this flow describes: the own deck's, or the card design this device shows. */
export const flowDeck = (flow: FlowState | null): FrontDeck => flow?.own ?? deckPrefs().front;

export interface FlowFlags {
  /** Skip shuffle, reveal and generating delays (tests). */
  instant?: boolean;
}

/** Appends the allowed display flag to an app path. Nothing else ever goes into flow URLs. */
export function withFlags(path: string, flags: FlowFlags): string {
  if (!flags.instant) return path;
  return `${path}${path.includes("?") ? "&" : "?"}instant=1`;
}

// ---- sessionStorage-backed store ----

const listeners = new Set<() => void>();
/** Used only when sessionStorage is unavailable (private mode, blocked storage). */
let memoryRaw: string | null = null;
let cachedRaw: string | null | undefined;
let cachedFlow: FlowState = EMPTY_FLOW;

function readRaw(): string | null {
  if (memoryRaw !== null) return memoryRaw;
  try {
    return window.sessionStorage.getItem(FLOW_KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): FlowState {
  if (!raw) return EMPTY_FLOW;
  try {
    return sanitizeFlow(JSON.parse(raw));
  } catch {
    return EMPTY_FLOW;
  }
}

function getSnapshot(): FlowState {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedFlow = parse(raw);
  }
  return cachedFlow;
}

const getServerSnapshot = (): FlowState | null => null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function saveFlow(next: FlowState) {
  const raw = JSON.stringify({ ...sanitizeFlow(next), savedAt: Date.now() });
  try {
    window.sessionStorage.setItem(FLOW_KEY, raw);
    memoryRaw = null;
  } catch {
    memoryRaw = raw;
  }
  listeners.forEach((listener) => listener());
}

/** Forgets the question in progress (내 정보 → 기록 모두 지우기), with its login backup. */
export function clearFlow() {
  dropFlowBackup();
  saveFlow(EMPTY_FLOW);
}

// ---- the draw kept for a login that comes back in another tab (code review 2026-11-04 #9, 2026-11-05) ----

/**
 * The flow lives in this tab's sessionStorage, so a login that comes back in a new tab of the same browser would find no draw.
 * When the login button is pressed, the flow (question, draw token, cards) is copied to localStorage for an hour with a
 * one-time mark that the way back carries (?resume=). Only a result screen that came back from that login (login=ok and the
 * same mark) takes it back, once; any other look at it forgets it, so the next person on a shared device never sees it. It
 * never replaces a draw the tab holds; past its hour it is dropped when the app opens (pruneFlowBackup). A different browser
 * (an app's own browser → Safari or Chrome) does not share storage, so it cannot help there.
 * The key, the hour and the prune live in lib/flowBackupPrune.ts, which the English route tracker imports too.
 */
export { FLOW_LOGIN_BACKUP_KEY, dropFlowBackup, pruneFlowBackup };

/** A fresh one-time mark for one login trip (24 hex digits). */
export function newResumeNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function backupFlowForLogin(flow: FlowState, nonce: string, now = Date.now()) {
  if (!flow.draw) return;
  try {
    window.localStorage.setItem(FLOW_LOGIN_BACKUP_KEY, JSON.stringify({ flow: sanitizeFlow(flow), savedAt: now, nonce }));
  } catch {
    // storage blocked: the login comes back to this tab only
  }
}

/**
 * Takes the backup back into this tab when the login came back for it (`login` "ok", `resume` its mark), the tab has no draw
 * and the backup is under an hour old; true when it did. The backup is gone afterwards either way.
 */
export function restoreFlowAfterLogin({ login, resume }: { login: string | null; resume: string | null }, now = Date.now()): boolean {
  const found = readFlowBackup();
  if (!found) return false;
  dropFlowBackup();
  if (login !== "ok" || !resume || getSnapshot().draw) return false;
  if (!freshBackup(found.kept, now) || found.kept.nonce !== resume) return false;
  const flow = sanitizeFlow(found.kept.flow);
  if (resultGate(flow) !== "ready") return false;
  saveFlow(flow);
  return true;
}

/**
 * On entering the builder or the situation step: unless it was reached from inside the flow
 * (lib/freshStart.ts), or when the answers are 30 minutes old, start clean.
 */
export function freshFlowOnEntry(newQuestion: boolean, now = Date.now()) {
  if (readRaw() === null) return;
  if (newQuestion || isStale(getSnapshot().savedAt, now)) clearFlow();
}

/** 지금의 한 장, whose 이어 읽기 writes a flow with its card and opens the builder (spec 2026-11-26 beyond trend §3). */
export const NOW_PATH = "/now";

/**
 * Whether entering the builder or the situation step starts a new question: not on a move inside the flow, and not on
 * /now's 이어 읽기 move, which wrote the card it hands over (any other way from /now starts clean, as before).
 */
export function newQuestionOnEntry(inFlow: boolean, from: string | null, flow: FlowState): boolean {
  return !inFlow && !(from === NOW_PATH && flow.keep !== undefined);
}

/** The builder's and the situation step's entry rule (freshFlowOnEntry), before the first paint. */
export function useFreshFlowOnEntry() {
  useFlowVisit("tarot", (inFlow, from) => freshFlowOnEntry(newQuestionOnEntry(inFlow, from, getSnapshot())));
}

/** `flow` is null until the browser snapshot is read (server render and hydration). */
export function useFlowState(): {
  flow: FlowState | null;
  setFlow: (next: FlowState | ((prev: FlowState) => FlowState)) => void;
} {
  const flow = useSyncExternalStore<FlowState | null>(subscribe, getSnapshot, getServerSnapshot);
  const setFlow = useCallback((next: FlowState | ((prev: FlowState) => FlowState)) => {
    saveFlow(typeof next === "function" ? next(getSnapshot()) : next);
  }, []);
  return { flow, setFlow };
}
