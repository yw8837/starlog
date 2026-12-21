"use client";

import { PremiumRows } from "@/components/premium/PremiumRows";
import rows from "@/components/premium/PremiumRows.module.css";
import { OpeningOnly } from "@/components/ui/OpeningOnly";
import { OPENING_LAST_DAY } from "@/lib/config";
import { usePremiumStatus } from "@/lib/premium/status";
import s from "./home.module.css";

/**
 * The home's 2027 신년운세 banner (sales 2026-11-10 item 5, owner decision 2026-11-10): the existing product at its
 * price, never gold, only where it is on sale (PremiumRows: nothing while premium is off or the status is unknown).
 * One compact line under the hook, above the 고민 판 (2026-12-22), saying what a login shows for free and what is paid. Its
 * room (one row's height) is kept until the status answers and while it is on sale, so the cards below do not jump under a
 * finger; once the status says it is not on sale, or cannot be read, the room folds away (review 2026-12-22 round 2 #1).
 */
export function HomeYearBanner({ className }: { className?: string }) {
  const status = usePremiumStatus();
  if (status !== undefined && !(status?.["newyear-2027"].visible && status["newyear-2027"].open)) return null;
  return (
    <div className={rows.room}>
      <PremiumRows
        ids={["newyear-2027"]}
        onlyOpen
        look="line"
        title="2027년 미리 보기"
        lines={{ "newyear-2027": "한 해 요약은 로그인하면 무료, 열두 달은 유료" }}
        className={className}
      />
    </div>
  );
}

/** The 2027 신년운세 + 프리미엄 궁합 set, one line under the 고민 판, only while the server sells it (owner 2026-11-10; from 2026-12-01); its room is kept and folded as the banner's is. */
export function HomeSetLine({ className }: { className?: string }) {
  const status = usePremiumStatus();
  if (status !== undefined && status?.set?.open !== true) return null;
  return (
    <div className={`${rows.room} ${rows.setRoom}`}>
      <PremiumRows ids={[]} withSet look="line" title="2027년 세트" className={className} />
    </div>
  );
}

/**
 * One line on 오픈 기념 무료 until it ends (SITE.beta.openingEndsAt, 2026-11-30 23:59:59 KST), by the browser's clock: it
 * goes away by itself on 12월 1일 with no deploy, and the server refuses the free opening from then (lib/api/unlock.ts).
 */
export function OpeningNotice({ className }: { className?: string }) {
  return (
    <OpeningOnly>
      <p className={[s.openingNotice, className ?? ""].filter(Boolean).join(" ")}>{`오픈 기념 타로 전체 풀이 무료는 ${OPENING_LAST_DAY}까지예요. 로그인하면 계정마다 한 번 받을 수 있어요.`}</p>
    </OpeningOnly>
  );
}
