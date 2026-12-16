// @vitest-environment jsdom
import { BRANCHES, BRANCHES_KO, BRANCH_ELEMENTS, ELEMENT_CONTROLS, ELEMENT_GENERATES, HAKDANG, SIX_CLASH, SIX_COMBINE, STEMS, STEMS_KO, STEM_ELEMENTS, computeChart, type SajuElement } from "@starlog/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DATA_ARTICLES } from "@/lib/guide-articles/data-articles";
import { ALL_GUIDE_ARTICLES, guideSectionText } from "@/lib/guide";
import type { GuideBlock } from "@/lib/guideMeta";
import { GuideBlocks } from "./GuideBlocks";
import { BRANCH_ANIMALS, GROUPS, STAGES, branchHours, branchPairs, elementGroup, exampleChart, exampleNote, jeolOfYear, stageOf } from "./GuideSajuDiagram";

/**
 * The saju diagrams (2026-12-15): each draws values the engine owns, so these tests recompute them with @starlog/core and
 * compare, and read each drawing the way a screen reader does (its name, its description). The last block checks the 31
 * saju concept and day-master articles: each shows exactly one diagram.
 */

afterEach(cleanup);

const show = (...blocks: GuideBlock[]) => render(<GuideBlocks blocks={blocks} id="s1" />).container;
const texts = (nodes: Iterable<Element>) => [...nodes].map((node) => node.textContent);
const svgOf = (root: HTMLElement) => root.querySelector('svg[role="img"]') as SVGSVGElement;
const descOf = (svg: SVGSVGElement) => svg.querySelector("desc")?.textContent ?? "";
const nameOf = (svg: SVGSVGElement) => svg.querySelector("title")?.textContent ?? "";

/** Every diagram is a named, described picture: aria-labelledby the title, aria-describedby the desc, both ids in the SVG. */
function expectAccessible(svg: SVGSVGElement) {
  expect(svg.tagName.toLowerCase()).toBe("svg");
  expect(nameOf(svg).trim()).not.toBe("");
  expect(svg.getAttribute("aria-labelledby")).toBe(svg.querySelector("title")?.id);
  expect(svg.getAttribute("aria-describedby")).toBe(svg.querySelector("desc")?.id);
  expect(descOf(svg).trim().length).toBeGreaterThan(20);
}

/**
 * What each element is to a day master of the row's element, written out by hand from the 십신 guide's five groups: round the
 * 상생 circle from the day master it is 비겁, 식상 (it feeds), 재성 (it checks), 관성 (checks it), 인성 (feeds it).
 */
const EXPECTED_TAGS = {
  목: { 목: "비겁", 화: "식상", 토: "재성", 금: "관성", 수: "인성" },
  화: { 화: "비겁", 토: "식상", 금: "재성", 수: "관성", 목: "인성" },
  토: { 토: "비겁", 금: "식상", 수: "재성", 목: "관성", 화: "인성" },
  금: { 금: "비겁", 수: "식상", 목: "재성", 화: "관성", 토: "인성" },
  수: { 수: "비겁", 목: "식상", 화: "재성", 토: "관성", 금: "인성" },
} as const;
/** The day master as the description says it, the particle fixed by the stem's own sound: 갑은 (받침), 무는 (none). */
const STEM_SUBJECTS = ["갑(甲)은", "을(乙)은", "병(丙)은", "정(丁)은", "무(戊)는", "기(己)는", "경(庚)은", "신(辛)은", "임(壬)은", "계(癸)는"] as const;

const B90 = { year: 1990, month: 5, day: 15, hour: 12 } as const;
const B95 = { year: 1995, month: 8, day: 20, hour: 12 } as const;

