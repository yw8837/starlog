import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { won } from "@/lib/config";
import { LANDING } from "@/lib/premium/landing";
import { PREMIUM, premiumPath, type PremiumId } from "@/lib/premium/products";
import { MATCH_SECOND_SAMPLE, PREMIUM_SAMPLES } from "@/lib/premium/samples";
import { DeepTarotArticle } from "./DeepTarotArticle";
import { MatchArticle } from "./MatchArticle";
import { NEWYEAR_JUMPS, NewYearArticle } from "./NewYearArticle";
import { SamplePin } from "./SamplePin";
import s from "./landing.module.css";

/** Before 2027 신년운세's sample (실행안 D5): its overview in plain words, since the reading itself opens with saju terms. */
const YEAR_LEAD = "이 사람에게 2027년은 속으로만 굴리던 생각을 말과 손으로 꺼내고 싶어지는 해로 읽혀요. 아래는 그 이유를 사주 용어와 함께 풀어 쓴 거예요.";
const NEXT_ID = "sample-next";

/**
 * A product's whole sample (noindex, plan-reconciled §4.6): the 13px line saying it was made from a made-up input and
 * what that input was, then the reading as its record shows it, in the card design it records (its text describes those
 * pictures). Rendered on the server from the sample JSON. The 궁합 shows a second one after it, the other person's birth
 * time unknown (owner 2026-10-17). It ends with the next step, the visitor's own free preview, only while this device may
 * start the product (`open`, premiumOpen). 2027 신년운세, the longest, opens with jumps to its parts and one plain sentence,
 * and keeps that next step pinned to the screen's bottom on the way down (SamplePin).
 */
export function PremiumSample({ id, open }: { id: PremiumId; open: boolean }) {
  const spec = PREMIUM[id];
  const { next, start } = LANDING[id];
  const year = id === "newyear-2027";
  let article;
  if (id === "tarot-deep") {
    const sample = PREMIUM_SAMPLES["tarot-deep"];
    article = <DeepTarotArticle reading={sample.reading} cards={sample.cards} deck={sample.deck} />;
  } else if (id === "match") {
    article = <MatchArticle reading={PREMIUM_SAMPLES.match.reading} />;
  } else {
    article = <NewYearArticle reading={PREMIUM_SAMPLES["newyear-2027"].reading} />;
  }
  const sample = (
    <article aria-labelledby="sample-title">
      <header className={s.sampleHead}>
        <Link href={premiumPath(id)} className={s.back}>
          {`← ${spec.name} 안내로`}
        </Link>
        <p className={s.eyebrow}>샘플</p>
        <h1 id="sample-title" className={s.title}>{`${spec.name} 샘플`}</h1>
        <p className={s.note}>{`가상의 입력으로 만든 샘플이에요 · ${PREMIUM_SAMPLES[id].input.summary}`}</p>
      </header>
      <div className={s.sampleBody}>
        {year ? (
          <>
            <nav className={s.jumps} aria-labelledby="sample-jumps">
              <h2 id="sample-jumps" className={s.jumpsTitle}>
                이 샘플에 담긴 것
              </h2>
              <ul>
                {NEWYEAR_JUMPS.map((jump) => (
                  <li key={jump.id}>
                    <a href={`#${jump.id}`}>{jump.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
            <p className={s.text}>{YEAR_LEAD}</p>
          </>
        ) : null}
        {article}
        {id === "match" ? (
          <section className={s.sampleBody} aria-labelledby="sample-second-title">
            <header className={s.sampleHead}>
              <p className={s.eyebrow}>두 번째 샘플</p>
              <h2 id="sample-second-title" className={s.title}>상대가 태어난 시를 몰라도</h2>
              <p className={s.note}>{`가상의 입력으로 만든 샘플이에요 · ${MATCH_SECOND_SAMPLE.input.summary}`}</p>
            </header>
            <MatchArticle reading={MATCH_SECOND_SAMPLE.reading} />
          </section>
        ) : null}
        {open ? (
          <section id={NEXT_ID} className={year ? `${s.next} ${s.nextPinned}` : s.next} aria-labelledby="sample-next-title">
            <h2 id="sample-next-title" className={s.sectionTitle}>
              {next.title}
            </h2>
            <p className={s.text}>{next.body}</p>
            <Button href={start} block trailing="→">
              {next.action}
            </Button>
            <p className={s.note}>{`전체 풀이 ${won(spec.krw)} · 자동결제 없음`}</p>
          </section>
        ) : null}
      </div>
    </article>
  );
  return (
    <>
      {sample}
      {year && open ? <SamplePin href={start} label={next.action} until={NEXT_ID} /> : null}
    </>
  );
}
