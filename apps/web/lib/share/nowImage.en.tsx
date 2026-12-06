import "server-only";
import type { ReactElement } from "react";
import { cardNameIn, getCard } from "@starlog/core";
import { getT } from "@/lib/i18n/server";
import { GOLD, INK, INK_SUB, NIGHT, starField } from "@/lib/og/bondsImage";
import { SHARE_OG, type ShareOgData } from "@/lib/og/cardsImage";

/**
 * The link preview of an English 지금의 한 장 share (plan 2026-12-02 6.2), 1200×600 like the Korean one: lib/og/cardsImage.tsx
 * shareOgImage's card layout copied, so the Korean picture is untouched, with English words only: "STARLOG" (no 스타로그),
 * and a face that cannot be read drawn as a plate with the English name and "Reversed". The site's address at the foot.
 */

/** One card as a gold-framed plate: roman numeral or suit rank, the English name, Reversed when reversed. */
function CardPlateEn({ cardId, reversed, width }: { cardId: string; reversed: boolean; width: number }): ReactElement {
  const card = getCard(cardId);
  return (
    <div
      style={{
        width,
        height: Math.round(width * 1.62),
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: Math.round(width * 0.08),
        border: `4px solid ${GOLD}`,
        backgroundImage: "linear-gradient(160deg, #3a3290 0%, #1d1850 100%)",
        boxShadow: "0 18px 40px rgba(5,3,15,0.5)",
        color: INK,
      }}
    >
      {card.roman ? <div style={{ display: "flex", color: GOLD, fontFamily: "Serif", fontSize: Math.round(width * 0.16), fontWeight: 700 }}>{card.roman}</div> : null}
      <div style={{ display: "flex", marginTop: 18, padding: "0 12px", textAlign: "center", fontFamily: "Serif", fontSize: Math.round(width * 0.11), fontWeight: 700 }}>
        {cardNameIn(cardId, "en")}
      </div>
      {reversed ? <div style={{ display: "flex", marginTop: 10, color: INK_SUB, fontSize: Math.round(width * 0.08) }}>{getT("en", "now")("shared.reversed")}</div> : null}
    </div>
  );
}

export function shareOgImageEn(data: ShareOgData): ReactElement {
  const { width, height } = SHARE_OG;
  const cards = (data.cards ?? []).slice(0, 3);
  const cardWidth = cards.length > 2 ? 148 : 176;
  return (
    <div style={{ position: "relative", display: "flex", width: "100%", height: "100%", backgroundColor: "#0d0a26", backgroundImage: NIGHT, color: INK, fontFamily: "Sans" }}>
      {starField(width, height, Math.round((width * height) / 14000))}
      <div style={{ position: "absolute", left: 72, top: 58, width: cards.length ? 580 : 1050, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", color: GOLD, fontSize: 24, fontWeight: 700, letterSpacing: 4 }}>STARLOG</div>
        <div style={{ display: "flex", marginTop: 20, color: INK_SUB, fontSize: 28 }}>{data.label}</div>
        <div style={{ display: "flex", marginTop: 12, fontFamily: "Serif", fontSize: 42, fontWeight: 700, lineHeight: 1.3 }}>{data.headline}</div>
        {data.body ? <div style={{ display: "flex", marginTop: 14, color: INK, fontSize: 28, lineHeight: 1.45 }}>{data.body}</div> : null}
      </div>
      {cards.length ? (
        <div style={{ position: "absolute", right: 64, top: 0, height, display: "flex", alignItems: "center", gap: 16 }}>
          {cards.map((card, i) =>
            card.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${card.cardId}-${i}`}
                src={card.src}
                width={cardWidth}
                height={Math.round(cardWidth * (416 / 240))}
                // satori refuses `transform: undefined` (the whole image fails): an upright face carries no transform at all.
                style={{ borderRadius: 12, boxShadow: "0 18px 40px rgba(5,3,15,0.5)", ...(card.reversed ? { transform: "rotate(180deg)" } : {}) }}
              />
            ) : (
              <CardPlateEn key={`${card.cardId}-${i}`} cardId={card.cardId} reversed={card.reversed} width={cardWidth} />
            ),
          )}
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 72, bottom: 44, display: "flex", color: GOLD, fontSize: 24, letterSpacing: 2 }}>{data.host}</div>
    </div>
  );
}

/** The text the picture draws, for the font subsets (lib/og/googleFont.ts ogFonts). */
export function shareOgTextEn(data: ShareOgData): { serif: string; sans: string } {
  const plates = (data.cards ?? []).map((card) => `${getCard(card.cardId).roman ?? ""}${cardNameIn(card.cardId, "en")}`).join("");
  return { serif: `${data.headline}${plates}`, sans: `STARLOG ${data.label} ${data.body ?? ""} ${getT("en", "now")("shared.reversed")} ${data.host}` };
}
