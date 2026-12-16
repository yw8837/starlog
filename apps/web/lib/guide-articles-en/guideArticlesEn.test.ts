import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CARDS,
  HIDDEN_STEMS,
  STEMS,
  STEM_ELEMENTS,
  branchRelations,
  computeChart,
  ganzhiOfYear,
  relationsWithin,
  sajuGlossary,
  solarTermsOfYear,
  stemRelations,
  type SajuChart,
} from "@starlog/core";
import type { GuideArticle, GuideBlock } from "../guideMeta";
import { BIRTH_CARDS, birthCardNumber, pairCardOf } from "../birthCard";
import { inScope } from "../i18n/scope";
import { GUIDE_ARTICLES_EN } from "./index";
import {
  BIRTH_CARD_2027,
  BIRTH_CARD_EXAMPLE,
  BRANCH_EN,
  DAY_MASTERS,
  DAY_STEM_2027,
  ELEMENT_EN,
  EXAMPLE_2_BIRTH,
  EXAMPLE_2_CHART,
  EXAMPLE_BIRTH,
  EXAMPLE_CHART,
  EXAMPLE_NO_TIME_ELEMENTS,
  GOAT_YEARS,
  JAN_1_2027_DAY_STEM,
  MAJOR_NAMES_EN,
  MISSING_2027,
  PAIR_BIRTHS,
  PAIR_CARDS,
  PAIR_CHARTS,
  PAIR_RELATIONS,
  RELATION_EN,
  TEN_GOD_EN,
  YEAR_2027,
  type ElementKey,
  type PillarRow,
} from "./computed";
import { MEANING_TABLE_ROWS, REVERSED_ROWS, YES_NO_TABLE_ROWS } from "./tarot";

/**
 * The English guide, batch 1: the plan's 12 slugs and titles, length limits, every engine value recomputed, the style and
 * safety scans (content/i18n/style/en.md), a tool link on every page, "fictional" next to every example birth, and the
 * 1909 card misdescriptions kept out of the tarot pages.
 */

const SEOUL = { name: "서울", longitude: 126.978 };
const chartAt = (b: { year: number; month: number; day: number; hour: number | null; minute?: number }): SajuChart =>
  computeChart({ calendar: "solar", year: b.year, month: b.month, day: b.day, time: b.hour === null ? null : { hour: b.hour, minute: b.minute ?? 0 }, gender: "female", place: SEOUL });
const kst = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
const utc = (iso: string) => new Date(Date.parse(iso)).toISOString().slice(0, 16).replace("T", " ");
const KEYS = ["year", "month", "day", "hour"] as const;
const pillarRows = (c: SajuChart): PillarRow[] =>
  KEYS.flatMap((k) => {
    const p = c.pillars[k];
    return p ? [{ pillar: k, stem: p.stem, branch: p.branch, stemGod: p.stemGod, branchGod: p.branchGod }] : [];
  });
