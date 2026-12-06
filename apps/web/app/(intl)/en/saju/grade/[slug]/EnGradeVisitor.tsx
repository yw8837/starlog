"use client";

import { gradeChartOf, type GradeLetter } from "@starlog/core";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { compareFacts, currentGradeYear, gradeForYear } from "@/lib/sajuGrade";
import { compareLineEn } from "@/lib/sajuGrade.en";
import { enSajuProfileStore } from "../../new/enSajuProfile";
import { EnGradeCard } from "../EnGradeCard";
import { chartForEn } from "../enGradeProfile";
import { GRADE_SCREEN_EN } from "../gradeCopy.en";
import s from "../grade.en.module.css";

const noSubscribe = () => () => {};
const c = GRADE_SCREEN_EN.shared;

/** The shared card itself; "This year's" only on the device, at the time it is read (the page is built ahead). */
export function EnSharedGradeCard({ year, grade }: { year: number; grade: GradeLetter }) {
  const thisYear = useSyncExternalStore(noSubscribe, () => currentGradeYear() === year, () => false);
  return <EnGradeCard year={year} grade={grade} thisYear={thisYear} tag={c.tag} />;
}

/**
 * The visitor's way to their own card from a shared one (the Korean GradeVisitor in English): a birth saved on this device
 * shows its grade for the same year in one tap, the compare line first ("Friend S · You B: in 2028, you're S too"), from the
 * address's grade and the grade computed here; nothing is sent. Without one, See my grade leads to the English form (once
 * /saju/new is an English page; `form` is null until then). Not here: the Korean page's fields on this page and its 궁합 row.
 */
export function EnGradeVisitor({ year, grade, links }: { year: number; grade: GradeLetter; links: { grade: string; form: string | null } }) {
  const profile = enSajuProfileStore.useValue();
  const [shown, setShown] = useState(false);
  const result = useMemo(() => (profile ? chartForEn(profile) : null), [profile]);
  if (profile === undefined) return <div className={s.placeholder} aria-hidden="true" style={{ minHeight: 56 }} />;

  const mine = result && "chart" in result ? gradeChartOf(result.chart) : null;
  if (mine && shown) {
    const own = gradeForYear(mine, year);
    return (
      <section className={s.view} aria-label={c.mineRegion}>
        <p className={s.compare}>{compareLineEn(compareFacts(grade, mine, year))}</p>
        <EnGradeCard year={own.year} grade={own.grade} thisYear={own.year === currentGradeYear()} tag={c.mineTag} />
        <Link href={`${links.grade}?y=${year}`} className={s.howLink}>
          {c.detail}
        </Link>
      </section>
    );
  }

  if (mine) {
    return (
      <Button block trailing="→" onClick={() => setShown(true)}>
        {c.mine}
      </Button>
    );
  }
  return links.form ? (
    <Button href={links.form} block trailing="→">
      {c.mine}
    </Button>
  ) : null;
}
