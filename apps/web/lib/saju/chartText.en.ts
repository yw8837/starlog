import { sajuGlossary, type PillarKey, type SajuAnyNoteFact, type SajuPolicy, type SajuWarningFact } from "@starlog/core";
import type { MessageValues } from "@/lib/i18n/format";
import type enChart from "@/lib/i18n/messages/en/chart.json";
import { localePath } from "@/lib/i18n/paths";
import type { Leaves } from "@/lib/i18n/shape";
import type { TenGodGroup } from "@/lib/sajuBalance";
import { scarceElements } from "@/lib/sajuEnrichment";
import type { ChartText } from "./chartText";

/**
 * The chart in English (plan 2026-12-02 Stage 5.2): the words of messages/en/chart.json through the page's t(), and the
 * Ten God, stem, branch and element names of @starlog/core's English saju terms (packages/core/src/i18n/data/en.json).
 * Warnings and notes are worded from the engine's facts (`warningFacts[i]` for `warnings[i]`, `allNoteFacts[i]` for
 * `notes[i]`), never from its Korean sentences; the birthplace is the label the screen looks up from the saved form's
 * `placeId` (INTL_PLACES), never `chart.input.place.name`, which can be Korean. English pages only: build it in the client
 * view that renders ChartPanel (`makeEnChartText(useT("chart"), { placeLabel })`), once the namespace is registered.
 */

export type ChartMessageKey = Leaves<typeof enChart>;
export type ChartT = (key: ChartMessageKey, values?: MessageValues) => string;

export interface EnChartOptions {
  /** The birthplace's English name, from the saved form's `placeId`; without it the chart names no place. */
  placeLabel?: string | null;
}

const PILLAR_ORDER: readonly PillarKey[] = ["year", "month", "day", "hour"];
/** Each ten god's group, as lib/sajuBalance.ts groups them. */
const GOD_GROUP: Readonly<Record<string, TenGodGroup>> = {
  비견: "비겁", 겁재: "비겁", 식신: "식상", 상관: "식상", 편재: "재성", 정재: "재성", 편관: "관성", 정관: "관성", 편인: "인성", 정인: "인성",
};

const pad = (n: number) => String(n).padStart(2, "0");
const utcDay = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day));
const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const MONTH_DAY = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const FULL_DATE = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const AND = new Intl.ListFormat("en", { type: "conjunction" });
const OR = new Intl.ListFormat("en", { type: "disjunction" });

/** A key built from a fact's value (`notes.clock.LMT`): the JSON has one for every value the engine gives. */
const key = (k: string) => k as ChartMessageKey;

