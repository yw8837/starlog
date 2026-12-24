"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ChevronIcon } from "@/components/home/icons";
import s from "@/components/home/home.module.css";
import { DECK_NEWS_PATH } from "@/lib/deckNews/shared";
import { deckNewsOpen } from "@/lib/legal";

const noSubscribe = () => () => {};

/**
 * 덱 소식 in one thin line, on the home and /my-cards, from DECK_NEWS_DATE. By this browser's clock and absent from the server's
 * HTML, since both pages are cached. Not in the app, which takes no sign-up (app/(ko)/deck/page.tsx). `className`: the cell it sits in, so a day without the line leaves no gap.
 */
export function DeckNewsLine({ className }: { className?: string }) {
  if (!useSyncExternalStore(noSubscribe, () => deckNewsOpen(), () => false)) return null;
  return (
    <div className={className ? `web-only ${className}` : "web-only"}>
      <Link href={DECK_NEWS_PATH} className={s.thinLine}>
        <span>
          <strong className={s.thinLineTitle}>고양이 타로, 실제 카드로 나오면?</strong> · 소식 받기
        </span>
        <ChevronIcon size={16} />
      </Link>
    </div>
  );
}