const daysOf2027 = (): Array<{ year: number; month: number; day: number }> => {
  const out = [];
  for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 86_400_000) {
    const d = new Date(t);
    out.push({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
  }
  return out;
};

// ---- text helpers (no value import from the Korean guide modules) ----

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const plain = (text: string) => text.replace(LINK, "$1");
const blockUnits = (b: GuideBlock): string[] => {
  switch (b.kind) {
    case "p":
      return [b.text];
    case "list":
      return [...b.items];
    case "table":
      return [[b.caption, b.head.join(" | "), ...b.rows.map((r) => r.join(" | "))].join("\n")];
    case "callout":
      return [b.title, b.text];
    case "steps":
      return b.items.map((i) => `${i.title}. ${i.text}`);
    case "chart":
      return [[b.caption, ...(b.chart === "bar" ? b.rows.map((r) => r.label) : [])].join("\n")];
    default:
      return "caption" in b && b.caption ? [b.caption] : [];
  }
};
/** Every reader-visible text of an article, link addresses removed. */
const units = (a: GuideArticle): string[] =>
  [a.title, a.description, a.summary ?? "", ...(a.keyPoints ?? []), a.madeHow?.short ?? "", a.madeHow?.long ?? "", ...a.sections.flatMap((s) => [s.heading, s.body, ...(s.blocks ?? []).flatMap(blockUnits)])].map(plain);
const textOf = (a: GuideArticle) => units(a).join("\n");
const raw = (a: GuideArticle) => JSON.stringify(a);
const bySlug = (slug: string): GuideArticle => {
  const article = GUIDE_ARTICLES_EN.find((a) => a.slug === slug);
  if (!article) throw new Error(`no article ${slug}`);
  return article;
};

const PLAN: ReadonlyArray<readonly [string, string]> = [
  ["tarot-birth-card-calculator", "Tarot Birth Card Calculator: How the Math Works"],
  ["tarot-birth-card-meanings", "Tarot Birth Card Meanings for All 22 Major Arcana"],
  ["yes-or-no-tarot-one-card", "Yes or No Tarot: A Careful Way to Read One Card"],
  ["how-to-read-a-tarot-card", "How to Read a Tarot Card: Four Steps for Beginners"],
  ["reversed-tarot-cards", "Reversed Tarot Cards: Do They Mean Something Bad?"],
  ["the-tower-tarot-card-meaning", "The Tower Tarot Card Meaning: What the Picture Shows"],
  ["four-pillars-of-destiny-bazi-saju", "Four Pillars of Destiny: BaZi and Saju Explained"],
  ["day-master-bazi", "Day Master in BaZi: The 10 Types and How to Find Yours"],
  ["how-to-read-a-bazi-chart", "How to Read a BaZi Chart: A Worked Example"],
  ["five-elements-in-bazi", "Five Elements in a BaZi Chart: Reading the Balance"],
  ["chinese-zodiac-2027-fire-goat", "Chinese Zodiac 2027: Fire Goat Year Dates and Meaning"],
  ["bazi-compatibility", "BaZi Compatibility: What Two Charts Can Show You"],
];

describe("the batch", () => {
  it("has the plan's 12 articles, unique slugs, in order", () => {
    expect(GUIDE_ARTICLES_EN.map((a) => a.slug)).toEqual(PLAN.map(([slug]) => slug));
    expect(new Set(GUIDE_ARTICLES_EN.map((a) => a.slug)).size).toBe(12);
  });

  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: title ≤60 as planned, description ≤155, 4-7 sections, summary and three key points", (slug, a) => {
    expect(a.title).toBe(PLAN.find(([s]) => s === slug)?.[1]);
    expect(a.title.length).toBeLessThanOrEqual(60);
    expect(a.description.length).toBeLessThanOrEqual(155);
    expect(a.sections.length).toBeGreaterThanOrEqual(4);
    expect(a.sections.length).toBeLessThanOrEqual(7);
    expect(a.summary?.length ?? 0).toBeGreaterThan(100);
    expect(a.keyPoints).toHaveLength(3);
  });

  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: its own English madeHow, saying AI tools, naming no model or vendor", (_slug, a) => {
    expect(a.madeHow?.short).toMatch(/AI tools/);
    expect(a.madeHow?.long).toMatch(/drafted with AI tools/);
    expect(`${a.madeHow?.short} ${a.madeHow?.long}`).not.toMatch(/claude|anthropic|openai|chatgpt|\bgpt|gemini|llama|mistral|copilot/i);
  });

  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: related names only articles of this batch", (slug, a) => {
    for (const other of a.related ?? []) {
      expect(other).not.toBe(slug);
      expect(GUIDE_ARTICLES_EN.some((b) => b.slug === other), other).toBe(true);
    }
  });

  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: no diagram or cardRow blocks (their labels are Korean), no in-text /guide/ links", (_slug, a) => {
    const kinds = a.sections.flatMap((s) => (s.blocks ?? []).map((b) => b.kind));
    expect(kinds).not.toContain("diagram");
    expect(kinds).not.toContain("cardRow");
    expect(kinds).not.toContain("cardGrid");
    expect(raw(a)).not.toMatch(/\]\(\/guide\//);
  });

  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: links one of the free tools by its English path; every other link is /en/ or a source site", (_slug, a) => {
    expect(raw(a)).toMatch(/\]\(\/en\/(now|birth-card|saju\/new|saju\/grade)\)/);
    expect(raw(a)).not.toMatch(/yeolmaeapps\.kr/);
    const urls = [...raw(a).matchAll(LINK)].map((m) => m[2] as string);
    for (const url of urls) {
      expect(url, url).not.toContain("yeolmaeapps.kr");
      if (/^https:\/\/(en\.wikisource\.org|astro\.kasi\.re\.kr)\//.test(url)) continue;
      expect(url, url).toMatch(/^\/en\/[a-z0-9-]+(\/[a-z0-9-]+)*$/);
      expect(inScope("en", url.slice(3)), url).toBe(true);
    }
  });
});

