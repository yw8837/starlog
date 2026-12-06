import { Button } from "@/components/ui/Button";
import { KO_CHART_TEXT, type ChartText } from "@/lib/saju/chartText";
import { BalanceCard } from "./BalanceCard";
import { ChartCriteria } from "./ChartCriteria";
import { ChartTable } from "./ChartTable";
import { GradeMini } from "./GradeMini";
import { LuckTimeline } from "./LuckTimeline";
import { NameChips } from "./NameChips";
import { RelationChips } from "./RelationChips";
import type { ChartResult } from "./useSajuChart";
import s from "./ChartPanel.module.css";

/**
 * Pillars, the names they carry, 오행과 나의 힘 with the 개운 line, 대운과 세운, and the applied criteria for one computed chart (or why it
 * could not be computed). `gradeCard`: the free 명식 (/saju/chart) ends with 이 명식의 올해 등급; a reading's chapter or a partner's
 * chart does not (the grade card reads the device's own profile). `text`: the screen's words (lib/saju/chartText.ts), Korean
 * by default; with `chips` false (English) the 신살 and 합충 chips, Korean-only, are left out.
 */
export function ChartPanel({ result, gradeCard = false, text = KO_CHART_TEXT }: { result: ChartResult | null; gradeCard?: boolean; text?: ChartText }) {
  let content;
  if (result && "chart" in result) {
    content = (
      <>
        <ChartTable chart={result.chart} title={text.panel.title} text={text} />
        {/* keyed by the birth data, so an open chip closes when another chart comes in */}
        {text.chips ? <NameChips key={JSON.stringify(result.chart.input)} chart={result.chart} /> : null}
        {text.chips ? <RelationChips key={`relations-${JSON.stringify(result.chart.input)}`} chart={result.chart} /> : null}
        <BalanceCard chart={result.chart} note={text.panel.gaeun(result.chart)} text={text} />
        <LuckTimeline chart={result.chart} text={text} />
        <ChartCriteria chart={result.chart} text={text} />
        {gradeCard ? <GradeMini chart={result.chart} /> : null}
      </>
    );
  } else if (result) {
    content = (
      <div className={s.failed} role="alert">
        <p>{text.panel.failed(result.error)}</p>
        <Button href={text.panel.retryHref} variant="secondary" size="md">
          {text.panel.retry}
        </Button>
      </div>
    );
  } else {
    content = <div className={s.placeholder} aria-hidden="true" />;
  }
  return <div className={s.panel}>{content}</div>;
}
