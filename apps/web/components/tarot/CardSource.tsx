import { scanOf } from "@/components/own-cards/scan";
import { QUOTE_PAGES } from "@/lib/ownCards/pages";
import s from "./ReadingArticle.module.css";

/** Under a card's part of an opened reading: where the card stands in the book its meaning starts from, one tap away. */
export function CardSource({ cardId }: { cardId: string }) {
  const page = QUOTE_PAGES[cardId];
  if (!page) return null;
  return (
    <p className={s.source}>
      카드 원전 · 웨이트 타로 해설서 {page}쪽 (1922년 재쇄본){" "}
      <a href={scanOf(page)} target="_blank" rel="noopener noreferrer">
        스캔 보기(영어)
      </a>
    </p>
  );
}