// ---- style and safety ----

const BANNED: ReadonlyArray<readonly [string, RegExp]> = [
  ["will", /\bwill\b/i],
  ["won't", /\bwon't\b/i],
  ["'ll", /\b\w+'ll\b/i],
  ["destined", /\bdestined\b/i],
  ["fate", /\bfate\b/i],
  ["guaranteed", /\bguarantee/i],
  ["definitely", /\bdefinitely\b/i],
  ["100%", /100%/],
  ["beta", /\bbeta\b/i],
  ["em dash", /—/],
  ["bold", /\*\*/],
  ["stock words", /\b(delve|tapestry|embark|journey|navigate|unlock|unleash|testament|realm|beacon|transformative|profound)\b/i],
  ["stock openers", /(^|[.!?]\s+)(In conclusion|Ultimately|Overall|In summary|Remember),/],
  ["card or universe as speaker", /the card tells you|the universe wants/i],
];

describe("style and safety scans", () => {
  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: no banned word", (_slug, a) => {
    const text = textOf(a);
    for (const [name, pattern] of BANNED) expect(text.match(pattern)?.[0], name).toBeUndefined();
    // "destiny" only inside the planned name "Four Pillars of Destiny".
    expect(text.replace(/Four Pillars of Destiny/g, "")).not.toMatch(/\bdestiny\b/i);
  });

  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: never guesses the reader's or anyone else's gender or feelings", (_slug, a) => {
    const text = textOf(a);
    expect(text).not.toMatch(/\bhe or she\b|\bshe or he\b|\bhe\/she\b|\bs\/he\b/i);
    expect(text).not.toMatch(/\b(he|she)\s+(loves|likes|misses|wants|feels|thinks|is thinking|is going to|cares)\b/i);
    expect(text).not.toMatch(/\byour (boyfriend|girlfriend|husband|wife)\b/i);
    expect(text).not.toMatch(/\byou are going to\b|\byou'?re going to\b/i);
    // Saju pages talk about people, never card figures: no gendered pronoun at all.
    if (a.category === "saju") expect(text.match(/\b(he|she|him|her|his|hers|himself|herself)\b/i)?.[0]).toBeUndefined();
  });

  it.each(GUIDE_ARTICLES_EN.map((a) => [a.slug, a] as const))("%s: says 'fictional' next to every example birth", (_slug, a) => {
    const DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, (19|20)\d\d\b/;
    const BIRTH = /\b(born|birth|birthday|births)\b/i;
    for (const unit of units(a)) {
      const pieces = unit.includes("\n") ? [unit] : unit.split(/(?<=[.!?])\s+/);
      for (const piece of pieces) if (DATE.test(piece) && BIRTH.test(piece)) expect(piece, piece).toMatch(/fictional/i);
    }
  });

  it("labels the worked examples as fictional where the plan asks for them", () => {
    for (const slug of ["tarot-birth-card-calculator", "four-pillars-of-destiny-bazi-saju", "how-to-read-a-bazi-chart", "five-elements-in-bazi", "bazi-compatibility", "day-master-bazi", "chinese-zodiac-2027-fire-goat"]) {
      expect(textOf(bySlug(slug)), slug).toMatch(/fictional/i);
    }
  });

  it("names no score, ranking or verdict for compatibility", () => {
    const text = textOf(bySlug("bazi-compatibility"));
    expect(text).toMatch(/no score/i);
    expect(text).not.toMatch(/\b\d+\s*(%|points?|out of)\b/i);
  });
});

// ---- tarot: engine values, card facts, the app's own lines ----

