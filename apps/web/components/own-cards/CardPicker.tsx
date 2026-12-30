"use client";

import { useState } from "react";
import { TarotCard } from "@/components/tarot/TarotCard";
import { Chip } from "@/components/ui/Chip";
import { Modal } from "@/components/ui/Modal";
import type { FrontDeck } from "@/lib/deck";
import { CARD_GROUPS, findCards, type CardGroup } from "@/lib/ownCards/search";
import type { CardNotes } from "@/lib/ownCards/types";
import s from "./CardPicker.module.css";

type CardPickerProps = {
  open: boolean;
  onClose: () => void;
  onPick: (cardId: string) => void;
  notes: CardNotes;
  /** "지금 마음 자리의 카드": which card is asked for. */
  title: string;
  /** Cards lying on the table already: a deck has each card once. */
  taken?: readonly string[];
  /** The pictures the visitor's cards wear. */
  deck?: FrontDeck;
};

/** Names a card by hand, for a deck the camera does not know or a phone without one: by group, or by typing its name. */
export function CardPicker({ open, onClose, onPick, notes, title, taken = [], deck = "rws1909" }: CardPickerProps) {
  const [group, setGroup] = useState<CardGroup>("major");
  const [query, setQuery] = useState("");
  const cards = open ? findCards(query, group, notes) : [];
  return (
    <Modal open={open} onClose={onClose} labelledBy="card-picker-title">
      <h2 id="card-picker-title" className={s.title}>
        {title}
      </h2>
      <input
        className={s.search}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="예: 여황제, 컵 3, The Star"
        aria-label="카드 이름으로 찾기"
        autoComplete="off"
        enterKeyHint="search"
      />
      {query.trim() ? null : (
        <div className={s.groups} role="group" aria-label="카드 묶음">
          {CARD_GROUPS.map(({ value, label }) => (
            <Chip key={value} selected={value === group} onClick={() => setGroup(value)}>
              {label}
            </Chip>
          ))}
        </div>
      )}
      {cards.length > 0 ? (
        <ul className={s.grid}>
          {cards.map((card) => {
            const used = taken.includes(card.id);
            return (
              <li key={card.id}>
                <button type="button" className={s.card} disabled={used} onClick={() => onPick(card.id)}>
                  <TarotCard cardId={card.id} faceUp size="sm" deck={deck} imageSizes="84px" loading="lazy" className={s.face} />
                  <span className={s.name}>{card.names.ko}</span>
                  {used ? <span className={s.used}>놓았어요</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={s.none} role="status">
          그런 이름의 카드가 없어요. 카드 아래쪽에 적힌 영어 이름으로도 찾을 수 있어요.
        </p>
      )}
    </Modal>
  );
}
