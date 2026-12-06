import type { PillarKey, SajuChart, SajuElement } from "@starlog/core";
import { ELEMENT_HANJA } from "@/components/saju/elements";
import { PLAIN_WORDS, glossed } from "@/lib/ai/plainWords";
import { ELEMENT_WORD, type ElementAxis, type GroupShare, type TenGodGroup } from "@/lib/sajuBalance";
import { criteriaGroups, type CriteriaGroups } from "@/lib/sajuCriteria";
import { gaeunLine, scarceElements } from "@/lib/sajuEnrichment";
import type { FieldError } from "@/lib/sajuForm";

/**
 * The words of a saju chart (ChartPanel and its children) by locale (plan 2026-12-02 Stage 5.2). The screen hands its text
 * down and Korean is the default, so a Korean page never imports the English renderer (lib/saju/chartText.en.ts). The
 * object holds functions: build it in the client view that renders the panel, never pass it from a server page.
 * KO_CHART_TEXT is what the components, lib/sajuBalance.ts, lib/sajuCriteria.ts and lib/sajuEnrichment.ts said before the
 * split, unchanged (components/saju/__goldens__/ChartPanel.ko.html).
 */
export interface ChartText {
  /** NameChips and RelationChips have Korean words only (plan 5.3 leaves them out of English): false leaves them out. */
  chips: boolean;
  /** A ten god's name as the table cells and the luck cards show it ("정재", "Direct Wealth"). */
  tenGod(god: string): string;
  /** A ten god in plain words, the term in brackets. */
  tenGodPlain(god: string): string;
  /** One of the 12 stages (12운성) in plain words, the term in brackets ("Rest phase (Death, 死)"). */
  stagePlain(stage: string): string;
  /** How glyphs read under their hanja: a stem, a branch, a pillar or a luck pillar. `ko` is the engine's hangul ("기사"). */
  reading(glyphs: string, ko: string): string;
  panel: {
    /** the pillars table's heading */
    title: string;
    retry: string;
    retryHref: string;
    /** the chart could not be computed */
    failed(error: FieldError): string;
    /** the 개운 line under the element and ten-god charts */
    gaeun(chart: SajuChart): string;
  };
  table: {
    caption: string;
    column: Readonly<Record<PillarKey, string>>;
    stemRow: string;
    branchRow: string;
    /** an element as the screen reader hears it after a glyph */
    element(element: SajuElement): string;
    dayMasterCell: string;
    unknown: string;
    dayPillar: string;
    dayMaster: string;
  };
  balance: {
    title: string;
    dayLabel(stem: string, element: SajuElement): string;
    /** the element's plain word ("나무", "Wood") */
    word(element: SajuElement): string;
    /** the element's plain word and name ("나무(목)", "Wood (木)") */
    named(element: SajuElement): string;
    /** a ten-god group's name ("비겁", "Companions") */
    group(group: TenGodGroup): string;
    /** a ten-god group in plain words, the term in brackets */
    groupPlain(group: TenGodGroup): string;
    elementsCaption: string;
    visible(count: number): string;
    godsCaption: string;
    counted(count: number): string;
    elementsTable: { caption: string; element: string; relation: string; count: string };
    godsTable: { caption: string; group: string; element: string; count: string; share: string };
    radarLabel(axes: readonly ElementAxis[], total: number): string;
    donutLabel(items: readonly GroupShare[], total: number): string;
    donutUnit: string;
    more: string;
    /** how it was counted: the counts, then `noHour` with the hour unknown, then `hidden` (each starts with a space) */
    basis(visible: number, total: number): string;
    noHour: string;
    hidden: string;
    groupCount(group: GroupShare): string;
    /** where a group shows ("연간 甲 편재") */
    places(group: GroupShare, chart: SajuChart): string[];
    /** a group with no place on the surface */
    missing(group: GroupShare): string;
    closing: string;
  };
  luck: {
    title: string;
    lead: string;
    viewsLabel: string;
    views: Readonly<Record<"daewoon" | "seun", string>>;
    noLuck: string;
    daewoonList: string;
    seunList: string;
    now: string;
    currentDaewoon: string;
    currentSeun: string;
    /** read before the stem's and the branch's ten god (each ends with a space) */
    stemPrefix: string;
    branchPrefix: string;
    /** when a 대운 starts (`from` UTC fields), or that it is not known */
    when(from: Date | null, approximate: boolean): string;
    age(age: number): string;
    approximateNote: string;
    year(year: number): string;
  };
  criteria: {
    title: string;
    changesBadge(count: number): string;
    hint(chart: SajuChart): string;
    applied: string;
    changes: string;
    rules: string;
    /** the notes applied, one line per warning, the calculation rules */
    groups(chart: SajuChart): CriteriaGroups;
  };
}

