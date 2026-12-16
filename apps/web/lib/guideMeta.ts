/**
 * The light half of the guide: types, categories, labels and paths, no article data. UI that only
 * links to the guide imports this; lib/guide.ts holds the articles and re-exports all of it. A client
 * component that reached lib/guide.ts would ship every article body to the browser
 * (guide.client.test.ts).
 */

import type { BRANCHES_KO, STEMS_KO, TemplateId } from "@starlog/core";

export type GuideCategory = "tarot" | "saju";

export const GUIDE_CATEGORY_LABEL: Record<GuideCategory, string> = { tarot: "타로", saju: "사주" };

/**
 * The guide index is one tab per category, in this order, each a static route `/guide/<category>`.
 * A static segment wins over `/guide/[slug]`, so no article slug may equal a category.
 */
export const GUIDE_CATEGORIES: readonly GuideCategory[] = ["tarot", "saju"];

/** A bar chart's number: grouped thousands, one decimal at most; "ko-KR" unless an English page asks (en-US). */
export function chartNumber(n: number, locale: "ko" | "en" = "ko"): string {
  const tag = locale === "en" ? "en-US" : "ko-KR";
  return Number.isInteger(n) ? n.toLocaleString(tag) : n.toLocaleString(tag, { maximumFractionDigits: 1 });
}

/** The English units the guide's charts count in, singular then plural. Any other unit (ms, Mbps, bus…) is written as given. */
const EN_UNITS: ReadonlyArray<readonly [string, string]> = [
  ["day", "days"],
  ["character", "characters"],
  ["card", "cards"],
  ["year", "years"],
  ["pillar", "pillars"],
  ["article", "articles"],
];

/**
 * What follows a bar chart's number: the unit as written in Korean ("36일", attached), and in English a Latin-letter unit set
 * off by a space, in the form the value takes: "1 day", "2 days", "0 days" (a known unit, in either form as the data gives it).
 * A unit that already begins with a space, or any other script, or one not in the list, is as written.
 */
export function chartUnitText(value: number, unit: string, locale: "ko" | "en" = "ko"): string {
  if (locale === "ko" || !/^[A-Za-z]/.test(unit)) return unit;
  const forms = EN_UNITS.find((pair) => pair.includes(unit));
  return ` ${forms ? forms[value === 1 ? 0 : 1] : unit}`;
}

export const guideIndexPath = (category: GuideCategory): string => `/guide/${category}`;

/**
 * 가이드 소개와 편집 원칙 (app/guide/about): who makes the guide, how an article is written and checked, how to
 * report an error. A static route next to [slug], so no article slug may be "about" either.
 */
export const GUIDE_ABOUT_PATH = "/guide/about";

/** The three-card spreads of the app (TEMPLATES in @starlog/core) a three-card diagram can label. */
export type GuideThreeCardSpread = Exclude<TemplateId, "daily" | "deep-tarot" | "match">;

/** A stem or branch as the guide writes it, in hangul ("갑", "자"). */
export type GuideStemKo = (typeof STEMS_KO)[number];
export type GuideBranchKo = (typeof BRANCHES_KO)[number];

/**
 * A made-up birth for a saju diagram (always drawn as "가상의 예시"): solar date, wall clock in Seoul, `hour: null` when the
 * time is unknown. The chart is computed by the app's engine; gender only sets the 대운 direction, which no diagram shows.
 */
export interface GuideExampleBirth {
  year: number;
  month: number;
  day: number;
  hour: number | null;
  minute?: number;
}

/**
 * The saju diagrams (app/guide/GuideSajuDiagram.tsx). Stems and branches are written in hangul ("갑", "자"); every value
 * drawn comes from @starlog/core, never from the article.
 */
export type GuideSajuDiagramBlock =
  /** 천간 열 글자: 오행 columns, 양 over 음. */
  | { kind: "diagram"; name: "stems"; caption?: string }
  /** 지지 열두 글자 around a clock with the 띠 and the 시진; `highlight` is one branch. */
  | { kind: "diagram"; name: "branches-clock"; highlight?: GuideBranchKo; caption?: string }
  /** 오행 wheel for a day master: which 십신 group each element is to it. */
  | { kind: "diagram"; name: "element-wheel"; stem: GuideStemKo; caption?: string }
  /** The four pillars of an example birth with their 십신; `mark: "day"` points out the 일간. */
  | { kind: "diagram"; name: "pillars"; birth: GuideExampleBirth; mark?: "day"; caption?: string }
  /** Which birth detail sets which part of the chart. */
  | { kind: "diagram"; name: "birth-info"; caption?: string }
  /** The twelve 절 (month openers) of a year with their 절입 times (KST) and the month branch each opens. */
  | { kind: "diagram"; name: "jeolgi"; year: number; caption?: string }
  /** The 육합 and 충 pairs of the twelve branches; `highlight` keeps one branch and its partners in full colour. */
  | { kind: "diagram"; name: "branch-relations"; show: "both" | "combine" | "clash"; highlight?: GuideBranchKo; caption?: string }
  /** 12운성 of a stem around the branch ring. */
  | { kind: "diagram"; name: "twelve-stages"; stem: GuideStemKo; caption?: string }
  /** The five elements counted over an example birth's visible stems and branches. */
  | { kind: "diagram"; name: "element-balance"; birth: GuideExampleBirth; caption?: string }
  /** The engine's first four 대운 of a made-up birth (exampleChart, read as a woman's chart), with the age each begins. */
  | { kind: "diagram"; name: "luck"; birth: GuideExampleBirth; caption?: string };

