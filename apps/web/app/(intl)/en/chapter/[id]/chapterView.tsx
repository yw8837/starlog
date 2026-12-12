import type { ReactNode } from "react";
import {
  DeepTarotReadingIntlSchema,
  MatchReadingIntlSchema,
  NewYearReadingIntlSchema,
  SajuReadingIntlSchema,
  TarotReadingIntlSchema,
} from "@/lib/ai/schemasIntl";
import { EnDeepTarotReading, EnMatchReading, EnNewYearReading, EnTarotReading } from "./EnPremiumReading";
import { EnSajuReading } from "./EnSajuReading";
import type { ChapterCopy, Offer, OfferId, OfferLinks } from "./parts";

/** The kinds the English chapter shows. */
export type ChapterKind = "saju" | "tarot" | "newyear-2027" | "match" | "tarot-deep";

/**
 * The entry a purchase came from (design 4's table), carried as `?from=` on the way back from checkout and on to the chapter:
 * never birth details, only which screen. A reading opened from the account's list has none.
 */
export const CHAPTER_FROM = ["chart", "grade", "now", "birth-card"] as const;
export type ChapterFrom = (typeof CHAPTER_FROM)[number];
export const chapterFrom = (value: unknown): ChapterFrom | undefined =>
  typeof value === "string" && (CHAPTER_FROM as readonly string[]).includes(value) ? (value as ChapterFrom) : undefined;

/**
 * The one next offer after a reading (design 4): saju from the chart offers compatibility, from the grade card the 2027
 * reading; the three-card tarot reading (from /en/now) offers deep tarot; the 2027 reading (the birth card's purchase)
 * offers compatibility on its own, since the 2027 reading is already bought (the set is offered where the 2027 reading is
 * bought, EnPremiumStart); compatibility offers the 2027 reading, as the Korean premium readings offer each other; deep tarot
 * offers nothing.
 */
export function nextOfferFor(kind: ChapterKind, from?: ChapterFrom): OfferId | null {
  switch (kind) {
    case "saju":
      return from === "grade" ? "newyear-2027" : "match";
    case "tarot":
      return "tarot-deep";
    case "newyear-2027":
      return "match";
    case "match":
      return "newyear-2027";
    default:
      return null;
  }
}

export interface ChapterViewInput {
  chapter: Record<string, unknown>;
  createdAt: number;
  copy: ChapterCopy;
  names: Readonly<Record<ChapterKind, string>>;
  offers: OfferLinks;
  from?: ChapterFrom;
  /** the follow-up questions for this kind, or nothing (a reading shown where none can be asked) */
  followUp?: (kind: ChapterKind) => ReactNode;
}

/** The view of a chapter; "unknown" for a kind this page does not show, "unreadable" for a reading without its English shape. */
export type ChapterView = { ok: true; node: ReactNode } | { ok: false; reason: "unknown" | "unreadable" };

const text = (v: unknown) => (typeof v === "string" ? v : "");

export function chapterView({ chapter, createdAt, copy, names, offers, from, followUp }: ChapterViewInput): ChapterView {
  const kind = chapter.kind;
  const offerOf = (k: ChapterKind): Offer | null => {
    const id = nextOfferFor(k, from);
    return id ? { id, name: names[id], href: offers[id] } : null;
  };
  const shown = (node: ReactNode | null): ChapterView => (node ? { ok: true, node } : { ok: false, reason: "unreadable" });
  switch (kind) {
    case "saju": {
      const r = SajuReadingIntlSchema.safeParse(chapter.reading);
      return shown(r.success ? <EnSajuReading copy={copy} name={names.saju} createdAt={createdAt} reading={r.data} offer={offerOf("saju")} followUp={followUp?.("saju")} /> : null);
    }
    case "tarot": {
      const r = TarotReadingIntlSchema.safeParse(chapter.reading);
      return shown(
        r.success ? <EnTarotReading copy={copy} name={names.tarot} createdAt={createdAt} question={text(chapter.question)} reading={r.data} offer={offerOf("tarot")} followUp={followUp?.("tarot")} /> : null,
      );
    }
    case "newyear-2027": {
      const r = NewYearReadingIntlSchema.safeParse(chapter.reading);
      return shown(
        r.success ? <EnNewYearReading copy={copy} name={names["newyear-2027"]} createdAt={createdAt} reading={r.data} offer={offerOf("newyear-2027")} followUp={followUp?.("newyear-2027")} /> : null,
      );
    }
    case "match": {
      const r = MatchReadingIntlSchema.safeParse(chapter.reading);
      const label = text(chapter.partnerLabel) || undefined;
      return shown(
        r.success ? <EnMatchReading copy={copy} name={names.match} createdAt={createdAt} partnerLabel={label} reading={r.data} offer={offerOf("match")} followUp={followUp?.("match")} /> : null,
      );
    }
    case "tarot-deep": {
      const r = DeepTarotReadingIntlSchema.safeParse(chapter.reading);
      return shown(
        r.success ? <EnDeepTarotReading copy={copy} name={names["tarot-deep"]} createdAt={createdAt} question={text(chapter.question)} reading={r.data} followUp={followUp?.("tarot-deep")} /> : null,
      );
    }
    default:
      return { ok: false, reason: "unknown" };
  }
}
