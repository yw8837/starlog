import copy from "@content/i18n/en/gradeHow.json";
import { GRADE_LETTERS, GRADE_POPULATION, SAJU_GRADE_RULE, sajuGlossary } from "@starlog/core";
import type { Metadata } from "next";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { Button } from "@/components/ui/Button";
import { CrisisContactsEn } from "@/components/ui/CrisisContacts.en";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { enAlternates } from "@/lib/i18n/enAlternates";
import { hrefIn } from "@/lib/i18n/scope";
import { GRADE_NICKNAME_EN, GRADE_NOTICE_EN, gradeLineEn, yearNameEn } from "@/lib/sajuGrade.en";
import { GRADE_MEASURED, type DayMasterElement, type MeasuredPopulation } from "@/lib/sajuGradeMeasured";
import { BackLink } from "../BackLink";
import { GRADE_SCREEN_EN, longDateEn, tEn } from "../gradeCopy.en";
import s from "../grade.en.module.css";

const PATH = "/saju/grade/how";
const ELEMENTS: readonly DayMasterElement[] = ["목", "화", "토", "금", "수"];
const HANJA: Readonly<Record<DayMasterElement, string>> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
const YEARS = [2026, 2027, 2028] as const;
const percent = (x: number) => `${x.toFixed(1)}%`;
const count = (n: number) => n.toLocaleString("en");
type Mark = keyof typeof copy["how-sources"]["marks"];

/** Robots are the layout's: noindex while English is a preview. */
export async function generateMetadata(): Promise<Metadata> {
  return (
    unroutedEnglishMetadata() ?? {
      title: copy.page.metaTitle,
      description: tEn(copy.page.metaDescription, { known: count(GRADE_POPULATION.hourKnown) }),
      alternates: enAlternates(PATH),
    }
  );
}

