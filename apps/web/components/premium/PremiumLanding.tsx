import Link from "next/link";
import { AccordionItem } from "@/components/info/InfoPage";
import info from "@/components/info/info.module.css";
import { Paper } from "@/components/tarot/Paper";
import { Button } from "@/components/ui/Button";
import { SITE, won } from "@/lib/config";
import { chartTrustLine, evidenceHref } from "@/lib/evidence";
import { findArticle } from "@/lib/guide";
import { guideHref } from "@/lib/hosts";
import { REFUND_DAYS } from "@/lib/pay/catalog";
import { setOpen } from "@/lib/premium/flags";
import { LANDING } from "@/lib/premium/landing";
import { opensAtText } from "@/lib/premium/offer";
import { PREMIUM, premiumPath, type PremiumId } from "@/lib/premium/products";
import { PREMIUM_SAMPLES, sampleApproved, sampleExcerpt } from "@/lib/premium/samples";
import { SET_START_HREF } from "@/lib/premium/setStart";
import s from "./landing.module.css";

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

/** The set's two readings bought apart (owner 2026-11-10: their real prices, nothing else). */
const SET_APART = PREMIUM["newyear-2027"].krw + PREMIUM.match.krw;

/**
 * A premium product page (plan-reconciled §4.6), rendered on the server per request: the name, the price and one gold
 * button to the free preview with a line on what is free and what is paid (or when it opens / 준비 중이에요), 이렇게 읽어요 (what is read, three steps, what one purchase holds), a sample
 * excerpt and the whole sample, the same action again as a secondary, the guide article and its questions, and the
 * refund summary. With `insideFirst` (2027 신년운세) what it holds sits beside the price and the sample comes before 이렇게 읽어요;
 * under its price, a month's share of it and how the chart is made, linked to the evidence page (실행안 D2·D7).
 * `open`: this device may start it now (premiumOpen).
 */
export function PremiumLanding({ id, open, now }: { id: PremiumId; open: boolean; now: number }) {
  const spec = PREMIUM[id];
  const copy = LANDING[id];
  const soon = !open && spec.opensAt !== undefined && spec.opensAt > now;
  // A placeholder (mock) sample is never shown as one: no excerpt, no link to it (all three are approved real ones since 2026-10-20).
  const excerpt = sampleApproved(id) ? sampleExcerpt(id) : null;
  const guide = findArticle(copy.guide);
  // The set under the second button, only while it is sold to everyone; its button waits under the free preview (PremiumUnlock).
  const set = id === "newyear-2027" && open && setOpen(false, now);
  const action = (primary: boolean) =>
    open ? (
      <>
        <Button href={copy.start} variant={primary ? "primary" : "secondary"} block trailing="→">
          {copy.next.action}
        </Button>
        <p className={s.note}>{`${copy.free} · 전체 풀이 ${won(spec.krw)} · 자동결제 없음`}</p>
      </>
    ) : (
      <p className={s.state}>{soon && spec.opensAt !== undefined ? opensAtText(spec.opensAt) : "준비 중이에요"}</p>
    );

  const inside = (
    <ul className={s.checks} aria-label="한 번 결제하면 담기는 것">
      {(copy.inside ?? spec.scope).map((line) => (
        <li key={line}>
          <CheckIcon />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
  const sample = excerpt ? (
    <section className={s.section} aria-labelledby="premium-sample">
      <h2 id="premium-sample" className={s.sectionTitle}>
        샘플로 미리 보기
      </h2>
      <p className={s.note}>{`가상의 입력으로 만든 샘플이에요 · ${PREMIUM_SAMPLES[id].input.summary}`}</p>
      <Paper as="div" className={s.excerpt}>
        <h3 className={s.excerptHeading}>{excerpt.from ? `${excerpt.from} · ${excerpt.heading}` : excerpt.heading}</h3>
        <p className={s.excerptBody}>{excerpt.body}</p>
      </Paper>
      {excerpt.gloss ? <p className={s.note}>{excerpt.gloss}</p> : null}
      <Link href={`${premiumPath(id)}/sample`} className={s.more}>
        샘플 전체 보기 →
      </Link>
    </section>
  ) : null;

  return (
    <article className={s.page} aria-labelledby="premium-title">
      <header className={s.head}>
        <p className={s.eyebrow}>프리미엄 풀이</p>
        <h1 id="premium-title" className={s.title}>
          {spec.name}
        </h1>
        <p className={s.sub}>{spec.sub}</p>
        {copy.insideFirst ? inside : null}
        <p className={s.price}>
          {won(spec.krw)}
          <span className={s.priceUnit}>1회</span>
        </p>
        {copy.perMonth ? <p className={`${s.note} ${s.perMonth}`}>{copy.perMonth}</p> : null}
        {id === "newyear-2027" ? (
          <p className={s.trust}>
            {/* no-break space: the dot stays with the words before it when the link wraps */}
            {`${chartTrustLine()}\u00a0· `}
            <Link href={evidenceHref("saju")}>근거 보기 →</Link>
          </p>
        ) : null}
        {action(true)}
        {open && copy.easy ? <p className={s.note}>{copy.easy}</p> : null}
      </header>

      {copy.insideFirst ? sample : null}

      <section className={s.section} aria-labelledby="premium-how">
        <h2 id="premium-how" className={s.sectionTitle}>
          이렇게 읽어요
        </h2>
        <p className={s.text}>{copy.method}</p>
        <ol className={s.steps}>
          {copy.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {copy.insideFirst ? null : (
          <>
            <h3 className={s.subTitle}>한 번 결제하면 담기는 것</h3>
            {inside}
          </>
        )}
      </section>

      {copy.insideFirst ? null : sample}

      <div className={s.again}>
        {action(false)}
        {set ? (
          <Link href={SET_START_HREF} className={s.more}>
            {`${PREMIUM.match.name}까지 세트 ${won(SITE.price.set.krw)}(따로 ${won(SET_APART)}) 보기 →`}
          </Link>
        ) : null}
      </div>

      <section className={s.section} aria-labelledby="premium-more">
        <h2 id="premium-more" className={s.sectionTitle}>
          더 알아보기
        </h2>
        {guide ? (
          <Link href={guideHref(`/guide/${guide.slug}`)} className={s.guide}>
            <span className={s.guideLabel}>가이드 글</span>
            <span className={s.guideTitle}>{guide.title}</span>
          </Link>
        ) : null}
        <ul className={info.list}>
          {copy.faqs.map((faq, i) => (
            <li key={faq.q}>
              <AccordionItem id={`premium-faq-${i + 1}`} title={faq.q}>
                <p>{faq.a}</p>
              </AccordionItem>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.section} aria-labelledby="premium-refund">
        <h2 id="premium-refund" className={s.sectionTitle}>
          결제와 환불
        </h2>
        <p className={s.text}>
          {/* The Android app pays with Google Play. */}
          <span className="web-only">토스페이먼츠에서 한 번만 결제하고, 자동으로 다시 결제되지 않아요. </span>
          {`결제하면 바로 풀이를 적기 시작하고, 적기 시작하면 청약철회가 제한돼요. 열기 전에는 결제일로부터 ${REFUND_DAYS}일 안에 전액 환불받을 수 있어요. 다 받기 전에 화면을 닫거나 연결이 끊겨도 3번까지 다시 열어 끝까지 받을 수 있어요. `}
          <Link href="/refund">환불 정책</Link>
        </p>
      </section>
    </article>
  );
}
