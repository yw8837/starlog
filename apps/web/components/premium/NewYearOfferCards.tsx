"use client";

import Link from "next/link";
import { SITE, won } from "@/lib/config";
import { trackKo, type KoTool } from "@/lib/analytics.ko";
import { SET_PRODUCT_ID, productById, sellable } from "@/lib/pay/catalog";
import { PREMIUM, inWindow, premiumPath } from "@/lib/premium/products";
import { SET_START_HREF } from "@/lib/premium/setStart";
import { usePremiumStatus } from "@/lib/premium/status";
import s from "./NewYearOfferCards.module.css";

const NEWYEAR = PREMIUM["newyear-2027"];
/** The set against its two readings bought apart (owner 2026-11-10: the real saving, nothing else), as /pricing says it. */
const SET_APART = NEWYEAR.krw + PREMIUM.match.krw;
const SET_SAVING = SET_APART - SITE.price.set.krw;

/**
 * The paid next step under a free result (2027 키워드, 나를 닮은 타로 카드, 지금의 한 장): 2027 신년운세 where it is on sale
 * here (visible on this device by GET /api/premium/status, as every premium entry asks, inside its sales window, and open for
 * purchase, so a tap never lands on a 준비 중 page), and
 * the 신년운세 + 프리미엄 궁합 set beside it only while the server sells it (status.set.open, as /pricing decides) and inside
 * its own window (from its opening moment until 2027 신년운세 closes). Names and prices come from the config. Until the
 * status answers, on failure, while premium is off or past the window: nothing, so the static page never names a product
 * that may not be on sale. A tap sends `paid_cta_click` (lib/analytics.ko.ts, only with the visitor's consent).
 */
export function NewYearOfferCards({ tool }: { tool: KoTool }) {
  const status = usePremiumStatus();
  const now = Date.now();
  if (!status?.["newyear-2027"].visible || !inWindow(NEWYEAR, now)) return null;
  const one = status["newyear-2027"].open;
  const set = status.set?.open === true && sellable(productById(SET_PRODUCT_ID)!, now);
  if (!one && !set) return null;
  const click = (itemId: string) => () => trackKo("paid_cta_click", { tool, item_id: itemId });
  return (
    <section className={s.offers} aria-labelledby={`offer-${tool}`}>
      <h2 id={`offer-${tool}`} className={s.heading}>
        깊게 보는 풀이
      </h2>
      <div className={s.cards}>
        {one ? (
          <section className={s.card} aria-labelledby={`offer-${tool}-newyear`}>
            <h3 id={`offer-${tool}-newyear`} className={s.cardTitle}>
              {`${NEWYEAR.name} 전체 풀이`}
            </h3>
            <p className={s.cardSub}>{NEWYEAR.sub}</p>
            <p className={s.cardSub}>제목과 한 해 요약은 로그인하면 무료예요</p>
            <p className={s.price}>
              {won(NEWYEAR.krw)}
              <span className={s.priceUnit}>1회</span>
            </p>
            <Link href={premiumPath("newyear-2027")} className={s.link} aria-label={`${NEWYEAR.name} 무료 미리보기와 샘플 보기`} onClick={click(NEWYEAR.id)}>
              무료 미리보기와 샘플 보기 <span aria-hidden="true">→</span>
            </Link>
          </section>
        ) : null}
        {set ? (
          <section className={s.card} aria-labelledby={`offer-${tool}-set`}>
            <h3 id={`offer-${tool}-set`} className={s.cardTitle}>
              {`${SITE.price.set.name} 세트`}
            </h3>
            <p className={s.cardSub}>한 번 결제로 신년운세와 궁합 풀이를 모두 볼 수 있어요</p>
            <p className={s.price}>
              {won(SITE.price.set.krw)}
              <span className={s.priceUnit}>1회</span>
            </p>
            <p className={s.saving}>{`따로 사면 ${won(SET_APART)}, ${won(SET_SAVING)} 아껴요`}</p>
            <p className={s.cardSub}>신년운세 미리보기를 본 뒤 세트로 결제할 수 있어요</p>
            <Link href={SET_START_HREF} className={s.link} aria-label={`${SITE.price.set.name} 세트, 무료 미리보기부터 보기`} onClick={click(SET_PRODUCT_ID)}>
              무료 미리보기부터 보기 <span aria-hidden="true">→</span>
            </Link>
          </section>
        ) : null}
      </div>
    </section>
  );
}