const kbEn = (id: string) => JSON.parse(readFileSync(new URL(`../../../../content/kb/i18n/en/${id}.json`, import.meta.url), "utf8")) as {
  misdescriptions: Array<{ wrong: string; regex: string }>;
  reversedGloss: Record<string, string>;
};
const MAJOR_IDS = CARDS.filter((c) => c.arcana === "major").map((c) => c.id);
const misdescribed = (cardNumber: number, text: string) =>
  kbEn(MAJOR_IDS[cardNumber] as string).misdescriptions.filter((m) => new RegExp(m.regex, "i").test(text)).map((m) => m.wrong);

describe("tarot articles", () => {
  it("name the 22 major arcana as the deck does", () => {
    expect(MAJOR_NAMES_EN).toEqual(CARDS.filter((c) => c.arcana === "major").map((c) => c.names.en));
  });

  it("show the birth card of every day of 2027 as the app computes it", () => {
    const counts = new Map<number, number>();
    for (const d of daysOf2027()) {
      const n = birthCardNumber(d.year, d.month, d.day);
      counts.set(n, (counts.get(n) ?? 0) + 1);
    }
    expect(BIRTH_CARD_2027).toEqual([...counts.entries()].sort((a, b) => a[0] - b[0]));
    expect(BIRTH_CARD_2027.reduce((sum, [, n]) => sum + n, 0)).toBe(365);
    const a = bySlug("tarot-birth-card-calculator");
    expect(a.summary).toContain(`${BIRTH_CARD_2027.length} different cards`);
    const fool = BIRTH_CARD_2027.find(([c]) => c === 0)?.[1];
    expect(BIRTH_CARD_2027.find(([c]) => c === 21)?.[1]).toBe(fool);
    expect(a.summary).toContain(`${fool} days each`);
    for (const missing of [1, 2, 12]) expect(BIRTH_CARD_2027.some(([c]) => c === missing)).toBe(false);
  });

  it("show the worked example and the pair cards as the app computes them", () => {
    expect(birthCardNumber(BIRTH_CARD_EXAMPLE.year, BIRTH_CARD_EXAMPLE.month, BIRTH_CARD_EXAMPLE.day)).toBe(BIRTH_CARD_EXAMPLE.card);
    expect(textOf(bySlug("tarot-birth-card-calculator"))).toContain("1 + 9 + 9 + 0 + 0 + 5 + 1 + 5 = 30");
    expect(PAIR_CARDS).toEqual(BIRTH_CARDS.flatMap((c) => {
      const pair = pairCardOf(c);
      return pair ? [[c.number, pair.number] as const] : [];
    }));
  });

  it("quote the app's birth card question for each card word for word", () => {
    const lines = JSON.parse(readFileSync(new URL("../../../../content/i18n/en/birthCards.json", import.meta.url), "utf8")) as Record<string, { asks: string }>;
    expect(MEANING_TABLE_ROWS.map(([n]) => n)).toEqual(MAJOR_NAMES_EN.map((_, n) => n));
    for (const [n, , asks] of MEANING_TABLE_ROWS) expect(asks, String(n)).toBe(lines[BIRTH_CARDS[n]?.slug ?? ""]?.asks);
  });

  it("keep each card's recorded misdescriptions out of the table rows that name it", () => {
    for (const [n, picture] of MEANING_TABLE_ROWS) expect(misdescribed(n, picture), MAJOR_NAMES_EN[n]).toEqual([]);
    for (const [n, lean, why] of YES_NO_TABLE_ROWS) expect(misdescribed(n, `${lean} ${why}`), MAJOR_NAMES_EN[n]).toEqual([]);
  });

  it("keep The Tower's recorded misdescriptions off the whole Tower page", () => {
    expect(misdescribed(16, textOf(bySlug("the-tower-tarot-card-meaning")))).toEqual([]);
  });

  it("quote the knowledge base's reversed readings word for word", () => {
    for (const [n, mode, gloss] of REVERSED_ROWS) expect(kbEn(MAJOR_IDS[n] as string).reversedGloss[mode], `${n} ${mode}`).toBe(gloss);
    const tower = kbEn("major-16-tower").reversedGloss;
    const page = textOf(bySlug("the-tower-tarot-card-meaning"));
    for (const gloss of Object.values(tower)) expect(page.toLowerCase()).toContain(gloss.replace(/\.$/, "").toLowerCase());
  });
});