describe("diagram stems", () => {
  it("names the ten stems in their 오행 columns, 양 over 음, from the engine's tables", () => {
    const root = show({ kind: "diagram", name: "stems", caption: "천간 열 글자" });
    const svg = screen.getByRole("img", { name: "천간 열 글자의 오행과 음양" });
    expectAccessible(svg as unknown as SVGSVGElement);
    const cells = [...root.querySelectorAll("svg g[data-el]")];
    expect(cells).toHaveLength(10);
    // Column by column: 목 갑 을, 화 병 정 … read down each column as 양 then 음.
    const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => STEMS_KO[i]);
    expect(texts(cells.map((cell) => cell.querySelectorAll("text")[0] as Element))).toEqual(order);
    const keys = { 목: "wood", 화: "fire", 토: "earth", 금: "metal", 수: "water" } as const;
    cells.forEach((cell, i) => expect(cell.getAttribute("data-el"), STEMS_KO[i]).toBe(keys[STEM_ELEMENTS[i]!]));
    for (const stem of STEMS) expect(svg.textContent).toContain(stem);
    expect(descOf(svgOf(root))).toContain("목은 양 갑, 음 을");
    expect(root.querySelector("figcaption")?.textContent).toBe("천간 열 글자");
  });
});

describe("diagram branches-clock", () => {
  it("draws twelve branches with their 띠 and 시진, the hours the engine's hour pillar uses", () => {
    const root = show({ kind: "diagram", name: "branches-clock" });
    const svg = svgOf(root);
    expectAccessible(svg);
    expect(texts(root.querySelectorAll("ol > li"))).toEqual(BRANCHES_KO.map((ko, i) => `${ko}(${BRANCHES[i]}) ${BRANCH_ANIMALS[i]} · ${branchHours(i)}`));
    expect(svg.querySelectorAll("g[data-el]")).toHaveLength(12);
    for (const [i, branch] of BRANCHES.entries()) {
      const [from] = branchHours(i).split("시~").map(Number) as [number, number];
      // Seoul's wall clock runs about 32 minutes ahead of the corrected clock the hour pillar reads: 5 and 59 minutes past the
      // branch's middle hour land well inside its two hours.
      for (const minute of [5, 59]) {
        const hour = (from + 1) % 24;
        const chart = computeChart({ calendar: "solar", year: 2024, month: 6, day: 15, time: { hour, minute }, gender: "female", place: { name: "서울", longitude: 126.978 } });
        expect(chart.pillars.hour?.branch, `${hour}:${minute}`).toBe(branch);
      }
    }
  });

  it("with a highlight, the others fade and the centre names it", () => {
    const root = show({ kind: "diagram", name: "branches-clock", highlight: "자" });
    const nodes = [...root.querySelectorAll("svg g[data-el]")];
    // Only the shapes fade: the branch names stay in full ink (4.5:1 needs more than the .35 the shapes get).
    expect(nodes.filter((node) => node.querySelector("circle")?.getAttribute("class")?.includes("dim"))).toHaveLength(11);
    expect(svgOf(root).querySelectorAll('g[class*="dim"], text[class*="dim"]')).toHaveLength(0);
    expect(descOf(svgOf(root))).toContain("자에 표시를 해 두었어요");
    expect(root.querySelector("li[data-on]")?.textContent).toBe(`자(子) 쥐 · 23시~1시`);
  });
});

