import type { Orientation } from "@starlog/core";
import type { CardNote, GlossSource } from "@/lib/ownCards/types";
import { scanOf } from "./scan";
import s from "./CardNoteView.module.css";

/** Every meaning says whose it is. */
const BY: Record<GlossSource, string> = { modern: "요즘 해석", starlog: "스타로그 풀이" };

type CardNoteViewProps = {
  /** null: which way up it lies is not said yet, so no keywords. */
  orientation: Orientation | null;
  note: CardNote;
  /** Numbers matching the pins on the camera's picture. */
  numbered?: boolean;
  /** The words alone: the rest speaks of the 1909 picture, which is not the one on the table. */
  wordsOnly?: boolean;
};

/** What a card says on 내 카드로 보기: keywords for the side it lies on, what to look at in the picture, and Waite's own sentence with its page. */
export function CardNoteView({ orientation, note, numbered = false, wordsOnly = false }: CardNoteViewProps) {
  if (wordsOnly) return orientation ? <p className={s.keywords}>{note[orientation].join(" · ")}</p> : null;
  const List = numbered ? "ol" : "ul";
  return (
    <div className={s.note}>
      {orientation ? <p className={s.keywords}>{note[orientation].join(" · ")}</p> : null}
      <p className={s.label}>1909년 원판 그림에서 먼저 볼 곳</p>
      <List className={s.look} data-numbered={numbered ? "" : undefined}>
        {note.look.map(({ see, means, by }) => (
          <li key={see}>
            <span className={s.see}>{see}</span>
            {means ? (
              <span className={s.means}>
                {by ? <b>{BY[by]}</b> : null} {means}
              </span>
            ) : null}
          </li>
        ))}
      </List>
      {note.mixup ? (
        <p className={s.mixup}>
          <b>헷갈리기 쉬운 점</b> {note.mixup}
        </p>
      ) : null}
      <figure className={s.source}>
        <blockquote>{note.quote}</blockquote>
        <figcaption>
          <b>웨이트 원전</b> 『The Pictorial Key to the Tarot』 {note.page}쪽 (1922년 재쇄본) · 우리말 옮김{" "}
          <a href={scanOf(note.page)} target="_blank" rel="noopener noreferrer">
            원문 스캔 보기(영어)
          </a>
        </figcaption>
      </figure>
    </div>
  );
}
