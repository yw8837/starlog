"use client";

import { useRef, useState } from "react";
import { TEMPLATES, cardNameIn, getCard, positionLabel } from "@starlog/core";
import { Button } from "@/components/ui/Button";
import { backImage, faceImage, useDeckPrefs } from "@/lib/deck";
import { apiLine } from "@/lib/i18n/apiLine.en";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type deepDrawCopy from "@/lib/i18n/messages/en/deepDraw.json";
import { postJson } from "@/lib/reading/api";
import s from "./EnDeepDraw.module.css";

/** One dealt card: the catalog's position key, its English name, the card and which way up it fell. */
export interface EnDeepCard {
  /** the catalog's (Korean) position key, as /api/tarot/draw answers it; never shown */
  position: string;
  /** the position in English (positionLabel "en"), as the English deep tarot reading names it */
  positionEn: string;
  cardId: string;
  orientation: "upright" | "reversed";
  reversed: boolean;
}

/**
 * What the English deep tarot teaser and reading take (POST /api/premium/tarot-deep/{teaser,reading} with `locale: "en"`): the
 * signed `drawToken` of a "deep-tarot" deal. The server reads the cards from the token, never from the client, so `cards` is
 * for showing them.
 */
export interface EnDeepDrawResult {
  templateId: "deep-tarot";
  drawToken: string;
  cards: EnDeepCard[];
}

export interface EnDeepDrawProps {
  copy: typeof deepDrawCopy;
  errors: typeof apiCopy;
  /** Called once with the dealt spread. */
  onDrawn: (draw: EnDeepDrawResult) => void;
  /** The question above the table, when the page shows none of its own. */
  heading?: string;
}

const TEMPLATE_ID = "deep-tarot";
const POSITIONS = TEMPLATES[TEMPLATE_ID].positions;
const COUNT = POSITIONS.length;
/** Face-down cards on the table (the English /now and three-card tables' 21); the taps only pick places, the server deals. */
const SPREAD = 21;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const knownCard = (id: unknown): id is string => {
  if (typeof id !== "string") return false;
  try {
    getCard(id);
    return true;
  } catch {
    return false;
  }
};

/** /api/tarot/draw's answer as a ten-card Celtic Cross in the template's order, or null. */
function toResult(data: unknown): EnDeepDrawResult | null {
  if (!isRecord(data) || typeof data.drawToken !== "string" || !data.drawToken || !Array.isArray(data.cards) || data.cards.length !== COUNT) return null;
  const cards = data.cards.flatMap((c, i): EnDeepCard[] =>
    isRecord(c) && c.position === POSITIONS[i] && typeof c.cardId === "string" && knownCard(c.cardId) && (c.orientation === "upright" || c.orientation === "reversed")
      ? [{ position: POSITIONS[i]!, positionEn: positionLabel("en", POSITIONS[i]!), cardId: c.cardId, orientation: c.orientation, reversed: c.orientation === "reversed" }]
      : [],
  );
  return cards.length === COUNT ? { templateId: TEMPLATE_ID, drawToken: data.drawToken, cards } : null;
}

/**
 * The English ten-card Celtic Cross draw (plan 2026-12-07, design D1: deep tarot in English): the three-card draw of
 * app/(intl)/en/tarot/draw for ten cards. Pick ten of the face-down cards, POST /api/tarot/draw {templateId: "deep-tarot",
 * picks}, show the dealt cards on the Starlog deck in English lettering under their English positions, and hand the spread to
 * `onDrawn`. No payment and no reading here: the page around it asks for those. Copy and error lines are handed in (a client
 * file may not import an English catalog); an error is worded by its code, never the server's Korean message.
 */
export function EnDeepDraw({ copy, errors, onDrawn, heading }: EnDeepDrawProps) {
  const { back } = useDeckPrefs();
  const [picks, setPicks] = useState<number[]>([]);
  const [dealt, setDealt] = useState<EnDeepDrawResult | null>(null);
  const [error, setError] = useState("");
  const sending = useRef(false);

  const deal = async (chosen: number[]) => {
    if (sending.current) return;
    sending.current = true;
    const res = await postJson<unknown>("/api/tarot/draw", { templateId: TEMPLATE_ID, picks: chosen });
    sending.current = false;
    const result = res.ok ? toResult(res.data) : null;
    if (!result) return setError(res.ok ? errors.default : apiLine(errors, res.error.code, res.error));
    setDealt(result);
    onDrawn(result);
  };

  const pick = (index: number) => {
    if (dealt || error || picks.length >= COUNT || picks.includes(index)) return;
    const next = [...picks, index];
    setPicks(next);
    if (next.length === COUNT) void deal(next);
  };

  const again = () => {
    setPicks([]);
    setError("");
  };

  if (dealt) {
    return (
      <section className={s.dealt} aria-labelledby="en-deep-dealt">
        <h2 id="en-deep-dealt" className={s.label}>
          {copy.dealt}
        </h2>
        <ol className={s.spread}>
          {dealt.cards.map((card) => {
            const name = card.reversed ? copy.reversed.replace("{card}", cardNameIn(card.cardId, "en")) : cardNameIn(card.cardId, "en");
            return (
              <li key={card.position} className={s.spreadCard}>
                <span className={s.position}>{card.positionEn}</span>
                <div className={s.face} role="img" aria-label={name}>
                  <img
                    src={faceImage(card.cardId, "sm", "starlog-en")}
                    alt=""
                    width={600}
                    height={1040}
                    draggable={false}
                    decoding="async"
                    className={card.reversed ? s.upsideDown : undefined}
                  />
                </div>
                <span className={s.cardName}>{name}</span>
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  return (
    <div className={s.draw}>
      {heading ? <h2 className={s.heading}>{heading}</h2> : null}
      <p className={s.status} role="status">
        {picks.length === 0 ? copy.pick : picks.length < COUNT ? copy.picked.replace("{count}", String(picks.length)) : error ? "" : copy.dealing}
      </p>
      <div className={s.table} role="group" aria-label={copy.table}>
        {Array.from({ length: SPREAD }, (_, index) => (
          <button
            key={index}
            type="button"
            className={s.slot}
            data-picked={picks.includes(index) ? "" : undefined}
            aria-pressed={picks.includes(index)}
            aria-label={copy.card.replace("{n}", String(index + 1))}
            disabled={picks.length >= COUNT && !picks.includes(index)}
            onClick={() => pick(index)}
          >
            <img src={backImage(back, "sm")} alt="" width={600} height={1040} draggable={false} />
          </button>
        ))}
      </div>
      {error ? (
        <div className={s.actions}>
          <p role="alert">{error}</p>
          <Button block variant="secondary" onClick={again}>
            {copy.retry}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