describe("diagram element-wheel", () => {
  it.each(STEMS_KO.map((ko, i) => [ko, i] as const))("%s: the five elements tagged with their 십신 group, the day master's own marked", (ko, i) => {
    const root = show({ kind: "diagram", name: "element-wheel", stem: ko });
    const svg = svgOf(root);
    expectAccessible(svg);
    const self = STEM_ELEMENTS[i]!;
    expect(nameOf(svg)).toBe(`${ko}${self} 일간 기준 오행과 십신 묶음`);
    const nodes = [...svg.querySelectorAll("g[data-el]")];
    expect(nodes).toHaveLength(5);
    const tags = Object.fromEntries(nodes.map((node) => [node.querySelectorAll("text")[0]!.textContent, node.querySelectorAll("text")[1]!.textContent]));
    expect(tags).toEqual(EXPECTED_TAGS[self]);
    expect(descOf(svg)).toContain(`일간 ${STEM_SUBJECTS[i]} ${self}`);
    expect(nodes.filter((node) => node.querySelector("circle")?.getAttribute("class")?.includes("nodeOn"))).toHaveLength(1);
    expect(texts(root.querySelectorAll("ul > li"))).toHaveLength(5);
  });

  it("agrees with the engine's ten gods: every stem and branch of a chart falls in the group of its 십신", () => {
    const chart = computeChart({ calendar: "solar", year: 1995, month: 8, day: 20, time: { hour: 12, minute: 0 }, gender: "female", place: { name: "서울", longitude: 126.978 } });
    const group: Record<string, string> = { 비견: "비겁", 겁재: "비겁", 식신: "식상", 상관: "식상", 편재: "재성", 정재: "재성", 편관: "관성", 정관: "관성", 편인: "인성", 정인: "인성" };
    const self = chart.dayMaster.element;
    for (const pillar of [chart.pillars.year, chart.pillars.month, chart.pillars.day, chart.pillars.hour!]) {
      if (pillar.stemGod !== "일간") expect(GROUPS[elementGroup(self, STEM_ELEMENTS[STEMS.indexOf(pillar.stem as (typeof STEMS)[number])]!)]!.name, pillar.ko).toBe(group[pillar.stemGod]);
      expect(GROUPS[elementGroup(self, BRANCH_ELEMENTS[BRANCHES.indexOf(pillar.branch as (typeof BRANCHES)[number])]!)]!.name, pillar.ko).toBe(group[pillar.branchGod]);
    }
  });
});

describe("diagram pillars", () => {
  it("shows the engine's four pillars, 시주 on the left, with each 십신, labelled 가상의 예시", () => {
    const root = show({ kind: "diagram", name: "pillars", birth: B90, caption: "네 기둥" });
    const svg = svgOf(root);
    expectAccessible(svg);
    const chart = exampleChart(B90);
    expect(chart.pillars.year.ko).toBe("경오");
    const drawn = [...svg.querySelectorAll("g[data-el]")].map((cell) => cell.querySelector("text")?.textContent);
    const pillars = [chart.pillars.hour!, chart.pillars.day, chart.pillars.month, chart.pillars.year];
    expect(drawn).toEqual(pillars.flatMap((pillar) => [pillar.ko.charAt(0), pillar.ko.charAt(1)]));
    for (const pillar of pillars) {
      expect(svg.textContent).toContain(pillar.stemGod);
      expect(descOf(svg)).toContain(`${pillar.ko}(${pillar.stem}${pillar.branch}), 천간 ${pillar.stemGod}, 지지 ${pillar.branchGod}`);
    }
    expect(root.textContent).toContain("가상의 예시 · 1990년 5월 15일 낮 12시 서울 출생");
    expect(exampleNote(B95)).toBe("가상의 예시 · 1995년 8월 20일 낮 12시 서울 출생");
    expect(exampleNote({ year: 1994, month: 3, day: 25, hour: 13, minute: 50 })).toBe("가상의 예시 · 1994년 3월 25일 오후 1시 50분 서울 출생");
  });

  it("marks the day master only when asked", () => {
    const plain = show({ kind: "diagram", name: "pillars", birth: B95 });
    expect(plain.querySelectorAll('rect[class*="cellOn"]')).toHaveLength(0);
    cleanup();
    const marked = show({ kind: "diagram", name: "pillars", birth: B95, mark: "day" });
    expect(marked.querySelectorAll('rect[class*="cellOn"]')).toHaveLength(1);
    expect(descOf(svgOf(marked))).toContain("일간에 표시를 해 두었어요");
  });

  it("leaves 시주 empty when the birth time is unknown, and draws no hour pillar", () => {
    const root = show({ kind: "diagram", name: "pillars", birth: { year: 1990, month: 5, day: 15, hour: null } });
    const svg = svgOf(root);
    expect(exampleChart({ year: 1990, month: 5, day: 15, hour: null }).pillars.hour).toBeNull();
    expect(svg.querySelectorAll("g[data-el]")).toHaveLength(6);
    expect(svg.querySelectorAll('rect[class*="slotEmpty"]')).toHaveLength(2);
    expect(descOf(svg)).toContain("시주는 태어난 시를 몰라 비어 있어요");
    expect(root.textContent).toContain("태어난 시 모름");
  });
});

