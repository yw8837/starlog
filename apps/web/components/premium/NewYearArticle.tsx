import { Paper } from "@/components/tarot/Paper";
import r from "@/components/tarot/ReadingArticle.module.css";
import type { NewYearReadingData } from "@/lib/reading/types";
import { ProseSection } from "./DeepTarotArticle";

/** The sample's 이 샘플에 담긴 것 (실행안 D5): the fixed ids of the reading's parts and what each is called there. */
export const NEWYEAR_JUMPS = [
  { id: "year-overview", label: "한 해 큰 흐름" },
  { id: "year-luck", label: "지금의 10년" },
  { id: "year-areas", label: "일·돈·관계·몸과 생활" },
  { id: "year-lucky", label: "가볍게 돕는 것" },
  { id: "year-months", label: "1~12월 달마다" },
  { id: "year-closing", label: "한 해를 보내는 방법" },
] as const;

/**
 * The paid 2027 reading in its order: the year and the chart, the 10-year luck, the four areas, the
 * light helps, the twelve months (headings by code: "3월 · 계묘월 (6일 경칩부터)"), how to spend the
 * year and the first month's signal. The page's title is "2027년, <title>".
 */
export function NewYearArticle({ reading }: { reading: NewYearReadingData }) {
  const areas = [reading.areas.work, reading.areas.money, reading.areas.relations, reading.areas.health];
  return (
    <div className={r.article}>
      <Paper id="year-overview">
        <ProseSection section={reading.overview} />
      </Paper>
      <Paper id="year-luck">
        <ProseSection section={reading.luck} />
      </Paper>
      <Paper id="year-areas">
        <h2 className={r.heading}>{reading.areas.heading}</h2>
        {areas.map((section) => (
          <ProseSection key={section.heading} section={section} level={3} />
        ))}
      </Paper>
      <Paper id="year-lucky">
        <ProseSection section={reading.lucky} />
      </Paper>
      {reading.months.map((month, i) => (
        <Paper key={month.month} as="article" id={i === 0 ? "year-months" : undefined}>
          <ProseSection section={month} />
        </Paper>
      ))}
      <Paper id="year-closing">
        <ProseSection section={reading.closing} />
      </Paper>
      <Paper>
        <ProseSection section={reading.observation} />
      </Paper>
    </div>
  );
}
