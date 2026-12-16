import type { GradeLetter } from "@starlog/core";
import { SITE } from "@/lib/config";
import { enHost } from "@/lib/i18n/enHost";
import { GRADE_NICKNAME_EN, gradeLineEn, yearNameEn } from "@/lib/sajuGrade.en";
import { GRADE_SCREEN_EN, tEn } from "./gradeCopy.en";
import s from "./grade.en.module.css";

/** 사주주 in hanbok: the owner's plush art the Korean card draws (components/characters/plush.tsx), as a plain picture. */
const RABBIT = "/characters/rabbit-hanbok.v2-300.webp";

/**
 * The English grade card (components/saju/GradeCard.tsx in English, its own markup and CSS): the year, the grade in a moon
 * drawn in CSS, the nickname, 사주주, the grade's line and the host. Never the birth, a score or a share.
 */
export function EnGradeCard({ year, grade, thisYear, tag }: { year: number; grade: GradeLetter; thisYear: boolean; tag?: string }) {
  const c = GRADE_SCREEN_EN.card;
  const name = yearNameEn(year);
  const nickname = GRADE_NICKNAME_EN[grade];
  return (
    <figure className={s.card} data-grade={grade} aria-label={tEn(c.label, { year: name, grade, nickname })}>
      {tag ? <span className={s.tag}>{tag}</span> : null}
      <p className={s.eyebrow}>{tEn(thisYear ? c.eyebrowNow : c.eyebrow, { year: name })}</p>
      <p className={s.grade}>
        <span className={s.moon} aria-hidden="true" />
        <span className="sr-only">{`${c.gradeWord} `}</span>
        <span className={s.letter}>{grade}</span>
      </p>
      <p className={s.nickname}>{nickname}</p>
      <div className={s.rabbit}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 120px cut-out, as the Korean card's SVG <image> */}
        <img src={RABBIT} alt="" width={120} height={120} />
      </div>
      <figcaption className={s.line}>{gradeLineEn(grade)}</figcaption>
      <p className={s.host}>{enHost() ?? new URL(SITE.url).host}</p>
    </figure>
  );
}
