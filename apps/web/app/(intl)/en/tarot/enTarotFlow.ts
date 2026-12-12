import { PREMIUM_TEMPLATES, TOPICS_BY_WHO, conditionText, getCard, topicQuestion, whenLabel, type TopicDef, type When, type Who } from "@starlog/core";
import { createSessionStore } from "@/lib/sessionStore";

/**
 * The English tarot flow's state (plan 2026-12-07 task 8.2), the English pages' own: the Korean lib/flowState.ts reaches
 * lib/premium through its spread gate (lib/i18n/enLinks.test.tsx) and carries Korean copy. Who, what and when from the
 * catalog (@starlog/core, its English words), the situation chips, the note, the cards the server dealt with their signed
 * token, and the reading once it opened. Kept in this tab's sessionStorage only, never in an address: it outlives the
 * checkout's round trip (the provider's page opens in this tab and comes back to /en/tarot/result?unlock=paid).
 */

export const FLOW_KEY = "starlog.en.tarot-flow";

export const WHO_IDS = ["me", "us", "work", "group"] as const satisfies readonly Who[];
export const WHEN_IDS = ["today", "week", "month", "year"] as const satisfies readonly When[];

/** The server's caps (lib/api/inputs.ts TarotInputBody): a chip the request could not carry is not offered. */
const CONDITION_LABEL_MAX = 30;
const CONDITION_VALUE_MAX = 40;
export const NOTE_MAX = 200;
const QUESTION_MAX = 120;

type Orientation = "upright" | "reversed";
export interface EnDrawn {
  /** the catalog's (Korean) position key; shown through positionLabel("en", …) */
  position: string;
  cardId: string;
  orientation: Orientation;
}
export interface EnDraw {
  templateId: string;
  drawToken: string;
  cards: EnDrawn[];
}

interface Section {
  heading: string;
  body: string;
}
/** The English tarot reading as /api/tarot/reading answers it (lib/ai/schemasIntl.ts TarotReadingIntlSchema). */
export interface EnTarotReading {
  verdict: string;
  cards: Array<{ position: string; cardId: string; heading: string; body: string }>;
  connection: Section;
  timing: Section;
  scenarios: { heading: string; items: Array<{ label: string; body: string }> };
  messages: { heading: string; items: string[]; hint: string };
  avoid: { heading: string; items: string[] };
  alternatives: Section;
  action: Section;
  observation: Section;
  /** questions the reading suggests asking next (the follow-up chips) */
  followUps?: string[];
}

export interface EnTarotFlow {
  who?: Who;
  topicId?: string;
  when?: When;
  /** condition id → the English option picked */
  conditions: Record<string, string>;
  note: string;
  draw?: EnDraw;
  opened?: EnOpened;
}

/**
 * The opened reading: whether it was written with care, its signed chapter as the last answer handed it (what the next
 * follow-up question asks with), when it opened (ms; the follow-ups close 7 days later, as the token does), the questions
 * asked with their answers, and how many are left.
 */
export interface EnOpened {
  reading: EnTarotReading;
  care: boolean;
  chapterToken: string;
  openedAt: number;
  turns: Array<{ question: string; answer: string }>;
  remaining: number;
  /** the account copy's id (the settlement's, lib/api/stream.ts): each follow-up answer is kept with it, as a Korean paid reading's is */
  readingId?: string;
}

/** An account reading's id (lib/api/inputs.ts FollowUpBody's readingId); anything else is not sent. */
export const READING_ID = /^[a-z0-9]{20}$/;
export const readingIdOf = (v: unknown): string | undefined => (typeof v === "string" && READING_ID.test(v) ? v : undefined);

export const EMPTY_FLOW: EnTarotFlow = { conditions: {}, note: "" };

/** The topics a three-card reading takes for `who` (no daily-card topic, no premium spread). */
export const topicsFor = (who: Who): TopicDef[] =>
  TOPICS_BY_WHO[who].filter((topic) => topic.template !== "daily" && !(PREMIUM_TEMPLATES as readonly string[]).includes(topic.template));

export const findTopic = (who: Who | undefined, topicId: string | undefined): TopicDef | undefined =>
  who && topicId ? topicsFor(who).find((topic) => topic.id === topicId) : undefined;

export const whensFor = (topic: TopicDef | undefined): readonly When[] => topic?.whens ?? WHEN_IDS;

/** The topic's situation chips in English, each option the request can carry. */
export function conditionsFor(who: Who, topic: TopicDef): Array<{ id: string; label: string; options: string[] }> {
  return topic.conditions.flatMap((condition) => {
    const { label, options } = conditionText("en", who, topic.id, condition);
    const fit = options.filter((option) => option.trim().length <= CONDITION_VALUE_MAX);
    return label.trim().length <= CONDITION_LABEL_MAX && fit.length ? [{ id: condition.id, label, options: fit }] : [];
  });
}

/** The catalog's English question once who, what and when are all picked, else null. */
export function questionOf(flow: EnTarotFlow | null | undefined): string | null {
  const topic = findTopic(flow?.who, flow?.topicId);
  if (!flow?.who || !topic || !flow.when || !whensFor(topic).includes(flow.when)) return null;
  return topicQuestion("en", flow.who, topic).replace("{when}", whenLabel("en", flow.when)).slice(0, QUESTION_MAX);
}

/** The spread the question is read with, once it is complete. */
export const templateOf = (flow: EnTarotFlow | null | undefined): string | null =>
  questionOf(flow) ? (findTopic(flow?.who, flow?.topicId)?.template ?? null) : null;

/** The draw, when it was dealt for the question's spread. */
export const drawFor = (flow: EnTarotFlow | null | undefined): EnDraw | null => {
  const template = templateOf(flow);
  return template && flow?.draw?.templateId === template ? flow.draw : null;
};