describe("diagram birth-info", () => {
  it("pairs each birth detail with what it sets, four rows", () => {
    const root = show({ kind: "diagram", name: "birth-info" });
    const svg = svgOf(root);
    expectAccessible(svg);
    expect(svg.querySelectorAll("line")).toHaveLength(4);
    expect(descOf(svg)).toContain("생년월일(양력 또는 음력)은 연주·월주·일주(날짜와 절기로)에 쓰여요");
    for (const text of ["생년월일", "연주·월주·일주", "태어난 시각", "시주", "태어난 곳", "시각 보정", "성별", "대운의 방향"]) expect(svg.textContent).toContain(text);
  });
});

describe("diagram jeolgi", () => {
  const kstParts = (instantUTC: string) => {
    const d = new Date(Date.parse(instantUTC) + 9 * 3600 * 1000);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  };

  it("lists the twelve 절 of the year with the engine's times and the month each opens", () => {
    const root = show({ kind: "diagram", name: "jeolgi", year: 2026 });
    expectAccessible(svgOf(root));
    const rows = jeolOfYear(2026);
    expect(rows).toHaveLength(12);
    expect([rows[0]!.name, rows[1]!.name, rows[11]!.name]).toEqual(["소한", "입춘", "대설"]);
    const body = [...root.querySelectorAll("tbody tr")];
    expect(body).toHaveLength(12);
    expect(texts(body.map((row) => row.querySelector("th") as Element))).toEqual(rows.map((row) => `${BRANCHES_KO[row.branchIndex]}월`));
    expect(texts(body.map((row) => row.querySelectorAll("td")[1] as Element))).toEqual(rows.map((row) => row.text));
    // The 입춘 time the 절입 article prints for 2026: 2월 4일 오전 5시 2분.
    expect(rows[1]!.text).toBe("2월 4일 05:02");
    expect(rows.map((row) => row.fraction)).toEqual([...rows.map((row) => row.fraction)].sort((a, b) => a - b));
  });

  it("each 절 opens the month the engine's chart puts a day later (the pillar's branch)", () => {
    for (const row of jeolOfYear(2026)) {
      const { year, month, day } = kstParts(row.instantUTC);
      const next = new Date(Date.UTC(year, month - 1, day + 2));
      const chart = computeChart({
        calendar: "solar", year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), time: { hour: 12, minute: 0 }, gender: "female", place: { name: "서울", longitude: 126.978 },
      });
      expect(chart.pillars.month.branch, row.name).toBe(BRANCHES[row.branchIndex]);
    }
  });
});

