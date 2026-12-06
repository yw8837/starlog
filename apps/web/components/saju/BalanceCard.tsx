import type { SajuChart } from "@starlog/core";
import { KO_CHART_TEXT, type ChartText } from "@/lib/saju/chartText";
import { elementAxes, groupShares } from "@/lib/sajuBalance";
import { ElementRadar } from "./ElementRadar";
import { TenGodDonut } from "./TenGodDonut";
import { ELEMENT_KEY } from "./elements";
import s from "./BalanceCard.module.css";

/**
 * 오행과 나의 힘 (owner 2026-10-23, after a competitor's 명식): how many visible glyphs each element has, as a radar, and
 * how the glyphs around the day master fall into the five ten-god groups, as a donut, with the 개운 line the 오행 bars
 * carried. Numbers only from lib/sajuBalance.ts (the readings' own); no 격국 or 신강·신약 label, which the engine does not
 * compute. 비율 자세히 보기 says how it was counted and what each group is, in plain words.
 */
export function BalanceCard({ chart, note, text = KO_CHART_TEXT }: { chart: SajuChart; note?: string; text?: ChartText }) {
  const b = text.balance;
  const axes = elementAxes(chart);
  const visible = axes.reduce((sum, a) => sum + a.count, 0);
  const { total, items } = groupShares(chart);
  const day = chart.dayMaster;

  return (
    <section className={s.card} aria-labelledby="balance-title">
      <div className={s.head}>
        <h2 id="balance-title" className={s.title}>
          {b.title}
        </h2>
        <p className={s.dayLabel}>{b.dayLabel(day.stem, day.element)}</p>
      </div>

      <div className={s.body}>
        <div className={s.charts}>
          <figure className={s.figure}>
            <figcaption className={s.caption}>
              <span className={s.captionTitle}>{b.elementsCaption}</span>
              <span className={s.captionSub}>{b.visible(visible)}</span>
            </figcaption>
            <ElementRadar axes={axes} total={visible} text={text} />
            <div className="sr-only">
              <table>
                <caption>{b.elementsTable.caption}</caption>
                <thead>
                  <tr>
                    <th scope="col">{b.elementsTable.element}</th>
                    <th scope="col">{b.elementsTable.relation}</th>
                    <th scope="col">{b.elementsTable.count}</th>
                  </tr>
                </thead>
                <tbody>
                  {axes.map((a) => (
                    <tr key={a.element}>
                      <td>{b.named(a.element)}</td>
                      <td>{b.group(a.group)}</td>
                      <td>{a.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </figure>

          <figure className={s.figure}>
            <figcaption className={s.caption}>
              <span className={s.captionTitle}>{b.godsCaption}</span>
              <span className={s.captionSub}>{b.counted(total)}</span>
            </figcaption>
            <div className={s.donutBody}>
              <TenGodDonut items={items} total={total} text={text} />
              <ul className={s.legend} aria-hidden="true">
                {items.map((g) => (
                  <li key={g.group} className={s.legendRow} data-el={ELEMENT_KEY[g.element]} data-empty={g.count === 0 ? "" : undefined}>
                    <span className={s.legendDot} />
                    <span className={s.legendName}>{b.group(g.group)}</span>
                    <span className={s.legendWord}>{b.word(g.element)}</span>
                    <span className={s.legendPercent}>{`${g.percent}%`}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="sr-only">
              <table>
                <caption>{b.godsTable.caption}</caption>
                <thead>
                  <tr>
                    <th scope="col">{b.godsTable.group}</th>
                    <th scope="col">{b.godsTable.element}</th>
                    <th scope="col">{b.godsTable.count}</th>
                    <th scope="col">{b.godsTable.share}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((g) => (
                    <tr key={g.group}>
                      <td>{b.group(g.group)}</td>
                      <td>{b.named(g.element)}</td>
                      <td>{g.count}</td>
                      <td>{`${g.percent}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </figure>
        </div>

        {note ? <p className={s.note}>{note}</p> : null}

        <details className={s.more}>
          <summary className={s.summary}>
            <span>{b.more}</span>
            <svg className={s.chevron} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
            </svg>
          </summary>
          <div className={s.moreBody}>
            <p>
              {b.basis(visible, total)}
              {chart.pillars.hour ? "" : b.noHour}
              {b.hidden}
            </p>
            <ul className={s.groups}>
              {items.map((g) => (
                <li key={g.group} className={s.group} data-el={ELEMENT_KEY[g.element]}>
                  <p className={s.groupHead}>
                    <span className={s.groupName}>{b.groupPlain(g.group)}</span>
                    <span className={s.groupCount}>{b.groupCount(g)}</span>
                  </p>
                  <p className={s.groupPlaces}>{g.count > 0 ? b.places(g, chart).join(" · ") : b.missing(g)}</p>
                </li>
              ))}
            </ul>
            <p>{b.closing}</p>
          </div>
        </details>
      </div>
    </section>
  );
}