/** The `input` of POST /api/tarot/reading (the English body: the catalog topic, its chips and the note). */
export function requestInput(flow: EnTarotFlow) {
  const question = questionOf(flow);
  const topic = findTopic(flow.who, flow.topicId);
  if (!question || !topic || !flow.who || !flow.when) return null;
  const conditions = conditionsFor(flow.who, topic).flatMap((c) => {
    const value = flow.conditions[c.id];
    return value && c.options.includes(value) ? [{ label: c.label, value }] : [];
  });
  const note = flow.note.trim().slice(0, NOTE_MAX);
  return { topicId: topic.id, whoId: flow.who, whenId: flow.when, question, conditions, ...(note ? { note } : {}) };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isSection = (v: unknown): v is Section => isRecord(v) && isString(v.heading) && isString(v.body);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString);
const knownCard = (id: unknown): id is string => {
  if (!isString(id)) return false;
  try {
    getCard(id);
    return true;
  } catch {
    return false;
  }
};

/** The reading's shape, as the screen reads it; anything else is not shown (or kept). */
export function isEnTarotReading(v: unknown): v is EnTarotReading {
  return (
    isRecord(v) &&
    isString(v.verdict) &&
    Array.isArray(v.cards) &&
    v.cards.every((c) => isRecord(c) && isString(c.position) && knownCard(c.cardId) && isString(c.heading) && isString(c.body)) &&
    [v.connection, v.timing, v.alternatives, v.action, v.observation].every(isSection) &&
    isRecord(v.scenarios) &&
    isString(v.scenarios.heading) &&
    Array.isArray(v.scenarios.items) &&
    v.scenarios.items.every((i) => isRecord(i) && isString(i.label) && isString(i.body)) &&
    isRecord(v.messages) &&
    isString(v.messages.heading) &&
    strings(v.messages.items) &&
    isString(v.messages.hint) &&
    isRecord(v.avoid) &&
    isString(v.avoid.heading) &&
    strings(v.avoid.items)
  );
}

/** /api/tarot/reading's answer: the reading, its signed chapter, `care` when it was written with care, and the account copy's `readingId`. */
export const isOpenedAnswer = (v: unknown): v is { reading: EnTarotReading; chapterToken: string; care?: boolean; readingId?: unknown } =>
  isRecord(v) && isEnTarotReading(v.reading) && isString(v.chapterToken);

export function parseDraw(v: unknown): EnDraw | undefined {
  if (!isRecord(v) || !isString(v.templateId) || !isString(v.drawToken) || !Array.isArray(v.cards) || v.cards.length !== 3) return undefined;
  const cards = v.cards.flatMap((c): EnDrawn[] =>
    isRecord(c) && isString(c.position) && knownCard(c.cardId) && (c.orientation === "upright" || c.orientation === "reversed")
      ? [{ position: c.position, cardId: c.cardId, orientation: c.orientation }]
      : [],
  );
  return cards.length === 3 ? { templateId: v.templateId, drawToken: v.drawToken, cards } : undefined;
}

/** Keeps only what the catalog still knows, so stale or edited storage never breaks a page. */
export function parseFlow(v: unknown): EnTarotFlow | null {
  if (!isRecord(v)) return null;
  const who = WHO_IDS.find((id) => id === v.who);
  const topic = findTopic(who, isString(v.topicId) ? v.topicId : undefined);
  const when = WHEN_IDS.find((id) => id === v.when && whensFor(topic).includes(id));
  const conditions: Record<string, string> = {};
  const raw = isRecord(v.conditions) ? v.conditions : {};
  if (who && topic) {
    for (const c of conditionsFor(who, topic)) {
      const value = raw[c.id];
      if (isString(value) && c.options.includes(value)) conditions[c.id] = value;
    }
  }
  const draw = parseDraw(v.draw);
  const o = isRecord(v.opened) ? v.opened : null;
  const opened: EnOpened | undefined =
    o && isEnTarotReading(o.reading) && isString(o.chapterToken) && typeof o.openedAt === "number" && Number.isFinite(o.openedAt)
      ? {
          reading: o.reading,
          care: o.care === true,
          chapterToken: o.chapterToken,
          openedAt: o.openedAt,
          turns: Array.isArray(o.turns) ? o.turns.filter((t): t is { question: string; answer: string } => isRecord(t) && isString(t.question) && isString(t.answer)) : [],
          remaining: typeof o.remaining === "number" && Number.isFinite(o.remaining) ? Math.max(0, Math.floor(o.remaining)) : 0,
          ...(readingIdOf(o.readingId) ? { readingId: String(o.readingId) } : {}),
        }
      : undefined;
  return {
    ...(who ? { who } : {}),
    ...(topic ? { topicId: topic.id } : {}),
    ...(when ? { when } : {}),
    conditions,
    note: isString(v.note) ? v.note.slice(0, NOTE_MAX) : "",
    ...(draw ? { draw } : {}),
    ...(draw && opened ? { opened } : {}),
  };
}

const store = createSessionStore<EnTarotFlow>(FLOW_KEY, parseFlow);

/** The saved flow: `undefined` while hydrating, then the flow (EMPTY_FLOW when nothing is saved). */
export function useEnTarotFlow(): EnTarotFlow | undefined {
  const value = store.useValue();
  return value === undefined ? undefined : (value ?? EMPTY_FLOW);
}

/** Changes the saved flow; every mounted screen updates at once. */
export function updateFlow(change: (prev: EnTarotFlow) => EnTarotFlow): void {
  store.save(change(store.read() ?? EMPTY_FLOW));
}
