"use client";

import type { CardDef } from "@starlog/core";
import Link from "next/link";
import { useState } from "react";
import { TarotCard } from "@/components/tarot/TarotCard";
import { cardPath } from "@/lib/cardPath";
import { CARD_GROUPS, findCards } from "@/lib/ownCards/search";
import s from "./card.module.css";

type Names = Readonly<Record<string, { aka: readonly string[]; line: string }>>;

function Cards({ cards }: { cards: readonly CardDef[] }) {
  return (
    <ul className={s.grid}>
      {cards.map((card) => (
        <li key={card.id}>
          {/* No prefetch: 78 pages would load with the list. */}
          <Link href={cardPath(card.id)} prefetch={false} className={s.card}>
            <TarotCard cardId={card.id} faceUp size="sm" deck="starlog" imageSizes="110px" loading="lazy" className={s.face} />
            <span className={s.name}>
              {card.roman === undefined ? null : <span className={s.roman}>{card.roman} </span>}
              {card.names.ko}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The only card found: larger, its line beside it. */
function OneCard({ card, line }: { card: CardDef; line: string }) {
  return (
    <Link href={cardPath(card.id)} prefetch={false} className={s.one}>
      <TarotCard cardId={card.id} faceUp size="sm" deck="starlog" imageSizes="120px" className={s.oneFace} />
      <span className={s.oneText}>
        <strong>{card.names.ko}</strong>
        <span>{line}</span>
        <span className={s.more}>뜻 보기</span>
      </span>
    </Link>
  );
}

/** The 78 cards in their five groups, or the ones a typed name or number finds. */
export function CardFinder({ names }: { names: Names }) {
  const [query, setQuery] = useState("");
  const typed = query.trim() !== "";
  const found = typed ? findCards(query, "major", names) : [];
  return (
    <>
      <div className={s.find}>
        <label htmlFor="card-search" className={s.label}>
          카드 이름이나 번호
        </label>
        <input
          id="card-search"
          className={s.search}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="예: 별, 17, 컵 3"
          autoComplete="off"
          enterKeyHint="search"
        />
        <p className={s.status} role="status">
          {!typed ? "메이저는 위쪽 번호, 나머지는 아래쪽 이름을 넣어요." : found.length > 0 ? `카드 ${found.length}장을 찾았어요` : "그런 카드가 없어요. 메이저는 위쪽 번호, 나머지는 아래쪽 이름을 넣어요."}
        </p>
      </div>
      {found.length === 1 ? (
        <OneCard card={found[0]!} line={names[found[0]!.id]!.line} />
      ) : typed ? (
        <Cards cards={found} />
      ) : (
        <>
          <nav className={s.groups} aria-label="카드 묶음">
            {CARD_GROUPS.map(({ value, label }) => (
              <a key={value} href={`#${value}`}>
                {label}
              </a>
            ))}
          </nav>
          {CARD_GROUPS.map(({ value, label }) => {
            const cards = findCards("", value, names);
            return (
              <section key={value} id={value} className={s.group} aria-labelledby={`${value}-title`}>
                <h2 id={`${value}-title`} className={s.h2}>
                  {label} <span className={s.count}>{cards.length}장</span>
                </h2>
                <Cards cards={cards} />
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