export function makeEnChartText(t: ChartT, { placeLabel = null }: EnChartOptions = {}): ChartText {
  const en = sajuGlossary("en");
  const tenGod = (god: string) => (god === "일간" ? en.terms.dayMaster : (en.tenGods[god as keyof typeof en.tenGods] ?? god));
  const reading = (chars: string) => [...chars].map((g) => en.stems[g] ?? en.branches[g] ?? g).join(" ");
  /** "丙辰 (Yang Fire Dragon)" */
  const glyphs = (gz: string) => t("table.glyphs", { glyphs: gz, reading: reading(gz) });
  const pillarName = (k: PillarKey) => t(key(`pillars.${k}`));
  const amount = (unit: "hours" | "minutes" | "seconds", n: number) => t(key(`amount.${unit}`), { n });
  const gap = (minutes: number) => (minutes === 0 ? t("warnings.gapUnder") : amount("minutes", minutes));
  /** "the Month Pillar would be 丙辰 (Yang Fire Dragon) and the Day Pillar 癸巳 (Yin Water Snake)" */
  const pillarPhrase = (pillars: Partial<Record<PillarKey, string[]>>) =>
    AND.format(
      PILLAR_ORDER.filter((k) => pillars[k]?.length).map((k, i) =>
        t(i === 0 ? "phrase.first" : "phrase.next", { pillar: pillarName(k), value: OR.format(pillars[k]!.map(glyphs)) }),
      ),
    );

  function warning(f: SajuWarningFact): string {
    switch (f.code) {
      case "PRE_1908":
        return t("warnings.pre1908");
      case "AMBIGUOUS_CIVIL_TIME":
        return t(f.dst ? "warnings.ambiguousDst" : "warnings.ambiguous");
      case "DST_BOUNDARY": {
        const pillars = pillarPhrase(f.pillars);
        const kasi = !f.kasiDst
          ? t("warnings.dstNotYet", { pillars })
          : f.edge === "start"
            ? t("warnings.dstStarts", { hour: pad(f.kasiDstStartHour ?? 0), pillars })
            : t("warnings.dstStill", { pillars });
        return t("warnings.dstBoundary", { edge: t(f.edge === "start" ? "warnings.edgeStart" : "warnings.edgeEnd"), year: String(f.year), reading: kasi });
      }
      case "TERM_BOUNDARY":
        return t("warnings.term", {
          span: f.windowSeconds % 60 === 0 ? amount("minutes", f.windowSeconds / 60) : amount("seconds", f.windowSeconds),
          term: t(key(`terms.${f.termIndex}`)),
          date: MONTH_DAY.format(utcDay(2000, f.month, f.day)),
          time: f.localTime,
          // 입춘 (index 2) moves the year pillar too
          pillars: t(f.termIndex === 2 ? "warnings.termYearMonth" : "warnings.termMonth"),
        });
      case "PILLAR_AMBIGUOUS":
        return t("warnings.pillarAmbiguous", { pillar: pillarName(f.pillar), before: glyphs(f.before), after: glyphs(f.after), time: f.switchesAt, afterGlyphs: f.after });
      case "DAY_PILLAR_WINDOW":
        return f.dayOffset < 0
          ? t("warnings.dayWindowBefore", { from: f.from, to: f.to, pillar: glyphs(f.dayPillar) })
          : t("warnings.dayWindowAfter", { from: f.from, pillar: glyphs(f.dayPillar) });
      case "JASI_DAY_PILLAR":
        return [
          t("warnings.jasi", { time: f.correctedLocalTime, pillar: glyphs(f.nextDayPillar) }),
          ...(f.hourBoundary ? [t("warnings.jasiHour", { gap: gap(f.hourBoundary.minutes), pillars: pillarPhrase(f.hourBoundary.pillars) })] : []),
          ...(f.midnight ? [t("warnings.jasiMidnight", { gap: gap(f.midnight.minutes), pillars: pillarPhrase(f.midnight.pillars) })] : []),
        ].join(" ");
      case "HOUR_BOUNDARY": {
        const head = t("warnings.hour", {
          time: f.correctedLocalTime,
          gap: gap(f.minutes),
          boundary: `${pad(f.boundaryHour)}:00`,
          side: t(f.side === "after" ? "warnings.earlier" : "warnings.later"),
          pillars: pillarPhrase(f.pillars),
        });
        return f.nextDayPillar === null ? head : `${head} ${t("warnings.hourNextDay", { pillar: glyphs(f.nextDayPillar) })}`;
      }
      case "DAY_BOUNDARY":
        return t("warnings.day", { time: f.correctedLocalTime, gap: gap(f.minutes), pillars: pillarPhrase(f.pillars) });
      case "LEAP_MONTH_UNKNOWN": {
        const [year, month, day] = f.leapSolarDate.split("-").map(Number) as [number, number, number];
        return t("warnings.leap", { month: String(f.lunarMonth), year: String(f.lunarYear), date: FULL_DATE.format(utcDay(year, month, day)), pillars: pillarPhrase(f.pillars) });
      }
    }
  }

  function note(f: SajuAnyNoteFact): string {
    switch (f.code) {
      case "DST_SHIFT":
        return t("notes.dst", { amount: f.minutes % 60 === 0 ? amount("hours", f.minutes / 60) : amount("minutes", f.minutes) });
      case "ERA_STANDARD":
        return t("notes.eraStandard", { offset: `${Math.floor(f.standardOffsetMinutes / 60)}:${pad(f.standardOffsetMinutes % 60)}` });
      case "CLOCK_SHIFT": {
        const shift = amount("minutes", Math.abs(f.minutes));
        const time = f.dayOffset < 0 ? t("notes.dayBefore", { time: f.correctedLocalTime }) : f.dayOffset > 0 ? t("notes.dayAfter", { time: f.correctedLocalTime }) : f.correctedLocalTime;
        return t("notes.clockShift", {
          how: t(key(`notes.clock.${f.clock}`)),
          amount: f.approximate ? t("notes.about", { amount: shift }) : shift,
          direction: t(f.minutes < 0 ? "notes.earlier" : "notes.later"),
          time,
        });
      }
      case "TIME_UNKNOWN":
        return t("notes.timeUnknown");
      case "DAY_PILLAR_BY_DATE":
        return [
          t("notes.dayByDate"),
          ...f.windows.map((w) => (w.dayOffset < 0 ? t("notes.dayByDateBefore", { from: w.from, to: w.to }) : t("notes.dayByDateAfter", { from: w.from }))),
        ].join(" ");
      case "LEAP_MONTH_ONLY":
        return t("notes.leapOnly", { year: String(f.lunarYear), month: String(f.lunarMonth), day: String(f.lunarDay) });
    }
  }

  const where = (longitude: number) =>
    placeLabel ? t("rules.where", { place: placeLabel, longitude: String(longitude) }) : t("rules.whereNoName", { longitude: String(longitude) });
  /** lib/sajuCriteria.ts policyLines, line for line. */
  const policyLines = (policy: SajuPolicy, longitude: number) => [
    t("rules.terms"),
    t(key(`rules.clock.${policy.clock}`), { where: where(longitude) }),
    t(policy.jasi === "SPLIT_NEXT_DAY_STEM" ? "rules.jasiSplit" : "rules.jasiNextDay"),
    ...(policy.applyHistoricalDst ? [t("rules.dst")] : []),
    t("rules.count"),
    t("rules.noHour"),
  ];
  const groupName = (group: TenGodGroup) => t(key(`groups.name.${group}`));

  return {
    chips: false,
    tenGod,
    tenGodPlain: (god) => t(key(`tenGods.${god}`)),
    stagePlain: (stage) => t(key(`stages.${stage}`)),
    reading: (gz) => reading(gz),
    panel: {
      title: t("panel.title"),
      retry: t("panel.retry"),
      retryHref: localePath("en", "/saju/new"),
      failed: (error) => t(key(`panel.failed.${error.field}`)),
      // lib/sajuEnrichment.ts gaeunLine: two colours at most, the habit of the first
      gaeun: (chart) => {
        const shown = scarceElements(chart).slice(0, 2);
        return t("panel.gaeun", { colors: AND.format(shown.map((s) => t(key(`panel.colors.${s.element}`)))), habit: t(key(`panel.habits.${shown[0]!.element}`)) });
      },
    },
    table: {
      caption: t("table.caption"),
      column: { hour: t("table.column.hour"), day: t("table.column.day"), month: t("table.column.month"), year: t("table.column.year") },
      stemRow: t("table.stemRow"),
      branchRow: t("table.branchRow"),
      element: (element) => t(key(`elements.${element}`)),
      dayMasterCell: t("table.dayMasterCell"),
      unknown: t("table.unknown"),
      dayPillar: t("table.dayPillar"),
      dayMaster: t("table.dayMaster"),
    },
    balance: {
      title: t("balance.title"),
      dayLabel: (stem, element) => t("balance.dayLabel", { stem, element: en.elements[element] }),
      word: (element) => en.elements[element],
      named: (element) => t(key(`elements.${element}`)),
      group: groupName,
      groupPlain: (group) => t(key(`groups.plain.${group}`)),
      elementsCaption: t("balance.elementsCaption"),
      visible: (count) => t("balance.visible", { count }),
      godsCaption: t("balance.godsCaption"),
      counted: (count) => t("balance.counted", { count }),
      elementsTable: {
        caption: t("balance.elementsTable.caption"),
        element: t("balance.elementsTable.element"),
        relation: t("balance.elementsTable.relation"),
        count: t("balance.elementsTable.count"),
      },
      godsTable: {
        caption: t("balance.godsTable.caption"),
        group: t("balance.godsTable.group"),
        element: t("balance.godsTable.element"),
        count: t("balance.godsTable.count"),
        share: t("balance.godsTable.share"),
      },
      radarLabel: (axes, total) =>
        t("balance.radarLabel", { total, list: axes.map((a) => t("balance.radarItem", { element: en.elements[a.element], group: groupName(a.group), count: a.count })).join(", ") }),
      donutLabel: (items, total) =>
        t("balance.donutLabel", { total, list: items.map((g) => t("balance.donutItem", { group: groupName(g.group), element: en.elements[g.element], percent: g.percent })).join(", ") }),
      donutUnit: t("balance.donutUnit"),
      more: t("balance.more"),
      basis: (visible, total) => t("balance.basis", { visible, total }),
      noHour: ` ${t("balance.noHour")}`,
      hidden: ` ${t("balance.hidden")}`,
      groupCount: (g) => t("balance.groupCount", { element: en.elements[g.element], count: g.count, percent: g.percent }),
      // lib/sajuBalance.ts groupShares: each stem but the day master's, then each branch, in pillar order
      places: (g, chart) =>
        PILLAR_ORDER.flatMap((k) => {
          const p = chart.pillars[k];
          if (!p) return [];
          const pillar = t(key(`table.column.${k}`));
          return [
            ...(k !== "day" && GOD_GROUP[p.stemGod] === g.group ? [t("balance.placeStem", { pillar, glyph: p.stem, god: tenGod(p.stemGod) })] : []),
            ...(GOD_GROUP[p.branchGod] === g.group ? [t("balance.placeBranch", { pillar, glyph: p.branch, god: tenGod(p.branchGod) })] : []),
          ];
        }),
      missing: (g) => t(g.hiddenOnly ? "balance.missingHidden" : "balance.missingNone", { surface: t(g.group === "비겁" ? "balance.missingSelf" : "balance.missingOther") }),
      closing: t("balance.closing"),
    },
    luck: {
      title: t("luck.title"),
      lead: t("luck.lead"),
      viewsLabel: t("luck.viewsLabel"),
      views: { daewoon: t("luck.views.daewoon"), seun: t("luck.views.seun") },
      noLuck: t("luck.noLuck"),
      daewoonList: t("luck.daewoonList"),
      seunList: t("luck.seunList"),
      now: t("luck.now"),
      currentDaewoon: t("luck.currentDaewoon"),
      currentSeun: t("luck.currentSeun"),
      stemPrefix: `${t("table.stemRow")} `,
      branchPrefix: `${t("table.branchRow")} `,
      when: (from, approximate) => (from ? t(approximate ? "luck.fromAbout" : "luck.from", { date: MONTH_YEAR.format(from) }) : t("luck.whenUnknown")),
      age: (age) => t("luck.age", { age }),
      approximateNote: t("luck.approximateNote"),
      year: (year) => String(year),
    },
    criteria: {
      title: t("criteria.title"),
      changesBadge: (count) => t("criteria.changesBadge", { count }),
      hint: (chart) =>
        [chart.correctedLocalTime ? t("criteria.correctedTime", { time: chart.correctedLocalTime }) : t("criteria.timeUnknown"), ...(placeLabel ? [t("criteria.basedOn", { place: placeLabel })] : [])].join(" · "),
      applied: t("criteria.applied"),
      changes: t("criteria.changes"),
      rules: t("criteria.rules"),
      // lib/sajuCriteria.ts criteriaGroups: with the time unknown, the leap-only note and the missing hour only (the day-pillar
      // windows come as DAY_PILLAR_WINDOW warnings); with it known, every note
      groups: (chart) => {
        const facts = chart.allNoteFacts ?? [];
        return {
          applied: chart.pillars.hour === null ? [...facts.filter((f) => f.code === "LEAP_MONTH_ONLY").map(note), t("notes.timeUnknown")] : facts.map(note),
          changes: (chart.warningFacts ?? []).map(warning),
          rules: policyLines(chart.policy, chart.input.place.longitude),
        };
      },
    },
  };
}
