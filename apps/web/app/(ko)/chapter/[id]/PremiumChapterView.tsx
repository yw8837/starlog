"use client";

import { useMemo, type ReactNode } from "react";
import { FamilyLink } from "@/components/funnel/FamilyLink";
import { MatchArticle } from "@/components/premium/MatchArticle";
import { CrossSpread } from "@/components/premium/CrossSpread";
import { DeepTarotArticle, deepJumpItems } from "@/components/premium/DeepTarotArticle";
import { NewYearArticle } from "@/components/premium/NewYearArticle";
import { ReportReading } from "@/components/report/ReportReading";
import { ChartPanel } from "@/components/saju/ChartPanel";
import { InputLine } from "@/components/saju/InputLine";
import { chartFor } from "@/components/saju/useSajuChart";
import { Feedback } from "@/components/tarot/Feedback";
import { FollowUp } from "@/components/tarot/FollowUp";
import { ReadingJump } from "@/components/tarot/ReadingJump";
import { ReadingLayout } from "@/components/tarot/ReadingLayout";
import { SpreadRow, faceUpCard } from "@/components/tarot/SpreadRow";
import { Stepper } from "@/components/tarot/Stepper";
import { PrintFoot, PrintHead, SavePdfButton, type KeptReading } from "@/components/share/SavePdfButton";
import { ShareImageButton } from "@/components/ui/ShareImageButton";
import { ShareResultButton, type ShareActions } from "@/components/share/ShareResultButton";
import { kstMonthDay } from "@/lib/kst";
import { MATCH_RELATION_OPTIONS } from "@/lib/premium/matchFlow";
import { SITE } from "@/lib/config";
import { PREMIUM, inWindow, premiumPath } from "@/lib/premium/products";
import { usePremiumStatus } from "@/lib/premium/status";
import { CHAPTER_FAMILY_LINK, withFreshForm } from "@/lib/freshStart";
import type { NewYearChapter, PremiumChapter } from "@/lib/storage/chapters";
import { ChapterContents } from "./ChapterContents";
import type { ChapterFollowUp } from "./ChapterView";
import s from "./ChapterView.module.css";

type PremiumChapterViewProps = {
  chapter: PremiumChapter;
  followUp: ChapterFollowUp;
  /** 돌아보기, shown first when it is due. */
  checkin?: ReactNode;
  /** 풀이 후기 for a reading saved in the account; otherwise the plain stars. */
  rating?: ReactNode;
  /** The record reads whole: it may make its share image. */
  shareable?: boolean;
  /** 공유하기: the reading's own link (/s/<id>, what its image draws), owner 2026-10-23. */
  share?: ShareActions;
  /** PDF로 저장: the day it was read and where it is kept. */
  kept: KeptReading;
  /** The related reading after the rating (sales 2026-11-10 item 2: 신년 ↔ 궁합). */
  next?: ReactNode;
  /** The saved reading's id: 신고 under the reading and its follow-up answers (the Starlog app only). */
  readingId?: string;
};

/** The year titles /api/og/premium draws (plain Korean, 2–14 characters); any other title gets no share button. */
const SHARE_TITLE = /^[가-힣\s·,]{2,14}$/;

/**
 * What a premium record's share image is drawn from (plan task 23), built here by code from the chapter: the dealt
 * cards, the relation's fixed id (the 궁합 reads no cards, owner 2026-10-17), or the year's own title. Never the
 * question, note, label, concern or a birth.
 */
export function premiumShareBody(chapter: PremiumChapter): Record<string, unknown> | null {
  if (chapter.kind === "tarot-deep") return { product: "tarot-deep", cards: chapter.cards.map(({ cardId, orientation }) => ({ cardId, orientation })) };
  if (chapter.kind === "match") return MATCH_RELATION_OPTIONS.some((o) => o.value === chapter.relation) ? { product: "match", relation: chapter.relation } : null;
  const title = chapter.reading.title.trim();
  return SHARE_TITLE.test(title) ? { product: "newyear-2027", title } : null;
}

/** The 2027 chart beside the reading, recomputed from the birth it was written for (as the saju record does). */
function YearChart({ chapter }: { chapter: NewYearChapter }) {
  const result = useMemo(() => chartFor(chapter.birth), [chapter.birth]);
  return <ChartPanel result={result} />;
}

/**
 * An opened premium reading (P5) in one scroll, in the records' design: the product and date, the
 * question or theme, the cards or the chart beside the paid body, its three follow-ups, 돌아보기 and the
 * rating, then the related reading (`next`).
 */