function YearTable({ population, year, label }: { population: MeasuredPopulation; year: (typeof YEARS)[number]; label: string }) {
  const m = copy["how-measured"];
  const names = sajuGlossary("en").elements;
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <caption>{tEn(m.caption, { year: yearNameEn(year), label })}</caption>
        <thead>
          <tr>
            <th scope="col">{m.dayMaster}</th>
            {GRADE_LETTERS.map((g) => (
              <th key={g} scope="col">
                {g}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ELEMENTS.map((e) => (
            <tr key={e}>
              <th scope="row">{`${names[e]} (${HANJA[e]})`}</th>
              {population.years[year][e].map((x, i) => (
                <td key={GRADE_LETTERS[i]}>{percent(x)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * /en/saju/grade/how (plan 2026-12-02 5.5): app/(ko)/saju/grade/how/page.tsx in English, its copy in
 * content/i18n/en/gradeHow.json (keyed by the Korean page's section anchors, the i18n units grade:how.<anchor>), every
 * measured number from lib/sajuGradeMeasured.ts and @starlog/core as on the Korean page. Not here: the Wikisource links (no
 * English page of the scope; the sources are named as text) and the Korean-only 근거와 방법 page. The English helplines
 * (CrisisContactsEn) where the Korean page has its own. The guard first, like every page here.
 */
export default function EnGradeHowPage() {
  assertEnglishRouted();
  const { known, unknown } = GRADE_MEASURED;
  const grade = hrefIn("en", "/saju/grade");
  const [y, mo, d] = SAJU_GRADE_RULE.date.split("-").map(Number) as [number, number, number];
  const measuredOn = longDateEn(y, mo, d);
  const f = copy["how-formula"];
  const p = copy["how-population"];
  const m = copy["how-measured"];
  const src = copy["how-sources"];
  const knownLabel = tEn(m.knownLabel, { size: count(known.size) });
  const unknownLabel = tEn(m.unknownLabel, { size: count(unknown.size) });
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={27} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href={grade} label={copy.page.back} />
        <header className={s.intro}>
          <h1 className={s.title}>{copy.header.title}</h1>
          <p className={s.lead}>{tEn(copy.header.lead, { id: SAJU_GRADE_RULE.id, date: SAJU_GRADE_RULE.date })}</p>
        </header>

        <section className={s.block} aria-labelledby="how-what">
          <h2 id="how-what" className={s.blockTitle}>
            {copy["how-what"].title}
          </h2>
          <ul className={s.list}>
            {copy["how-what"].items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className={s.block} aria-labelledby="how-formula">
          <h2 id="how-formula" className={s.blockTitle}>
            {f.title}
          </h2>
          <ul className={s.list}>
            {f.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className={s.prose}>{f.after}</p>
          <ul className={s.list}>
            {GRADE_LETTERS.map((g) => (
              <li key={g}>{tEn(f.grade, { grade: g, nickname: GRADE_NICKNAME_EN[g], line: gradeLineEn(g) })}</li>
            ))}
          </ul>
        </section>

        <section className={s.block} aria-labelledby="how-exact">
          <h2 id="how-exact" className={s.blockTitle}>
            {copy["how-exact"].title}
          </h2>
          <p className={s.prose}>{copy["how-exact"].lead}</p>
          <ul className={s.list}>
            {copy["how-exact"].items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className={s.block} aria-labelledby="how-left-out">
          <h2 id="how-left-out" className={s.blockTitle}>
            {copy["how-left-out"].title}
          </h2>
          <ul className={s.list}>
            {copy["how-left-out"].items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className={s.prose}>{copy["how-left-out"].after}</p>
        </section>

        <section className={s.block} aria-labelledby="how-population">
          <h2 id="how-population" className={s.blockTitle}>
            {p.title}
          </h2>
          <ul className={s.list}>
            <li>{tEn(p.known, { known: count(GRADE_POPULATION.hourKnown) })}</li>
            <li>{tEn(p.unknown, { unknown: count(GRADE_POPULATION.hourUnknown) })}</li>
          </ul>
          <p className={s.prose}>{tEn(p.after, { summary: GRADE_SCREEN_EN.view.how.summary })}</p>
        </section>

        <section className={s.block} aria-labelledby="how-measured">
          <h2 id="how-measured" className={s.blockTitle}>
            {m.title}
          </h2>
          <p className={s.prose}>{tEn(m.lead, { date: measuredOn, known: count(known.size), unknown: count(unknown.size) })}</p>
          <ul className={s.list}>
            <li>{tEn(m.gap, { known: String(known.maxGapFromTarget), unknown: String(unknown.maxGapFromTarget) })}</li>
            <li>{tEn(m.allC, { known: known.allCTenYears, unknown: String(unknown.allCTenYears) })}</li>
            <li>
              {tEn(m.someS, {
                someS: percent(known.someSTenYears),
                noBright: percent(known.noBrightTenYears),
                someSUnknown: percent(unknown.someSTenYears),
                noBrightUnknown: percent(unknown.noBrightTenYears),
              })}
            </li>
            <li>{tEn(m.kinds, { three: percent(known.kinds[2]), four: percent(known.kinds[3]) })}</li>
            <li>{tEn(m.meanS, { shares: known.meanS.map(percent).join(" · ") })}</li>
            <li>{tEn(m.neverBright, { count: String(known.neverBright) })}</li>
          </ul>
          <p className={s.prose}>{m.after}</p>
          {YEARS.map((year) => (
            <YearTable key={year} population={known} year={year} label={knownLabel} />
          ))}
          <details className={s.how}>
            <summary className={s.howSummary}>{tEn(m.unknownSummary, { size: count(unknown.size) })}</summary>
            <div className={s.howBody}>
              {YEARS.map((year) => (
                <YearTable key={year} population={unknown} year={year} label={unknownLabel} />
              ))}
            </div>
          </details>
        </section>

        <section className={s.block} aria-labelledby="how-sources">
          <h2 id="how-sources" className={s.blockTitle}>
            {src.title}
          </h2>
          <p className={s.prose}>{src.lead}</p>
          <ul className={s.sources}>
            {src.items.map((parts) => (
              <li key={parts[0]!.text}>
                {parts.map((part, i) => (
                  <span key={part.text}>
                    {i > 0 ? " " : null}
                    {part.text} <span className={s.mark}>{src.marks[part.mark as Mark]}</span>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </section>

        <section className={s.block} aria-labelledby="how-same">
          <h2 id="how-same" className={s.blockTitle}>
            {copy["how-same"].title}
          </h2>
          <p className={s.prose}>{tEn(copy["how-same"].text, { id: SAJU_GRADE_RULE.id })}</p>
        </section>

        <p className={s.notice}>{GRADE_NOTICE_EN}</p>
        <Button href={grade} block trailing="→">
          {copy.page.mine}
        </Button>
        <CrisisContactsEn />
      </main>
      <EnFooter path={PATH} />
    </div>
  );
}