/** What a group missing from the surface still has: a 지장간 that holds it, or nothing. */
function missingLine(g: GroupShare): string {
  const surface = g.group === "비겁" ? "나 말고는 겉 글자에 없고" : "겉 글자에는 없고";
  return `${surface}, ${g.hiddenOnly ? "글자 속(지장간)에 숨어 있어요." : "글자 속(지장간)에도 없어요."}`;
}

export const KO_CHART_TEXT: ChartText = {
  chips: true,
  tenGod: (god) => god,
  tenGodPlain: glossed,
  stagePlain: glossed,
  reading: (_glyphs, ko) => ko,
  panel: {
    title: "네 기둥",
    retry: "입력 다시 보기",
    retryHref: "/saju/new",
    failed: (error) => error.message,
    gaeun: (chart) => gaeunLine(scarceElements(chart)),
  },
  table: {
    caption: "사주 명식, 왼쪽부터 시주·일주·월주·연주",
    column: { hour: "시주", day: "일주", month: "월주", year: "연주" },
    stemRow: "천간",
    branchRow: "지지",
    element: (element) => `${element}(${ELEMENT_HANJA[element]})`,
    dayMasterCell: "일간 · 나",
    unknown: "모름",
    dayPillar: "일주",
    dayMaster: "일간",
  },
  balance: {
    title: "오행과 나의 힘",
    dayLabel: (stem, element) => `일간 ${stem} · ${ELEMENT_WORD[element]}`,
    word: (element) => ELEMENT_WORD[element],
    named: (element) => `${ELEMENT_WORD[element]}(${element})`,
    group: (group) => group,
    groupPlain: (group) => `${PLAIN_WORDS[group]}(${group})`,
    elementsCaption: "오행 · 글자 수",
    visible: (count) => `보이는 ${count}글자`,
    godsCaption: "십성 · 비율",
    counted: (count) => `나를 뺀 ${count}글자`,
    elementsTable: { caption: "오행 글자 수", element: "오행", relation: "나와의 관계", count: "글자 수" },
    godsTable: { caption: "십성 비율", group: "묶음", element: "오행", count: "글자 수", share: "비율" },
    radarLabel: (axes, total) => `오행 글자 수, 보이는 ${total}글자: ${axes.map((a) => `${a.word}(${a.group}) ${a.count}`).join(", ")}`,
    donutLabel: (items, total) => `십성 비율, 일간을 뺀 ${total}글자: ${items.map((g) => `${g.group}(${g.word}) ${g.percent}%`).join(", ")}`,
    donutUnit: "글자",
    more: "비율 자세히 보기",
    basis: (visible, total) => `오행 글자 수는 보이는 ${visible}글자를 나(일간)까지 넣어 셌고, 십성 비율은 나를 뺀 ${total}글자를 한 글자씩 같은 무게로 셌어요.`,
    noHour: " 태어난 시를 몰라 시주는 빼고 셌어요.",
    hidden: " 글자 속에 숨은 기운(지장간)은 숫자에 넣지 않았어요.",
    groupCount: (g) => `${g.word} · ${g.count}글자 · ${g.percent}%`,
    places: (g) => g.places,
    missing: missingLine,
    closing: "많고 적음은 좋고 나쁨이 아니라 기운이 어느 쪽으로 기울었는지를 보여 줘요.",
  },
  luck: {
    title: "대운과 세운",
    lead: "대운은 10년마다, 세운은 한 해마다 바뀌는 흐름이에요. 글자 아래는 나와의 관계 이름(십성)이에요.",
    viewsLabel: "대운과 세운 보기",
    views: { daewoon: "대운 · 10년", seun: "세운 · 1년" },
    noLuck: "태어난 해나 달의 기둥이 확실하지 않아 대운은 세우지 않았어요.",
    daewoonList: "대운, 10년마다",
    seunList: "세운, 한 해마다",
    now: "지금",
    currentDaewoon: ", 지금 대운",
    currentSeun: ", 지금 세운",
    stemPrefix: "천간 ",
    branchPrefix: "지지 ",
    when: (from, approximate) => (from ? `${approximate ? "약 " : ""}${from.getUTCFullYear()}.${from.getUTCMonth() + 1}~` : "시기 모름"),
    age: (age) => `만 ${age}세`,
    approximateNote: "태어난 시를 몰라 대운이 바뀌는 때는 앞뒤로 몇 달 달라질 수 있어요.",
    year: (year) => `${year}년`,
  },
  criteria: {
    title: "적용한 기준",
    changesBadge: (count) => `달라질 수 있는 점 ${count}`,
    hint: (chart) => [chart.correctedLocalTime ? `보정 시각 ${chart.correctedLocalTime}` : "시간 모름", `${chart.input.place.name} 기준`].join(" · "),
    applied: "이 명식에서는",
    changes: "달라질 수 있는 점",
    rules: "계산 기준",
    groups: criteriaGroups,
  },
};
