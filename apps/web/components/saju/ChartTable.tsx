import { branchElement, stemElement, type Pillar, type SajuChart } from "@starlog/core";
import { KO_CHART_TEXT, type ChartText } from "@/lib/saju/chartText";
import { ELEMENT_KEY } from "./elements";
import s from "./ChartTable.module.css";

type ChartTableProps = {
  chart: SajuChart;
  /** Heading shown above the table. */
  title?: string;
  text?: ChartText;
};

type PillarKey = keyof SajuChart["pillars"];

// Traditional order: read right to left, so the hour pillar sits on the left and the year on the right.
const COLUMNS: readonly PillarKey[] = ["hour", "day", "month", "year"];

function Glyph({ char, reading, element, row, isDayMaster, text }: { char: string; reading: string; element: ReturnType<typeof stemElement>; row: string; isDayMaster?: boolean; text: ChartText }) {
  return (
    <span className={isDayMaster ? `${s.tile} ${s.dayMaster}` : s.tile} data-el={ELEMENT_KEY[element]}>
      <span className="sr-only">{`${row} `}</span>
      <span className={s.hanja}>{char}</span>
      <span className={s.ko}>{reading}</span>
      <span className="sr-only">{`, ${text.table.element(element)}`}</span>
    </span>
  );
}

function StemCell({ pillar, isDay, text }: { pillar: Pillar; isDay: boolean; text: ChartText }) {
  return (
    <td className={isDay ? `${s.cell} ${s.dayCell}` : s.cell}>
      <span className={isDay ? `${s.god} ${s.godDay}` : s.god}>{isDay ? text.table.dayMasterCell : text.tenGod(pillar.stemGod)}</span>
      <Glyph char={pillar.stem} reading={text.reading(pillar.stem, pillar.ko.charAt(0))} element={stemElement(pillar.stem)} row={text.table.stemRow} isDayMaster={isDay} text={text} />
    </td>
  );
}

function BranchCell({ pillar, isDay, text }: { pillar: Pillar; isDay: boolean; text: ChartText }) {
  return (
    <td className={isDay ? `${s.cell} ${s.dayCell}` : s.cell}>
      <Glyph char={pillar.branch} reading={text.reading(pillar.branch, pillar.ko.charAt(1))} element={branchElement(pillar.branch)} row={text.table.branchRow} text={text} />
      <span className={s.god}>{text.tenGod(pillar.branchGod)}</span>
    </td>
  );
}

/**
 * The four pillars as a real table: hanja large, hangul small, ten-god labels above the stems and
 * below the branches. An unknown hour shows one "모름" slot instead of invented glyphs.
 */
export function ChartTable({ chart, title = "명식", text = KO_CHART_TEXT }: ChartTableProps) {
  const { pillars, dayMaster } = chart;
  const day = pillars.day;

  return (
    <section className={s.chart} aria-labelledby="chart-title">
      <h2 id="chart-title" className={s.title}>
        {title}
      </h2>
      <table className={s.table}>
        <caption className="sr-only">{text.table.caption}</caption>
        <thead>
          <tr>
            {COLUMNS.map((key) => (
              <th key={key} scope="col" className={key === "day" ? `${s.head} ${s.headDay}` : s.head}>
                {text.table.column[key]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {COLUMNS.map((key) => {
              const pillar = pillars[key];
              if (!pillar) {
                return (
                  <td key={key} rowSpan={2} className={`${s.cell} ${s.unknownCell}`}>
                    <span className={s.unknown}>
                      <span className={s.unknownText}>{text.table.unknown}</span>
                    </span>
                  </td>
                );
              }
              return <StemCell key={key} pillar={pillar} isDay={key === "day"} text={text} />;
            })}
          </tr>
          <tr>
            {COLUMNS.map((key) => {
              const pillar = pillars[key];
              return pillar ? <BranchCell key={key} pillar={pillar} isDay={key === "day"} text={text} /> : null;
            })}
          </tr>
        </tbody>
      </table>

      <dl className={s.summary}>
        <div className={s.fact}>
          <dt>{text.table.dayPillar}</dt>
          <dd>
            <span className={s.factHanja}>{day.stem + day.branch}</span>
            {text.reading(day.stem + day.branch, day.ko)}
          </dd>
        </div>
        <div className={s.fact}>
          <dt>{text.table.dayMaster}</dt>
          <dd>
            <span className={s.factHanja}>{dayMaster.stem}</span>
            {text.reading(dayMaster.stem, dayMaster.ko)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
