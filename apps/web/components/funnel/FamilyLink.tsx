"use client";

import { Button } from "@/components/ui/Button";
import { trackKo, type KoFamilyTool } from "@/lib/analytics.ko";
import s from "./FamilyLink.module.css";

/**
 * 가족·친구 것도 보기 at the bottom of a result: the same tool's or reading's input, opened as that flow opens it (a fresh-start
 * address, or the result page's own form). Nothing about the person shown here is carried or kept. `keepsNoBirth` adds the
 * line that the birth date is not saved: only where that flow really keeps none (the 2027 키워드 and 나를 닮은 타로 카드
 * forms; the saju flows save the profile on this device). A tap sends `family_cta_click` (only with the visitor's consent).
 */
export function FamilyLink({ href, tool, keepsNoBirth = false }: { href: string; tool: KoFamilyTool; keepsNoBirth?: boolean }) {
  return (
    <div className={s.family}>
      <Button href={href} variant="secondary" block onClick={() => trackKo("family_cta_click", { tool })}>
        가족·친구 것도 보기
      </Button>
      {keepsNoBirth ? <p className={s.note}>생년월일은 저장하지 않아요</p> : null}
    </div>
  );
}