/** Callout tones: 도움말, 참고, 주의. */
export type GuideCalloutTone = "tip" | "note" | "caution";

/**
 * One rich block after a section's body paragraph. Every text is a plain string (no markup), so the
 * page, llms-full, the FAQ answers and the translations read the same words.
 */
export type GuideBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[]; ordered?: boolean }
  /** Rows have one cell per head cell; the first cell of a row is its header (th scope="row"). */
  | { kind: "table"; caption: string; head: readonly string[]; rows: ReadonlyArray<readonly string[]> }
  /** A static image under apps/web/public, with its real pixel size (no layout shift). */
  | { kind: "figure"; src: string; alt: string; width: number; height: number; caption?: string }
  | { kind: "callout"; tone: GuideCalloutTone; title: string; text: string }
  | { kind: "steps"; items: ReadonlyArray<{ title: string; text: string }> }
  /** 2-5 card ids (content/kb/cards), shown small with their names. */
  | { kind: "cardRow"; cards: readonly string[]; caption?: string }
  /** A whole suit at a glance: 6-14 card ids, small scans that wrap, with their names. */
  | { kind: "cardGrid"; cards: readonly string[]; caption?: string }
  | { kind: "diagram"; name: "five-elements" | "celtic-cross"; caption?: string }
  | { kind: "diagram"; name: "three-card"; spread: GuideThreeCardSpread; caption?: string }
  | GuideSajuDiagramBlock
  /**
   * A data chart from the article's own numbers (app/guide/GuideChart.tsx): bars of non-negative values with a unit, or
   * spans of years on lanes. A table with the same numbers stands next to it.
   */
  | { kind: "chart"; chart: "bar"; caption: string; unit: string; rows: ReadonlyArray<{ label: string; value: number }> }
  | { kind: "chart"; chart: "timeline"; caption: string; from: number; to: number; lanes: ReadonlyArray<{ label: string; spans: ReadonlyArray<readonly [number, number]> }> };

export interface GuideSection {
  heading: string;
  /** The first paragraph, in 해요체; blocks follow it. A section without blocks is this paragraph alone. */
  body: string;
  blocks?: readonly GuideBlock[];
}

export interface GuideArticle {
  slug: string;
  title: string;
  category: GuideCategory;
  /** Meta description and the one-line teaser on the guide index. */
  description: string;
  /** Card shown with a card article. */
  cardId?: string;
  sections: GuideSection[];
  /** Slugs listed under "같이 읽어 볼 글" on the article page, in this order. */
  related?: readonly string[];
  /**
   * 요약: 2-3 sentences that answer the title's question, shown first on the page (search snippets
   * and AI answers quote it). Filled from lib/guide-articles/answers.ts.
   */
  summary?: string;
  /** 한눈에 보기: three short points under the 요약, restating the article. */
  keyPoints?: readonly string[];
  /** First published and last content change, YYYY-MM-DD (lib/guide-articles/answers.ts). */
  published?: string;
  updated?: string;
  /**
   * The day an article dated ahead comes out, YYYY-MM-DD, from 00:00 Korean time (guidePublished). Until then it is in
   * no list, not in the sitemap and its address is a 404. Articles released one by one carry it (2026-11-10: about two a
   * week instead of a batch); `published` and `updated` are the same day.
   */
  publishAt?: string;
  /** 만든 방법 of its own (lib/guideMadeHow.ts writes the others'): the byline's short line and the 이 글에 대해 sentence. */
  madeHow?: { short: string; long: string };
}

/** A timeline span's years as words: "1948" when it starts and ends in one year, else "1912–1954". */
export const spanLabel = ([from, to]: readonly [number, number]): string =>
  Math.floor(from) === Math.floor(to) ? `${Math.floor(from)}` : `${Math.floor(from)}–${Math.floor(to)}`;

/** 00:00 Korean time (UTC+9, no daylight saving since 1988) of a YYYY-MM-DD day, in epoch milliseconds. */
export const publishInstant = (day: string): number => Date.parse(`${day}T00:00:00+09:00`);

/** The article is out at `now`: it has no publishAt, or that day has begun in Korea. */
export const guidePublished = (article: Pick<GuideArticle, "publishAt">, now: number = Date.now()): boolean =>
  !article.publishAt || now >= publishInstant(article.publishAt);

/**
 * 마지막 검토: the article's last content change (`updated`, made when it was checked against its sources again), or
 * its first publication when it has none. The byline, the trust box, the Article JSON-LD's dateModified, the
 * sitemap and the hub's recently checked list all read this one date.
 */
export const lastReviewed = (article: Pick<GuideArticle, "published" | "updated">): string | undefined => article.updated ?? article.published;
