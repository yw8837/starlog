import type { ReactNode } from "react";
import type { DeepTarotReadingIntl, MatchReadingIntl, NewYearReadingIntl, TarotReadingIntl } from "@/lib/ai/schemasIntl";
import { formatMessage } from "@/lib/i18n/format";
import { Disclaimer, firstSentence, Glance, NextOffer, ReadingHead, Section, type ChapterCopy, type Offer } from "./parts";
import s from "./chapter.en.module.css";

/**
 * The English paid readings in the chapter other than saju (plan 2026-12-07 tasks 8.2-8.4, design 8): the 2027 reading,
 * compatibility, deep tarot and the three-card tarot reading. Each opens with "At a glance" (sentences the reading wrote, under
 * code-owned labels), then follows the order its English shape (lib/ai/schemasIntl.ts) writes it, the follow-up questions
 * (EnChapterFollowUp) after the sign to notice, the disclaimer and at most one next offer (chapterView.ts nextOfferFor). No PDF,
 * share or partner screen in v1 (design 8).
 */
/** the follow-up questions (EnChapterFollowUp) */
type FollowUp = { followUp?: ReactNode };

export function EnNewYearReading({ copy, name, createdAt, reading, offer, followUp }: { copy: ChapterCopy; name: string; createdAt: number; reading: NewYearReadingIntl; offer: Offer | null } & FollowUp) {
  const { areas } = reading;
  return (
    <article className={s.reading}>
      <ReadingHead copy={copy} eyebrow={name} title={reading.title || name} createdAt={createdAt} />
      <Glance
        copy={copy}
        rows={[
          [copy.glance.theYear, firstSentence(reading.overview.body)],
          [copy.glance.carry, firstSentence(reading.closing.body)],
          [copy.glance.notice, firstSentence(reading.observation.body)],
        ]}
      />
      <Section section={reading.overview} id="overview" />
      <Section section={reading.luck} id="luck" />
      <section className={s.card} aria-labelledby="areas-title">
        <h2 id="areas-title" className={s.sectionTitle}>
          {areas.heading}
        </h2>
        {[areas.work, areas.money, areas.relations, areas.health].map((area) => (
          <div key={area.heading}>
            <h3 className={s.subTitle}>{area.heading}</h3>
            <p className={s.body}>{area.body}</p>
          </div>
        ))}
      </section>
      <section className={s.card} aria-labelledby="months-title">
        <h2 id="months-title" className={s.sectionTitle}>
          {copy.newyear.months}
        </h2>
        <ol className={s.list}>
          {reading.months.map((month) => (
            <li key={month.month}>
              <h3 className={s.subTitle}>{month.heading}</h3>
              <dl className={s.terms}>
                <dt className={s.term}>{copy.newyear.theme}</dt>
                <dd>{month.theme}</dd>
                <dt className={s.term}>{copy.newyear.step}</dt>
                <dd>{month.step}</dd>
              </dl>
            </li>
          ))}
        </ol>
      </section>
      <Section section={reading.closing} id="closing" />
      <Section section={reading.observation} id="observation" />
      {followUp}
      <Disclaimer copy={copy} />
      <NextOffer copy={copy} offer={offer} />
    </article>
  );
}

export function EnMatchReading({
  copy,
  name,
  createdAt,
  partnerLabel,
  reading,
  offer,
  followUp,
}: {
  copy: ChapterCopy;
  name: string;
  createdAt: number;
  /** the name the buyer gave the other person, if any */
  partnerLabel?: string;
  reading: MatchReadingIntl;
  offer: Offer | null;
} & FollowUp) {
  return (
    <article className={s.reading}>
      <ReadingHead copy={copy} eyebrow={copy.title} title={name} createdAt={createdAt}>
        {partnerLabel ? <p className={s.subTitle}>{formatMessage(copy.match.with, { name: partnerLabel }, "en")}</p> : null}
      </ReadingHead>
      <Glance
        copy={copy}
        rows={[
          [copy.glance.together, firstSentence(reading.together.body)],
          [copy.glance.avoid, firstSentence(reading.avoid.body)],
          [copy.glance.remedy, firstSentence(reading.action.body)],
          [copy.glance.notice, firstSentence(reading.observation.body)],
        ]}
      />
      <Section section={reading.dayMasters} id="day-masters" />
      <Section section={reading.elements} id="elements" />
      <Section section={reading.pillars} id="pillars" />
      <Section section={reading.luck} id="luck" />
      <section className={s.card} aria-labelledby="themes-title">
        <h2 id="themes-title" className={s.sectionTitle}>
          {copy.match.themes}
        </h2>
        <ul className={s.list}>
          {reading.themes.map((theme, i) => (
            <li key={`${i}-${theme.heading}`}>
              <h3 className={s.subTitle}>{theme.heading}</h3>
              <dl className={s.terms}>
                <dt className={s.term}>{copy.match.clash}</dt>
                <dd>{theme.clash}</dd>
                <dt className={s.term}>{copy.match.care}</dt>
                <dd>{theme.care}</dd>
              </dl>
            </li>
          ))}
        </ul>
      </section>
      <Section section={reading.together} id="together" />
      <Section section={reading.avoid} id="avoid" />
      <Section section={reading.action} id="action" />
      <Section section={reading.observation} id="observation" />
      {followUp}
      <Disclaimer copy={copy} />
      <NextOffer copy={copy} offer={offer} />
    </article>
  );
}

