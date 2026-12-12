import type { ReactNode } from "react";
import type { SajuReadingIntl } from "@/lib/ai/schemasIntl";
import { Disclaimer, NextOffer, ReadingHead, Section, type ChapterCopy, type Offer } from "./parts";
import s from "./chapter.en.module.css";

/**
 * An English Four Pillars (Saju) reading (plan 2026-12-07 task 8.3, design 8): At a glance first (the reading's own glance:
 * what goes well, what to watch, something to try, this year and one thing for it), the sections in the reading's order, the
 * sign to notice, the follow-up questions, the disclaimer, then one next offer (design 4: compatibility after the chart, 2027
 * after the grade card; chapterView.ts nextOfferFor).
 * No score, no chart here (the chart has its own page), no PDF or share in v1.
 */
export function EnSajuReading({
  copy,
  name,
  createdAt,
  reading,
  offer,
  followUp,
}: {
  copy: ChapterCopy;
  /** the product's English name (messages/en/products.json) */
  name: string;
  createdAt: number;
  reading: SajuReadingIntl;
  /** the one next offer, or none */
  offer: Offer | null;
  /** the follow-up questions (EnChapterFollowUp) */
  followUp?: ReactNode;
}) {
  const glance = reading.glance;
  const rows = [
    [copy.glance.goesWell, glance.goesWell],
    [copy.glance.watchOut, glance.watchOut],
    [copy.glance.remedy, glance.remedy],
    [copy.glance.thisYear, glance.thisYear],
    [copy.glance.thisYearAction, glance.thisYearAction],
  ] as const;
  return (
    <article className={s.reading}>
      <ReadingHead copy={copy} eyebrow={name} title={copy.title} createdAt={createdAt} />
      <section className={s.card} aria-labelledby="glance-title">
        <h2 id="glance-title" className={s.sectionTitle}>
          {copy.glance.title}
        </h2>
        <dl className={s.terms}>
          {rows.map(([term, text]) => (
            <div key={term}>
              <dt className={s.term}>{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      {reading.sections.map((section, i) => (
        <Section key={`${i}-${section.heading}`} section={section} id={`section-${i + 1}`} />
      ))}
      <Section section={reading.observation} id="observation" />
      {followUp}
      <Disclaimer copy={copy} />
      <NextOffer copy={copy} offer={offer} />
    </article>
  );
}