// ---- saju: every chart and count recomputed ----

const glossary = sajuGlossary("en");

describe("saju articles", () => {
  it("use the engine's English names for stems, branches, elements and Ten Gods", () => {
    expect(DAY_MASTERS).toEqual(STEMS.map((s, i) => [s, glossary.stems[s], STEM_ELEMENTS[i]]));
    expect(BRANCH_EN).toEqual(glossary.branches);
    expect(ELEMENT_EN).toEqual(glossary.elements);
    for (const [key, term] of Object.entries(glossary.tenGods)) expect(TEN_GOD_EN[key], key).toContain(`(${term},`);
  });

  it("show the fictional 1990-05-15 12:00 Seoul chart as the engine builds it", () => {
    const c = chartAt(EXAMPLE_BIRTH);
    expect(EXAMPLE_CHART.pillars).toEqual(pillarRows(c));
    expect(EXAMPLE_CHART.dayMaster).toBe(c.dayMaster.stem);
    expect(EXAMPLE_CHART.elements).toEqual(c.elements);
    expect(EXAMPLE_CHART.correctedLocalTime).toBe(c.correctedLocalTime);
    expect(EXAMPLE_CHART.monthStartTermKST).toBe(kst(c.monthStartTerm?.instantUTC ?? ""));
    expect(c.monthStartTerm?.hanja).toBe("立夏");
    const rel = relationsWithin(KEYS.map((k) => ({ glyph: c.pillars[k]!.stem, at: k })), KEYS.map((k) => ({ glyph: c.pillars[k]!.branch, at: k })));
    expect(EXAMPLE_CHART.relations).toEqual(rel.map((r) => [r.type, ...r.members]));
    for (const slug of ["four-pillars-of-destiny-bazi-saju", "how-to-read-a-bazi-chart"]) expect(textOf(bySlug(slug)), slug).toContain(c.correctedLocalTime ?? "");
    expect(textOf(bySlug("four-pillars-of-destiny-bazi-saju"))).toContain("Fire 3, Metal 3, Earth 1, Water 1 and Wood 0");
  });

  it("show the hour-unknown count and the second fictional chart as the engine builds them", () => {
    expect(EXAMPLE_NO_TIME_ELEMENTS).toEqual(chartAt({ ...EXAMPLE_BIRTH, hour: null }).elements);
    const c2 = chartAt(EXAMPLE_2_BIRTH);
    expect(EXAMPLE_2_CHART.pillars).toEqual(pillarRows(c2));
    expect(EXAMPLE_2_CHART.elements).toEqual(c2.elements);
    const gz = pillarRows(c2).map((p) => p.stem + p.branch);
    expect(textOf(bySlug("five-elements-in-bazi"))).toContain(`${gz.slice(0, 3).join(", ")} and ${gz[3]}`);
  });

  it("state the hidden stems of 辰 and 未 as the engine holds them", () => {
    expect(HIDDEN_STEMS["辰"].map((h) => h.stem)).toEqual(["乙", "癸", "戊"]);
    expect(HIDDEN_STEMS["未"].map((h) => h.stem)).toEqual(["丁", "乙", "己"]);
    expect(HIDDEN_STEMS["未"].find((h) => h.role === "본기")?.stem).toBe("己");
  });

  it("count the Day Masters and the missing elements over the 365 noon charts of 2027", () => {
    const stems = new Map<string, number>();
    const missing: Record<ElementKey, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
    let any = 0;
    for (const d of daysOf2027()) {
      const c = chartAt({ ...d, hour: 12 });
      stems.set(c.dayMaster.stem, (stems.get(c.dayMaster.stem) ?? 0) + 1);
      const gone = (Object.keys(c.elements) as ElementKey[]).filter((e) => c.elements[e] === 0);
      if (gone.length) any++;
      for (const e of gone) missing[e]++;
    }
    expect(DAY_STEM_2027).toEqual(STEMS.map((s) => [s, stems.get(s) ?? 0]));
    expect(JAN_1_2027_DAY_STEM).toBe(chartAt({ year: 2027, month: 1, day: 1, hour: 12 }).dayMaster.stem);
    expect(MISSING_2027).toEqual({ days: 365, any, by: missing });
    expect(textOf(bySlug("five-elements-in-bazi"))).toContain(`${any} of the 365 noon charts`);
    expect(textOf(bySlug("day-master-bazi"))).toContain("36 or 37 days");
  });

  it("date 2027 as the engine and KASI do", () => {
    const lichun = solarTermsOfYear(2027)[2]!;
    expect(lichun.hanja).toBe("立春");
    expect(YEAR_2027.ganzhi).toBe(ganzhiOfYear(2027));
    expect(YEAR_2027.lichunKST).toBe(kst(lichun.instantUTC));
    expect(YEAR_2027.lichunUTC).toBe(utc(lichun.instantUTC));
    // KASI 2027 calendar data (astro.kasi.re.kr, read 2026-12-15): 입춘 2월 4일 10:46, 음력 1월 1일 = 양력 2월 7일.
    expect(YEAR_2027.lichunKST).toBe("2027-02-04 10:46");
    expect(YEAR_2027.lunarNewYear).toBe(
      computeChart({ calendar: "lunar", year: 2027, month: 1, day: 1, isLeapMonth: false, time: null, gender: "female", place: SEOUL }).solarDate,
    );
    expect(YEAR_2027.lunarNewYear).toBe("2027-02-07");
    const yp = (h: number, m: number, month = 2, day = 4) => {
      const p = chartAt({ year: 2027, month, day, hour: h, minute: m }).pillars.year;
      return p.stem + p.branch;
    };
    expect(YEAR_2027.before).toBe(yp(10, 0));
    expect(YEAR_2027.after).toBe(yp(11, 30));
    expect(YEAR_2027.january).toBe(yp(12, 0, 1, 20));
    expect(GOAT_YEARS).toEqual([1967, 1979, 1991, 2003, 2015, 2027].map((y) => [y, ganzhiOfYear(y), kst(solarTermsOfYear(y)[2]!.instantUTC)]));
    // New York, UTC-5 in February.
    expect(new Date(Date.parse(lichun.instantUTC) - 5 * 3_600_000).toISOString().slice(0, 16)).toBe("2027-02-03T20:46");
    const page = textOf(bySlug("chinese-zodiac-2027-fire-goat"));
    expect(page).toContain("8:46 p.m. on February 3");
    expect(page).toContain("February 4, 2027, 10:46");
    expect(page).toContain("February 7, 2027");
    // China's date is not stated, only that it can fall a day earlier.
    expect(page).toContain("can fall a day earlier");
  });

  it("show the fictional pair and every relation between their charts as the engine finds them", () => {
    const a = chartAt(PAIR_BIRTHS.a);
    const b = chartAt(PAIR_BIRTHS.b);
    expect(PAIR_CHARTS.a.pillars).toEqual(pillarRows(a));
    expect(PAIR_CHARTS.b.pillars).toEqual(pillarRows(b));
    expect(PAIR_CHARTS.a.elements).toEqual(a.elements);
    expect(PAIR_CHARTS.b.elements).toEqual(b.elements);
    const label = (member: string) => member.replace(/^(.)\([AB]-(\w+)\)$/, "$1 ($2)");
    const rows: string[][] = [];
    for (const ka of KEYS) for (const kb of KEYS) {
      const pa = a.pillars[ka]!;
      const pb = b.pillars[kb]!;
      for (const r of branchRelations({ glyph: pa.branch, at: `A-${ka}` }, { glyph: pb.branch, at: `B-${kb}` })) rows.push([RELATION_EN[r.type] ?? r.type, ...r.members.map(label)]);
      for (const r of stemRelations({ glyph: pa.stem, at: `A-${ka}` }, { glyph: pb.stem, at: `B-${kb}` })) rows.push([RELATION_EN[r.type] ?? r.type, ...r.members.map(label)]);
    }
    expect(PAIR_RELATIONS.map((r) => [...r])).toEqual(rows);
    expect(textOf(bySlug("bazi-compatibility"))).toContain(`${rows.length} named relations`);
    // The Ten Gods the page names for each Day Master in the other chart.
    expect(a.pillars.month.stem).toBe(b.dayMaster.stem);
    expect(a.pillars.month.stemGod).toBe("정재");
    expect(b.pillars.month.stem).toBe(a.dayMaster.stem);
    expect(b.pillars.month.stemGod).toBe("정관");
  });
});

