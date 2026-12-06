import type { SajuChart } from "@starlog/core";
import { KO_CHART_TEXT, type ChartText } from "@/lib/saju/chartText";
import s from "./ChartCriteria.module.css";

type ChartCriteriaProps = {
  chart: SajuChart;
  text?: ChartText;
};

function Group({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <section className={s.group}>
      <h3 className={s.groupTitle}>{title}</h3>
      <ul className={s.list}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

/** "적용한 기준": what this chart assumed and where it could differ, in a calm disclosure (closed by default). */
export function ChartCriteria({ chart, text = KO_CHART_TEXT }: ChartCriteriaProps) {
  const c = text.criteria;
  const { applied, changes, rules } = c.groups(chart);
  const hint = c.hint(chart);

  return (
    <details className={s.criteria}>
      <summary className={s.summary}>
        <span className={s.summaryText}>
          <span className={s.summaryRow}>
            <span className={s.summaryTitle}>{c.title}</span>
            {changes.length > 0 ? <span className={s.badge}>{c.changesBadge(changes.length)}</span> : null}
          </span>
          <span className={s.hint}>{hint}</span>
        </span>
        <svg className={s.chevron} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
        </svg>
      </summary>

      <div className={s.body}>
        <Group title={c.applied} lines={applied} />
        <Group title={c.changes} lines={changes} />
        <section className={s.group}>
          <h3 className={s.groupTitle}>{c.rules}</h3>
          <ul className={s.list}>
            {rules.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      </div>
    </details>
  );
}