describe("diagram branch-relations", () => {
  const classOf = (el: Element) => el.getAttribute("class") ?? "";

  it("draws the engine's six 육합 and six 충 pairs", () => {
    const root = show({ kind: "diagram", name: "branch-relations", show: "both" });
    const svg = svgOf(root);
    expectAccessible(svg);
    expect(nameOf(svg)).toBe("지지의 육합과 충");
    const lines = [...svg.querySelectorAll("line")];
    expect(lines.filter((line) => /combineLine/.test(classOf(line)))).toHaveLength(SIX_COMBINE.length);
    expect(lines.filter((line) => !/combineLine/.test(classOf(line)))).toHaveLength(SIX_CLASH.length);
    expect(branchPairs(SIX_COMBINE).map(([a, b]) => `${BRANCHES_KO[a]}${BRANCHES_KO[b]}`)).toEqual(["자축", "인해", "묘술", "진유", "사신", "오미"]);
    expect(branchPairs(SIX_CLASH).map(([a, b]) => `${BRANCHES_KO[a]}${BRANCHES_KO[b]}`)).toEqual(["자오", "축미", "인신", "묘유", "진술", "사해"]);
    expect(descOf(svg)).toContain("육합은 자와 축, 인과 해, 묘와 술, 진과 유, 사와 신, 오와 미예요");
    expect(descOf(svg)).toContain("충은 자와 오, 축과 미, 인과 신, 묘와 유, 진과 술, 사와 해");
    expect(svg.querySelectorAll("g[data-el]")).toHaveLength(12);
  });

  it("shows only the asked kind of pair, and fades what a highlighted branch does not touch", () => {
    const only = show({ kind: "diagram", name: "branch-relations", show: "combine" });
    expect(only.querySelectorAll("svg[role='img'] line")).toHaveLength(6);
    expect(nameOf(svgOf(only))).toBe("지지의 육합");
    cleanup();
    const lit = show({ kind: "diagram", name: "branch-relations", show: "both", highlight: "자" });
    const svg = svgOf(lit);
    // 자 has one 합 (축) and one 충 (오): ten of the twelve lines and nine of the twelve branches fade.
    expect([...svg.querySelectorAll("line")].filter((line) => /dim/.test(classOf(line)))).toHaveLength(10);
    expect([...svg.querySelectorAll("g[data-el] circle")].filter((node) => /dim/.test(classOf(node)))).toHaveLength(9);
    expect(svg.querySelectorAll('g[class*="dim"], text[class*="dim"]')).toHaveLength(0);
    expect(descOf(svg)).toContain("자와 그 짝만 진하게 두었어요");
  });
});

describe("diagram twelve-stages", () => {
  const ring = (stem: (typeof STEMS_KO)[number]) => {
    const root = show({ kind: "diagram", name: "twelve-stages", stem });
    return [...svgOf(root).querySelectorAll("g")].map((g) => texts(g.querySelectorAll("text")).join(" "));
  };

  it("갑: 해 장생, 자 목욕 … 술 양, the order the article spells out (양은 순행)", () => {
    const article = ALL_GUIDE_ARTICLES.find((a) => a.slug === "twelve-stages")!;
    const sentence = "해 장생, 자 목욕, 축 관대, 인 건록, 묘 제왕, 진 쇠, 사 병, 오 사, 미 묘, 신 절, 유 태, 술 양";
    expect(JSON.stringify(article.sections)).toContain(sentence);
    // The ring, branch by branch, is the article's own sentence read back.
    const stageOfBranch = new Map(sentence.split(", ").map((pair) => pair.split(" ") as [string, string]));
    expect(ring("갑").slice(0, 12)).toEqual(BRANCHES_KO.map((ko) => `${stageOfBranch.get(ko)} ${ko}`));
  });

  it("every stem's 장생 sits where the article's 장생 table puts it", () => {
    const article = ALL_GUIDE_ARTICLES.find((a) => a.slug === "twelve-stages")!;
    const table = article.sections.flatMap((section) => section.blocks ?? []).find((block) => block.kind === "table" && block.caption === "천간마다 장생이 되는 지지");
    if (table?.kind !== "table") throw new Error("no 장생 table");
    const stems = table.rows.flatMap(([cell = "", branch = ""]) => cell.replace(/\(.*\)/, "").split("·").map((ko) => [ko, branch] as const));
    expect(stems.map(([ko]) => ko).sort()).toEqual([...STEMS_KO].sort());
    for (const [ko, branch] of stems) expect(ring(ko as (typeof STEMS_KO)[number]).find((text) => text.startsWith("장생 ")), ko).toBe(`장생 ${branch}`);
  });

  it("을: 오 장생, 사 목욕, 진 관대, 묘 건록, 인 제왕 (음은 역행); 계 on the example chart: 해 제왕, 신 사, 미 묘, 오 절", () => {
    expect(["오", "사", "진", "묘", "인"].map((ko) => STAGES[stageOf("을", ko)])).toEqual(["장생", "목욕", "관대", "건록", "제왕"]);
    expect([["해", "제왕"], ["신", "사"], ["미", "묘"], ["오", "절"]].every(([ko, stage]) => STAGES[stageOf("계", ko!)] === stage)).toBe(true);
  });

  it.each(STEMS_KO.map((ko, i) => [ko, i] as const))("%s: 장생 sits on the engine's 장생 branch, every stage once, and the drawing is named and described", (ko, i) => {
    const hakdang = BRANCHES_KO[BRANCHES.indexOf(HAKDANG[STEMS[i]!]! as (typeof BRANCHES)[number])]!;
    expect(stageOf(ko, hakdang)).toBe(0);
    expect(new Set(BRANCHES_KO.map((b) => stageOf(ko, b))).size).toBe(12);
    const root = show({ kind: "diagram", name: "twelve-stages", stem: ko });
    const svg = svgOf(root);
    expectAccessible(svg);
    expect(nameOf(svg)).toBe(`${ko}${STEM_ELEMENTS[i]}의 12운성`);
    expect(descOf(svg)).toContain(`${hakdang}에서 장생`);
    expect(svg.textContent).toContain(i % 2 === 0 ? "양 · 순행" : "음 · 역행");
  });
});

