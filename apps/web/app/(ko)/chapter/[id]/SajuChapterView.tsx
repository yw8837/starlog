"use client";

import { useMemo, type ReactNode } from "react";
import { PrintFoot, PrintHead, SavePdfButton, type KeptReading } from "@/components/share/SavePdfButton";
import { ShareResultButton, type ShareActions } from "@/components/share/ShareResultButton";
import { ReportReading } from "@/components/report/ReportReading";
import { ChartPanel } from "@/components/saju/ChartPanel";
import { InputLine } from "@/components/saju/InputLine";
import { chartFor } from "@/components/saju/useSajuChart";
import { Feedback } from "@/components/tarot/Feedback";
import { FollowUp } from "@/components/tarot/FollowUp";
import { ReadingLayout } from "@/components/tarot/ReadingLayout";
import { FamilyLink } from "@/components/funnel/FamilyLink";
import { Stepper } from "@/components/tarot/Stepper";
import { Button } from "@/components/ui/Button";
import { SITE } from "@/lib/config";
import type { SajuReadingData } from "@/lib/reading/types";
import type { SajuForm } from "@/lib/sajuForm";
import { ChapterContents } from "./ChapterContents";
import type { ChapterFollowUp } from "./ChapterView";
import { SajuSections } from "./SajuSections";
import s from "./ChapterView.module.css";
import { CHAPTER_FAMILY_LINK, NEW_SAJU_HREF, NEW_TAROT_HREF, withFreshForm } from "@/lib/freshStart";
import { sajuStartsWithTopic } from "@/lib/sajuTopics";

type SajuChapterViewProps = {
  /** e.g. "사주 기록 · 10월 1일" */
  eyebrow: string;
  title: string;
  /** The birth data the reading was written for (its chart is recomputed here, not the current profile). */
  birth: SajuForm;
  reading: SajuReadingData;
  followUp: ChapterFollowUp;
  /** 돌아보기, shown first when it is due. */
  checkin?: ReactNode;
  /** 결과 공유: the reading's own share link. Without it 공유하기 sends the site. */
  share?: ShareActions;
  /** PDF로 저장: the day it was read and where it is kept. */
  kept?: KeptReading;
  /** 풀이 후기 for a reading saved in the account; otherwise the plain stars. */
  rating?: ReactNode;
  /** After 카드로 이어서 보기 (plan-reconciled §4.3: 2027 신년운세 and 프리미엄 궁합 where premium is visible). */
  next?: ReactNode;
  /** The saved reading's id: 신고 under the reading and its follow-up answers (the Starlog app only). */
  readingId?: string;
};

/** An opened saju reading in one scroll: the chart, the sections, follow-ups, rating, and a way on to tarot. */
export function SajuChapterView({ eyebrow, title, birth, reading, followUp, checkin, share, kept, rating, next, readingId }: SajuChapterViewProps) {
  const result = useMemo(() => chartFor(birth), [birth]);

  return (
    <>
      <Stepper label="내 기록" backHref="/story" backLabel="내 기록으로" />
      <PrintHead at={kept?.at} />
      <ReadingLayout
        spreadLabel="명식"
        head={
          <header className={s.head}>
            <p className={s.eyebrow}>{eyebrow}</p>
            <h1 className={s.title}>{title}</h1>
            <InputLine form={birth} className={s.question} />
            <div className={s.share}>
              {/* The share link carries the reading, never the birth data above; no reading of its own, no share. */}
              {share ? <ShareResultButton kind="saju" text={`나의 ${SITE.nameKo} · ${title}`} {...share} /> : null}
              <SavePdfButton type="사주" kept={kept} />
            </div>
          </header>
        }
        spread={<ChartPanel result={result} />}
      >
        {checkin}
        <ChapterContents />
        <div id="chapter-reading" className={`${s.sections} ${s.anchor}`}>
          <SajuSections reading={reading} />
          {readingId !== undefined ? <ReportReading kind="saju" readingId={readingId} /> : null}
        </div>
        <div id="chapter-follow-up" className={s.anchor}>
          <FollowUp {...followUp} reader="rabbit" />
          {readingId !== undefined && followUp.turns.length > 0 ? <ReportReading kind="followup" readingId={readingId} /> : null}
        </div>
        {rating ?? <Feedback />}

        <section className={s.invite} aria-labelledby="next-title">
          <h2 id="next-title" className={s.inviteTitle}>
            카드로 이어서 보기
          </h2>
          <p className={s.inviteText}>요즘 마음에 걸리는 일 하나를 카드 세 장으로 물어봐요.</p>
          <Button href={NEW_TAROT_HREF} block trailing="→">
            타로 보기
          </Button>
        </section>
        {next}
        {/* 가족·친구 것도 보기: the saju start with empty fields (?fresh=1); the form saves the birth on submit, as ever. */}
        {CHAPTER_FAMILY_LINK ? <FamilyLink href={withFreshForm(sajuStartsWithTopic() ? NEW_SAJU_HREF : "/saju/new?new=1")} tool="saju" /> : null}
      </ReadingLayout>
      <PrintFoot />
    </>
  );
}
