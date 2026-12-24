"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CardScanner } from "@/components/own-cards/CardScanner";
import { Button } from "@/components/ui/Button";
import { trackKo } from "@/lib/analytics.ko";
import { OWN_TAROT_HREF } from "@/lib/freshStart";
import type { CardNotes } from "@/lib/ownCards/types";
import s from "./my-cards.module.css";

/** Point the camera at one card, no login; from there, or straight away, on to a reading with one's own cards. */
export function TryScan({ notes }: { notes: CardNotes }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <div className={s.actions}>
      <Button
        block
        onClick={() => {
          trackKo("tool_start", { tool: "own_cards" });
          setOpen(true);
        }}
      >
        카드 한 장 비춰 보기
      </Button>
      <Button variant="secondary" block href={OWN_TAROT_HREF}>
        내 카드로 풀이 보기
      </Button>
      <p className={s.free}>카드 비춰 보기는 로그인 없이 무료예요</p>
      {open ? <CardScanner notes={notes} acceptLabel="질문 정하고 새로 뽑으러 가기" onAccept={() => router.push(OWN_TAROT_HREF)} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