describe("diagram element-balance", () => {
  it("counts the five elements of the example chart's visible letters, as the engine does", () => {
    const root = show({ kind: "diagram", name: "element-balance", birth: B90 });
    const svg = svgOf(root);
    expectAccessible(svg);
    const chart = exampleChart(B90);
    const rows = [...svg.querySelectorAll("g[data-el]")];
    expect(rows).toHaveLength(5);
    expect(texts(rows.map((row) => row.querySelectorAll("text")[1] as Element))).toEqual(["목", "화", "토", "금", "수"].map((e) => `${chart.elements[e as "목"]}개`));
    expect(Object.values(chart.elements).reduce((a, b) => a + b, 0)).toBe(8);
    expect(descOf(svg)).toContain("겉에 보이는 글자 8개");
    expect(root.textContent).toContain("가상의 예시 · 1990년 5월 15일 낮 12시 서울 출생");
  });

  it("counts six letters when the birth time is unknown", () => {
    const root = show({ kind: "diagram", name: "element-balance", birth: { year: 1990, month: 5, day: 15, hour: null } });
    expect(descOf(svgOf(root))).toContain("겉에 보이는 글자 6개");
  });
});

describe("a pillars diagram draws the birth its own section talks about", () => {
  const sections = ALL_GUIDE_ARTICLES.flatMap((article) =>
    article.sections.flatMap((section) =>
      (section.blocks ?? []).flatMap((block) => (block.kind === "diagram" && block.name === "pillars" ? [{ slug: article.slug, section, birth: block.birth }] : [])),
    ),
  );

  it("is found in several sections", () => {
    expect(sections.length).toBeGreaterThanOrEqual(5);
  });

  it.each(sections.map((entry) => [`${entry.slug}: ${entry.section.heading}`, entry] as const))("%s: the engine's 연주·월주·일주 of the birth are named in the section's text", (_name, { section, birth }) => {
    const chart = exampleChart(birth);
    const text = guideSectionText(section);
    for (const pillar of [chart.pillars.year, chart.pillars.month, chart.pillars.day]) expect(text, `${birth.year}-${birth.month}-${birth.day} ${pillar.ko}`).toContain(pillar.ko);
  });
});