export function PremiumChapterView({ chapter, followUp, checkin, rating, shareable = false, share, kept, next, readingId }: PremiumChapterViewProps) {
  // A 궁합's title carries the product's name already ("프리미엄 궁합 · 친구"): its line above says the date only.
  const eyebrow = chapter.kind === "match" ? kstMonthDay(chapter.createdAt) : `${PREMIUM[chapter.kind].name} · ${kstMonthDay(chapter.createdAt)}`;
  // The design the reading was written for; one saved before readings kept their deck was written for the 1909 scans.
  const deck = chapter.deck ?? "rws1909";
  let title: string;
  let spread: ReactNode = null;
  let spreadLabel = "뽑은 카드";
  let article: ReactNode;
  let line: ReactNode = null;
  if (chapter.kind === "tarot-deep") {
    title = chapter.question;
    spread = <CrossSpread cards={chapter.cards} deck={deck} />;
    article = <DeepTarotArticle reading={chapter.reading} cards={chapter.cards} deck={deck} showSpread={false} />;
  } else if (chapter.kind === "match") {
    title = `${PREMIUM.match.name} · ${chapter.relationLabel}`;
    // Saju only (owner 2026-10-17): nothing beside it, no chart either (eight letters nearly give a birth away). One
    // written before keeps its five cards.
    if (chapter.cards?.length) spread = <SpreadRow size="sm" cards={chapter.cards.map(faceUpCard)} deck={deck} />;
    article = <MatchArticle reading={chapter.reading} cards={chapter.cards} deck={deck} />;
  } else {
    title = `2027년, ${chapter.title}`;
    spreadLabel = "명식";
    spread = <YearChart chapter={chapter} />;
    article = <NewYearArticle reading={chapter.reading} />;
    line = <InputLine form={chapter.birth} className={s.question} />;
  }

  // The image only, linking the product page (never the record): built from the allowed fields above.
  const shareBody = shareable ? premiumShareBody(chapter) : null;

  return (
    <>
      <Stepper label="내 기록" backHref="/story" backLabel="내 기록으로" />
      <PrintHead at={kept.at} />
      <ReadingLayout
        spreadLabel={spreadLabel}
        head={
          <header className={s.head}>
            <p className={s.eyebrow}>{eyebrow}</p>
            <h1 className={s.title}>{title}</h1>
            {line}
            <div className={s.share}>
              {share ? (
                <ShareResultButton
                  kind="premium"
                  text={`${SITE.nameKo} · ${PREMIUM[chapter.kind].name}`}
                  {...share}
                  // The image goes with the reading's own link, never the product page (owner 2026-10-23).
                  extra={
                    shareBody
                      ? (link) => (
                          <>
                            <ShareImageButton
                              imageUrl="/api/og/premium"
                              body={shareBody}
                              fileName={`starlog-${PREMIUM[chapter.kind].slug}.png`}
                              shareText={`${SITE.nameKo} · ${PREMIUM[chapter.kind].name}`}
                              shareUrl={link.url}
                              label="이미지로 공유"
                            />
                            {/* Sales 2026-11-10 item 4: the same picture at story size (1080×1920), from the same route. */}
                            <ShareImageButton
                              imageUrl="/api/og/premium?size=story"
                              body={shareBody}
                              fileName={`starlog-${PREMIUM[chapter.kind].slug}-story.png`}
                              shareText={`${SITE.nameKo} · ${PREMIUM[chapter.kind].name}`}
                              shareUrl={link.url}
                              label="스토리용 이미지(9:16)"
                            />
                          </>
                        )
                      : undefined
                  }
                />
              ) : null}
              <SavePdfButton type={PREMIUM[chapter.kind].name} kept={kept} />
            </div>
          </header>
        }
        spread={spread}
      >
        {checkin}
        <ChapterContents />
        {/* 골라 읽기 (spec 2026-11-26 beyond trend §2): the 10-card reading's positions, 교차, 시기, 할 일 (tarot only). */}
        {chapter.kind === "tarot-deep" && SITE.features.beyond.jump ? <ReadingJump items={deepJumpItems(chapter.reading)} /> : null}
        <div id="chapter-reading" className={s.anchor}>
          {article}
          {readingId !== undefined ? <ReportReading kind={chapter.kind} readingId={readingId} /> : null}
        </div>
        <div id="chapter-follow-up" className={s.anchor}>
          <FollowUp {...followUp} reader={chapter.kind === "tarot-deep" ? "cat" : "rabbit"} />
          {readingId !== undefined && followUp.turns.length > 0 ? <ReportReading kind="followup" readingId={readingId} /> : null}
        </div>
        {rating ?? <Feedback />}
        {next}
        {CHAPTER_FAMILY_LINK && chapter.kind !== "tarot-deep" ? <ChapterFamilyLink kind={chapter.kind} /> : null}
      </ReadingLayout>
      <PrintFoot />
    </>
  );
}

/**
 * 가족·친구 것도 보기 (2027 신년운세 and 프리미엄 궁합), rendered only while lib/freshStart.ts CHAPTER_FAMILY_LINK is on (so
 * the premium status is not asked for it otherwise): the product's own start with empty fields, only where it is an entry
 * here (visible on this device and inside its sales window, as every premium entry asks), so a reader never lands on a
 * closed product. The event's tool is the product in the tools' one style (newyear_2027).
 */
function ChapterFamilyLink({ kind }: { kind: "newyear-2027" | "match" }) {
  const status = usePremiumStatus();
  if (!status?.[kind].visible || !inWindow(PREMIUM[kind], Date.now())) return null;
  return <FamilyLink href={withFreshForm(`${premiumPath(kind)}/new`)} tool={kind === "newyear-2027" ? "newyear_2027" : "match"} />;
}