export function EnDeepTarotReading({ copy, name, createdAt, question, reading, followUp }: { copy: ChapterCopy; name: string; createdAt: number; question: string; reading: DeepTarotReadingIntl } & FollowUp) {
  return (
    <article className={s.reading}>
      <ReadingHead copy={copy} eyebrow={copy.title} title={name} createdAt={createdAt}>
        <Asked copy={copy} question={question} />
      </ReadingHead>
      <Glance
        copy={copy}
        rows={[
          [copy.glance.keyMessage, reading.verdict],
          [copy.glance.remedy, firstSentence(reading.action.body)],
          [copy.glance.notice, firstSentence(reading.observation.body)],
        ]}
      />
      <section className={s.card} aria-labelledby="cards-title">
        <h2 id="cards-title" className={s.sectionTitle}>
          {copy.deep.cards}
        </h2>
        <ol className={s.list}>
          {reading.positions.map((card, i) => (
            <li key={`${i}-${card.position}`}>
              <p className={s.term}>{card.position}</p>
              <h3 className={s.subTitle}>{card.heading}</h3>
              <p className={s.body}>{card.body}</p>
            </li>
          ))}
        </ol>
      </section>
      <Section section={reading.crossing} id="crossing" />
      <section className={s.card} aria-labelledby="axes-title">
        <h2 id="axes-title" className={s.sectionTitle}>
          {reading.axes.heading}
        </h2>
        {[reading.axes.vertical, reading.axes.horizontal].map((axis) => (
          <div key={axis.heading}>
            <h3 className={s.subTitle}>{axis.heading}</h3>
            <p className={s.body}>{axis.body}</p>
          </div>
        ))}
      </section>
      <Section section={reading.staff} id="staff" />
      <Section section={reading.timing} id="timing" />
      <Section section={reading.action} id="action" />
      <Section section={reading.observation} id="observation" />
      {followUp}
      <Disclaimer copy={copy} />
    </article>
  );
}

/** The question as asked, under its label (deep tarot and the three-card reading). */
function Asked({ copy, question }: { copy: ChapterCopy; question: string }) {
  return question ? (
    <dl className={s.terms}>
      <dt className={s.term}>{copy.deep.question}</dt>
      <dd>{question}</dd>
    </dl>
  ) : null;
}

/** A heading and its list of short lines, as the three-card reading writes them. */
function Lines({ id, heading, items, children }: { id: string; heading: string; items: readonly string[]; children?: ReactNode }) {
  return (
    <section className={s.card} aria-labelledby={id}>
      <h2 id={id} className={s.sectionTitle}>
        {heading}
      </h2>
      <ul className={s.list}>
        {items.map((item, i) => (
          <li key={`${i}-${item}`}>{item}</li>
        ))}
      </ul>
      {children}
    </section>
  );
}

/**
 * The English three-card tarot reading as the account keeps it (task 8.2's reading, opened here so the account's list can link
 * every paid reading): At a glance, the cards by position, then the reading's sections in its order; next offer deep tarot
 * (design 4, /en/now's row).
 */
export function EnTarotReading({
  copy,
  name,
  createdAt,
  question,
  reading,
  offer,
  followUp,
}: { copy: ChapterCopy; name: string; createdAt: number; question: string; reading: TarotReadingIntl; offer: Offer | null } & FollowUp) {
  return (
    <article className={s.reading}>
      <ReadingHead copy={copy} eyebrow={copy.title} title={name} createdAt={createdAt}>
        <Asked copy={copy} question={question} />
      </ReadingHead>
      <Glance
        copy={copy}
        rows={[
          [copy.glance.keyMessage, reading.verdict],
          [copy.glance.remedy, firstSentence(reading.action.body)],
          [copy.glance.notice, firstSentence(reading.observation.body)],
        ]}
      />
      <section className={s.card} aria-labelledby="cards-title">
        <h2 id="cards-title" className={s.sectionTitle}>
          {copy.tarot.cards}
        </h2>
        <ol className={s.list}>
          {reading.cards.map((card, i) => (
            <li key={`${i}-${card.position}`}>
              <p className={s.term}>{card.position}</p>
              <h3 className={s.subTitle}>{card.heading}</h3>
              <p className={s.body}>{card.body}</p>
            </li>
          ))}
        </ol>
      </section>
      <Section section={reading.connection} id="connection" />
      <Section section={reading.timing} id="timing" />
      <section className={s.card} aria-labelledby="scenarios-title">
        <h2 id="scenarios-title" className={s.sectionTitle}>
          {reading.scenarios.heading}
        </h2>
        {reading.scenarios.items.map((item, i) => (
          <div key={`${i}-${item.label}`}>
            <h3 className={s.subTitle}>{item.label}</h3>
            <p className={s.body}>{item.body}</p>
          </div>
        ))}
      </section>
      <Lines id="messages-title" heading={reading.messages.heading} items={reading.messages.items}>
        <p className={s.body}>{reading.messages.hint}</p>
      </Lines>
      <Lines id="avoid-title" heading={reading.avoid.heading} items={reading.avoid.items} />
      <Section section={reading.alternatives} id="alternatives" />
      <Section section={reading.action} id="action" />
      <Section section={reading.observation} id="observation" />
      {followUp}
      <Disclaimer copy={copy} />
      <NextOffer copy={copy} offer={offer} />
    </article>
  );
}
