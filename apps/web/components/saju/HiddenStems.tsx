import { BRANCHES, BRANCHES_KO, STEMS, STEMS_KO, stemElement, type SajuChart } from "@starlog/core";
import { ELEMENT_KEY } from "./elements";
import s from "./HiddenStems.module.css";

type PillarKey = keyof SajuChart["pillars"];

/** As in ChartTable: the hour on the left, the year on the right. */
const COLUMNS: ReadonlyArray<[PillarKey, string]> = [["hour", "시주"], ["day", "일주"], ["month", "월주"], ["year", "연주"]];

const koOf = (stem: string) => STEMS_KO[STEMS.indexOf(stem as (typeof STEMS)[number])] ?? "";
const branchKo = (branch: string) => BRANCHES_KO[BRANCHES.indexOf(branch as (typeof BRANCHES)[number])] ?? "";

/** 지장간: the stems each branch holds, as the engine lists them (여기, 중기 where there is one, 본기). /manseryeok only. */
export function HiddenStems({ chart }: { chart: SajuChart }) {
  return (
    <section className={s.section} aria-labelledby="hidden-stems-title">
      <h2 id="hidden-stems-title" className={s.title}>
        지장간
      </h2>
      <p className={s.note}>아래 글자(지지) 안에 들어 있는 위 글자(천간)예요. 본기가 그 글자의 중심이에요.</p>
      <table className={s.table}>
        <caption className="sr-only">기둥마다 들어 있는 지장간</caption>
        <thead>
          <tr>
            {COLUMNS.map(([key, label]) => (
              <th key={key} scope="col">
                {label}
                {chart.pillars[key] ? <span className={s.branch}>{`${chart.pillars[key]!.branch} ${branchKo(chart.pillars[key]!.branch)}`}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {COLUMNS.map(([key]) => {
              const pillar = chart.pillars[key];
              return (
                <td key={key}>
                  {pillar ? (
                    <ul className={s.list}>
                      {pillar.hidden.map((h) => (
                        <li key={h.role} className={h.role === "본기" ? `${s.item} ${s.main}` : s.item}>
                          <span className={s.dot} data-el={ELEMENT_KEY[stemElement(h.stem)]} aria-hidden="true" />
                          <span>{`${h.stem} ${koOf(h.stem)}`}</span>
                          <span className={s.role}>{h.role}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className={s.unknown}>모름</span>
                  )}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </section>
  );
}