// ---- review fixes (independent review, 2026-12-16) ----

const digitSum = (digits: string) => [...digits].reduce((sum, d) => sum + Number(d), 0);
const ymd = (d: { year: number; month: number; day: number }) => `${d.year}${String(d.month).padStart(2, "0")}${String(d.day).padStart(2, "0")}`;

describe("review fixes", () => {
  it("never says the English birth card form takes or converts a lunar date (it is solar only)", () => {
    for (const a of GUIDE_ARTICLES_EN.filter((x) => x.category === "tarot")) {
      const text = textOf(a);
      expect(text, a.slug).not.toMatch(/solar or lunar|lunar or solar/i);
      for (const sentence of text.split(/(?<=[.!?])\s+/)) {
        if (/\blunar\b/i.test(sentence)) expect(sentence, sentence).not.toMatch(/\b(app|calculator|form|page|starlog)\b/i);
      }
    }
    expect(textOf(bySlug("tarot-birth-card-calculator"))).toMatch(/convert it to the solar date before you (enter|add)/);
  });

  it("states the 2027 totals and how they fold, as the rule computes them", () => {
    const days = daysOf2027();
    const totals = days.map((d) => digitSum(ymd(d)));
    const lo = Math.min(...totals);
    const hi = Math.max(...totals);
    const cardsOf = (from: number, to: number) => [...new Set(days.filter((_, i) => (totals[i] as number) >= from && (totals[i] as number) <= to).map((d) => birthCardNumber(d.year, d.month, d.day)))].sort((x, y) => x - y);
    const folded = cardsOf(23, 29);
    const text = textOf(bySlug("tarot-birth-card-calculator"));
    expect(text).toContain(`between ${lo} and ${hi}`);
    expect(text).toContain(`Totals from 23 to 29 fold back down to ${folded[0]} through ${folded.at(-1)}`);
    expect(folded).toEqual(Array.from({ length: folded.length }, (_, i) => (folded[0] as number) + i));
    expect(text).toContain(`30 gives ${cardsOf(30, 30)[0]} and 31 gives ${cardsOf(31, 31)[0]}`);
    expect(text).not.toMatch(/5 through 13/);
  });

  it("qualifies the smallest digit sum to dates from 1900 on, and the number is right", () => {
    let lo = Infinity;
    for (let t = Date.UTC(1900, 0, 1); t < Date.UTC(2100, 0, 1); t += 86_400_000) {
      const d = new Date(t);
      lo = Math.min(lo, digitSum(ymd({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() })));
    }
    expect(textOf(bySlug("tarot-birth-card-calculator"))).toContain(`For any date from 1900 on, the digits add up to at least ${lo}`);
  });

  it("does not send the five-elements page, which scores no one, to the grade card", () => {
    const a = bySlug("five-elements-in-bazi");
    expect(raw(a)).not.toContain("/en/saju/grade");
    expect(raw(a)).toContain("](/en/saju/new)");
  });

  it("keeps the contrast tic down: ', not' and 'rather than' about half as often as the first draft (25 and 16)", () => {
    // "yes, not yet, or no for now" names the three answers; it is a label, not the tic, so it is left out of the count.
    const text = GUIDE_ARTICLES_EN.map(textOf).join("\n");
    expect((text.match(/, not\b(?! yet)/g) ?? []).length).toBeLessThanOrEqual(12);
    expect((text.match(/rather than/g) ?? []).length).toBeLessThanOrEqual(8);
  });

  it("fixes the review's small facts: the Lovers' gaze, Grand Orient, the chart's position", () => {
    const lovers = YES_NO_TABLE_ROWS.find(([n]) => n === 6)?.[2] ?? "";
    expect(lovers).not.toMatch(/face each other/);
    expect(lovers).toMatch(/looks up at the angel/);
    const tower = textOf(bySlug("the-tower-tarot-card-meaning"));
    expect(tower).toContain("Grand Orient");
    expect(tower).not.toMatch(/an earlier writer/);
    expect(textOf(bySlug("five-elements-in-bazi"))).not.toMatch(/chart above/);
  });
});
