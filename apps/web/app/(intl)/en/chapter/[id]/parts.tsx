import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { trackEn } from "@/lib/analytics.en";
import { formatMessage } from "@/lib/i18n/format";
import type chapterCopy from "@/lib/i18n/messages/en/chapter.json";
import s from "./chapter.en.module.css";

/**
 * The pieces every English reading view shares (plan 2026-12-07 tasks 8.3, 8.4; design 8): its head, a section, the
 * disclaimer and the one next offer. English only, a new composition (R7): nothing from the Korean chapter screen.
 */

export type ChapterCopy = typeof chapterCopy;
/** The products a next offer can name, and the address of each one's English page. */
export type OfferId = "match" | "newyear-2027" | "tarot-deep";
export type OfferLinks = Readonly<Record<OfferId, string>>;
/** A next offer as a view shows it: which product, its English name and its page. */
export type Offer = { id: OfferId; name: string; href: string };

/** The first sentence of a paragraph the reading wrote (the whole paragraph when it has one sentence). */
export function firstSentence(text: string): string {
  const trimmed = text.trim();
  return trimmed.match(/^[\s\S]+?[.!?](?=\s|$)/)?.[0] ?? trimmed;
}

const READ_ON = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function ReadingHead({ copy, eyebrow, title, createdAt, children }: { copy: ChapterCopy; eyebrow: string; title: string; createdAt: number; children?: ReactNode }) {
  return (
    <header className={s.head}>
      <p className={s.eyebrow}>{eyebrow}</p>
      <h1 className={s.title}>{title}</h1>
      {children}
      <p className={s.meta}>{formatMessage(copy.readOn, { date: READ_ON.format(createdAt) }, "en")}</p>
    </header>
  );
}

/**
 * "At a glance" at the top of a reading (design 8, owner's reading style): a few rows under code-owned English labels, each a
 * sentence the reading itself wrote (nothing new is generated for it).
 */
export function Glance({ copy, rows }: { copy: ChapterCopy; rows: ReadonlyArray<readonly [string, string]> }) {
  return (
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
  );
}

/** A heading and its paragraph, as a reading writes them. */
export function Section({ section, id }: { section: { heading: string; body: string }; id: string }) {
  return (
    <section className={s.card} aria-labelledby={id}>
      <h2 id={id} className={s.sectionTitle}>
        {section.heading}
      </h2>
      <p className={s.body}>{section.body}</p>
    </section>
  );
}

/** The copy rules' line at the end of every reading (design D8). */
export function Disclaimer({ copy }: { copy: ChapterCopy }) {
  return <p className={s.note}>{copy.disclaimer}</p>;
}

/** The one next offer at the foot of a result (design 4): a plain link to the product's English page, no price claim. */
export function NextOffer({ copy, offer }: { copy: ChapterCopy; offer: Offer | null }) {
  if (!offer) return null;
  const { id, name, href } = offer;
  return (
    <section className={s.card} aria-labelledby="next-offer-title" data-next-offer={id}>
      <h2 id="next-offer-title" className={s.sectionTitle}>
        {copy.next.title}
      </h2>
      <p className={s.subTitle}>{name}</p>
      <p>{copy.next[id]}</p>
      <Button href={href} variant="secondary" block trailing="→" onClick={() => trackEn("next_offer_click", { item_id: id })}>
        {copy.next.action}
      </Button>
    </section>
  );
}
