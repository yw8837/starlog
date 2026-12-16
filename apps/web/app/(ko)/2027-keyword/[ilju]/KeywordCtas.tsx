"use client";

import { NewYearOfferCards } from "@/components/premium/NewYearOfferCards";
import { Button } from "@/components/ui/Button";
import { NEW_SAJU_HREF } from "@/lib/freshStart";
import s from "../keyword.module.css";

/**
 * After a keyword: the paid offers (2027 신년운세, and the set beside it while it is sold; NewYearOfferCards decides, from
 * GET /api/premium/status and the sales windows, and shows nothing until it knows) and 사주 풀이 보기 to the saju start
 * always. Until the status answers, on failure, while premium is off or past the window, only the saju entry shows: the
 * static page never names a product that may not be on sale.
 */
export function KeywordCtas() {
  return (
    <div className={s.ctas}>
      <NewYearOfferCards tool="keyword_2027" />
      <Button href={NEW_SAJU_HREF} variant="secondary" block>
        사주 풀이 보기
      </Button>
    </div>
  );
}
