import type { ReactElement } from "react";
import type { GradeLetter } from "@starlog/core";
import copy from "@/lib/i18n/messages/en/gradeScreen.json";
import { GRADE_NICKNAME_EN, gradeLineEn, yearNameEn } from "@/lib/sajuGrade.en";
import { GOLD, INK, INK_SUB, NIGHT, starField } from "./bondsImage";

/**
 * The English share pictures of a 사주 등급 card (plan 2026-12-02 5.5): /api/og/saju-grade/<slug>?lang=en, the link preview
 * (1200×630) and the story picture (1080×1920) of /en/saju/grade/<slug>. Only the route's lang=en branch calls this module;
 * the Korean picture stays lib/og/gradeImage.tsx, untouched. Like the Korean one it draws only what the address holds: the
 * year, the grade in its moon, the nickname, the grade's line, 사주주 (the owner's art) and the host. Never a birth, an
 * observation, a score or a share. English runs longer than Korean, so the year and its label take a line each and the
 * nickname has room for two lines.
 */

export interface GradeOgDataEn {
  /** "2026 Byeong-o year (丙午)" */
  year: string;
  /** "This year's Four Pillars grade", or without "This year's" for another year */
  label: string;
  grade: GradeLetter;
  nickname: string;
  line: string;
  /** 사주주 as a PNG data URI; undefined when it could not be read */
  art?: string;
  host: string;
}

export function gradeOgDataEn({ year, grade, thisYear, art, host }: { year: number; grade: GradeLetter; thisYear: boolean; art?: string; host: string }): GradeOgDataEn {
  return { year: yearNameEn(year), label: thisYear ? copy.og.now : copy.og.other, grade, nickname: GRADE_NICKNAME_EN[grade], line: gradeLineEn(grade), art, host };
}

const SHADE = "#1b1748";
/** As lib/og/gradeImage.tsx (copied, so the Korean module is not touched): none for S, a sliver for A, most for B, all for C. */
const SHADOW_X: Readonly<Record<GradeLetter, number | null>> = { S: null, A: -24, B: 26, C: 50 };

/** The Korean picture's moon, drawn the same; a plain function, so the picture's tree holds its elements as they are. */
function moon(grade: GradeLetter, px: number): ReactElement {
  const shadow = SHADOW_X[grade];
  const dark = grade === "B" || grade === "C";
  return (
    <div style={{ position: "relative", width: px, height: px, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg width={px} height={px} viewBox="0 0 100 100" style={{ position: "absolute", left: 0, top: 0 }}>
        <defs>
          <clipPath id="moon">
            <circle cx="50" cy="50" r="50" />
          </clipPath>
          <radialGradient id="lit" cx="38%" cy="34%" r="70%">
            <stop offset="0%" stopColor="#fff6d8" />
            <stop offset="45%" stopColor="#f3dca1" />
            <stop offset="100%" stopColor="#e2b95f" />
          </radialGradient>
        </defs>
        {/* elements only inside <svg>: satori refuses a fragment there */}
        {grade === "C" ? <circle cx="50" cy="50" r="48.5" fill={SHADE} stroke={GOLD} strokeOpacity="0.6" strokeWidth="2" /> : <circle cx="50" cy="50" r="50" fill="url(#lit)" />}
        {shadow === null || grade === "C" ? null : <circle cx={shadow} cy="50" r="50" fill={SHADE} clipPath="url(#moon)" />}
      </svg>
      <div style={{ display: "flex", color: dark ? GOLD : "#2b2140", fontFamily: "Serif", fontSize: Math.round(px * 0.54), fontWeight: 700, lineHeight: 1 }}>{grade}</div>
    </div>
  );
}

const artOf = (art: string | undefined, px: number): ReactElement | null =>
  // eslint-disable-next-line @next/next/no-img-element
  art ? <img src={art} width={px} height={px} /> : null;

export function gradeOgImageEn(data: GradeOgDataEn, size: { width: number; height: number }): ReactElement {
  const { width, height } = size;
  const story = height > width;
  return (
    <div style={{ position: "relative", display: "flex", width: "100%", height: "100%", backgroundColor: "#0d0a26", backgroundImage: NIGHT, color: INK, fontFamily: "Sans" }}>
      {starField(width, height, Math.round((width * height) / 14000))}
      {story ? (
        <div style={{ position: "absolute", left: 0, top: 0, width, height, display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 200 }}>
          <div style={{ display: "flex", color: GOLD, fontSize: 42, fontWeight: 700, letterSpacing: 1 }}>{data.year}</div>
          <div style={{ display: "flex", marginTop: 8, color: GOLD, fontSize: 42, fontWeight: 700, letterSpacing: 1 }}>{data.label}</div>
          <div style={{ display: "flex", marginTop: 60 }}>
            {moon(data.grade, 300)}
          </div>
          <div style={{ display: "flex", marginTop: 44, width: 900, justifyContent: "center", textAlign: "center", fontFamily: "Serif", fontSize: 80, fontWeight: 700, lineHeight: 1.2 }}>{data.nickname}</div>
          <div style={{ display: "flex", marginTop: 24 }}>
            {artOf(data.art, 440)}
          </div>
          <div style={{ display: "flex", marginTop: 24, width: 860, justifyContent: "center", textAlign: "center", fontSize: 44, lineHeight: 1.5 }}>{data.line}</div>
          <div style={{ position: "absolute", bottom: 150, display: "flex", color: GOLD, fontSize: 38, letterSpacing: 3 }}>{data.host}</div>
        </div>
      ) : (
        <>
          <div style={{ position: "absolute", left: 70, top: 105, display: "flex" }}>
            {artOf(data.art, 420)}
          </div>
          <div style={{ position: "absolute", left: 520, top: 56, width: 620, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <div style={{ display: "flex", color: GOLD, fontSize: 28, fontWeight: 700, letterSpacing: 1 }}>{data.year}</div>
            <div style={{ display: "flex", marginTop: 4, color: GOLD, fontSize: 28, fontWeight: 700, letterSpacing: 1 }}>{data.label}</div>
            <div style={{ display: "flex", alignItems: "center", marginTop: 26 }}>
              {moon(data.grade, 150)}
              <div style={{ display: "flex", marginLeft: 30, width: 440, fontFamily: "Serif", fontSize: 40, fontWeight: 700, lineHeight: 1.2 }}>{data.nickname}</div>
            </div>
            <div style={{ display: "flex", marginTop: 28, color: INK_SUB, fontSize: 30, lineHeight: 1.45 }}>{data.line}</div>
          </div>
          <div style={{ position: "absolute", left: 520, bottom: 50, display: "flex", color: GOLD, fontSize: 26, letterSpacing: 2 }}>{data.host}</div>
        </>
      )}
    </div>
  );
}

/** The characters each font draws, so the subsets fetched cover them (the year's 干支 in hanja is drawn by the sans font). */
export function gradeOgTextEn(data: GradeOgDataEn): { serif: string; sans: string } {
  return { serif: `${data.grade}${data.nickname}`, sans: `${data.year}${data.label}${data.line}${data.host}` };
}
