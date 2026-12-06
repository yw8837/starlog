"use client";

import { branchElement, stemElement, type SajuChart } from "@starlog/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { KO_CHART_TEXT, type ChartText } from "@/lib/saju/chartText";
import { annualView, luckView } from "@/lib/sajuLuckView";
import { ELEMENT_KEY } from "./elements";
import s from "./LuckTimeline.module.css";

type View = "daewoon" | "seun";

/** A 간지 as two small tiles in their elements' colours, its reading under them. */
function Ganzhi({ gz, ko, text }: { gz: string; ko: string; text: ChartText }) {
  const stem = gz.charAt(0);
  const branch = gz.charAt(1);
  return (
    <>
      <span className={s.tiles}>
        <span className={s.tile} data-el={ELEMENT_KEY[stemElement(stem)]}>
          {stem}
        </span>
        <span className={s.tile} data-el={ELEMENT_KEY[branchElement(branch)]}>
          {branch}
        </span>
      </span>
      <span className={s.ko}>{text.reading(gz, ko)}</span>
    </>
  );
}

function Gods({ stemGod, branchGod, text }: { stemGod: string; branchGod: string; text: ChartText }) {
  return (
    <span className={s.gods}>
      <span>
        <span className="sr-only">{text.luck.stemPrefix}</span>
        {text.tenGod(stemGod)}
      </span>
      <span>
        <span className="sr-only">{text.luck.branchPrefix}</span>
        {text.tenGod(branchGod)}
      </span>
    </span>
  );
}

const nowBadge = (text: ChartText) => (
  <span className={s.badge} aria-hidden="true">
    {text.luck.now}
  </span>
);

/**
 * 대운과 세운: every 대운 the engine gives as a row of cards (the current one marked 지금 and scrolled into view) and the
 * 세운 in force with the two years after it, behind one toggle. Dates, the current cycle and the year are the readings'
 * (lib/sajuLuckView.ts); the labels under the glyphs are ten gods only, no reading of what a cycle brings. `now` waits for
 * the browser's clock (null: nothing shown), so a page rendered elsewhere never shows another day's cycle.
 */
export function LuckTimeline({ chart, now: fixedNow, text = KO_CHART_TEXT }: { chart: SajuChart; now?: number | null; text?: ChartText }) {
  const l = text.luck;
  const [clock, setClock] = useState<number | null>(null);
  useEffect(() => {
    if (fixedNow === undefined) setClock(Date.now());
  }, [fixedNow]);
  const now = fixedNow === undefined ? clock : fixedNow;
  const [view, setView] = useState<View>("daewoon");
  const luck = useMemo(() => (now === null ? null : luckView(chart, now)), [chart, now]);
  const years = useMemo(() => (now === null ? [] : annualView(chart, now)), [chart, now]);
  const shown: View = luck ? view : "seun";

  // The current 대운 in the middle of its row, without moving the page.
  const row = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = row.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [luck, shown]);

  if (now === null) return null;

  return (
    <section className={s.box} aria-labelledby="luck-title">
      <h2 id="luck-title" className={s.title}>
        {l.title}
      </h2>
      <p className={s.lead}>{l.lead}</p>
      {luck ? (
        <Segmented<View>
          label={l.viewsLabel}
          options={[
            { value: "daewoon", label: l.views.daewoon },
            { value: "seun", label: l.views.seun },
          ]}
          value={shown}
          onChange={setView}
        />
      ) : (
        <p className={s.note}>{l.noLuck}</p>
      )}

      {luck && shown === "daewoon" ? (
        <>
          <ol ref={row} className={s.row} aria-label={l.daewoonList}>
            {luck.cycles.map((c) => (
              <li key={c.gz} className={c.current ? `${s.card} ${s.current}` : s.card} aria-current={c.current ? "true" : undefined}>
                {c.current ? nowBadge(text) : null}
                <span className={s.when}>{l.when(c.from, luck.approximate)}</span>
                {c.startAge !== null ? <span className={s.age}>{l.age(c.startAge)}</span> : null}
                <Ganzhi gz={c.gz} ko={c.ko} text={text} />
                <Gods stemGod={c.stemGod} branchGod={c.branchGod} text={text} />
                {c.current ? <span className="sr-only">{l.currentDaewoon}</span> : null}
              </li>
            ))}
          </ol>
          {luck.approximate ? <p className={s.note}>{l.approximateNote}</p> : null}
        </>
      ) : (
        <ol className={`${s.row} ${s.years}`} aria-label={l.seunList}>
          {years.map((y) => (
            <li key={y.year} className={y.current ? `${s.card} ${s.current}` : s.card} aria-current={y.current ? "true" : undefined}>
              {y.current ? nowBadge(text) : null}
              <span className={s.when}>{l.year(y.year)}</span>
              <Ganzhi gz={y.gz} ko={y.ko} text={text} />
              <Gods stemGod={y.stemGod} branchGod={y.branchGod} text={text} />
              {y.current ? <span className="sr-only">{l.currentSeun}</span> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