describe("the 상생·상극 and 대운 diagrams read the engine (review 2026-12-17)", () => {
  it("five-elements: the circle walks the engine's 상생 from 목, and the star is its 상극", () => {
    const svg = svgOf(show({ kind: "diagram", name: "five-elements" }));
    const walk: SajuElement[] = ["목"];
    while (walk.length < 5) walk.push(ELEMENT_GENERATES[walk.at(-1)!]);
    expect([...svg.querySelectorAll("g[data-el]")].map((g) => g.querySelector("text")?.textContent)).toEqual(walk);
    expect(new Set(walk).size).toBe(5);
    const desc = descOf(svg);
    for (const element of walk) {
      expect(desc).toContain(`${element}에서 ${ELEMENT_GENERATES[element]}`);
      expect(desc).toContain(`${element}에서 ${ELEMENT_CONTROLS[element]}`);
      expect(ELEMENT_CONTROLS[element]).toBe(ELEMENT_GENERATES[ELEMENT_GENERATES[element]]);
    }
    expectAccessible(svg);
  });

  it("luck: the bands are the engine's first four 대운 of the made-up birth, each with the age it starts", () => {
    const birth = { year: 1995, month: 8, day: 20, hour: 12 };
    const svg = svgOf(show({ kind: "diagram", name: "luck", birth }));
    const chart = exampleChart(birth);
    const shown = chart.luck.pillars.slice(0, 4);
    expect(shown).toHaveLength(4);
    const desc = descOf(svg);
    expect(desc).toContain(exampleNote(birth));
    expect(desc).toContain(chart.input.gender === "female" ? "여성의 대운" : "남성의 대운");
    expect(desc).toContain(`월주 ${chart.pillars.month.ko}(${chart.pillars.month.stem}${chart.pillars.month.branch})에서 ${chart.luck.forward ? "순행" : "역행"}`);
    expect(desc).toContain(`대운수는 ${chart.luck.startAge}`);
    // The daewoon and new-year-fortune articles walk this birth: a woman born 1995, 순행, 대운수 6, 정해 from 26 (2021).
    expect(chart.luck.forward).toBe(true);
    expect(shown.map((pillar) => `${pillar.startAge}세 ${pillar.ko}`)).toEqual(["6세 을유", "16세 병술", "26세 정해", "36세 무자"]);
    expect(desc).toContain("대운수는 6이라");
    for (const pillar of shown) {
      expect(desc).toContain(`${pillar.startAge}세 ${pillar.ko}(${pillar.ganzhi})`);
      expect(svg.textContent).toContain(pillar.ko);
      expect(svg.textContent).toContain(`${pillar.startAge}세`);
    }
    expect(svg.querySelectorAll("[data-band]")).toHaveLength(4);
    expect(desc).not.toMatch(/좋은|나쁜|길|흉|점수/);
    expectAccessible(svg);
  });

  it("no article draws the old generic 대운 band", () => {
    const names = ALL_GUIDE_ARTICLES.flatMap((article) => article.sections.flatMap((section) => (section.blocks ?? []).flatMap((block) => (block.kind === "diagram" ? [block.name as string] : []))));
    expect(names).not.toContain("daewoon");
    expect(names.filter((name) => name === "luck")).toHaveLength(2);
  });
});

describe("the saju articles show one diagram each", () => {
  const dataSlugs = new Set(DATA_ARTICLES.map((article) => article.slug));
  const articles = ALL_GUIDE_ARTICLES.filter((article) => article.category === "saju" && !dataSlugs.has(article.slug));

  it("covers the 31 saju articles without images (the four 원본 자료 articles keep their charts)", () => {
    expect(articles).toHaveLength(31);
  });

  it.each(articles.map((article) => [article.slug, article] as const))("%s: exactly one diagram, named and described, no beta wording", (_slug, article) => {
    const { container } = render(
      <>
        {article.sections.map((section, i) => (
          <GuideBlocks key={i} blocks={section.blocks ?? []} id={`${article.slug}-${i}`} />
        ))}
      </>,
    );
    const svgs = container.querySelectorAll('svg[role="img"]');
    expect(svgs, article.slug).toHaveLength(1);
    expectAccessible(svgs[0] as SVGSVGElement);
    expect(container.textContent).not.toMatch(/베타/);
    // No score, grade, 길흉 or good/bad luck in the drawing itself (review 2026-12-17).
    expect(svgs[0]!.textContent, article.slug).not.toMatch(/점수|등급|길흉|대길|흉하|좋은 운|나쁜 운|행운|불운/);
    expect(container.querySelectorAll("figure svg[role='img']")).toHaveLength(1);
    cleanup();
  });
});
