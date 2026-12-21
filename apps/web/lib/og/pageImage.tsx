import type { ReactElement } from "react";
import { GOLD, INK, INK_SUB, NIGHT, starField } from "./bondsImage";
import { OG_CARD } from "./cardsImage";
import type { PageOg } from "./pages";

/**
 * A page's own link preview (1200×630, lib/og/pages.ts): its title big in two lines in the middle, 사주주 in hanbok (the
 * owner's art, as PNG) at one side of a ring, and the host. Read in a feed about 360px wide, so no words are under 38px, and
 * all of them stay inside the middle 630px, which is what a square crop keeps.
 */

export const PAGE_OG_SIZE = OG_CARD;

export interface PageOgData extends PageOg {
  /** 사주주 as a PNG data URI; undefined when it could not be read */
  art?: string;
  host: string;
}

/** Each page's colors, from the site's tokens (app/globals.css): the night, the lilac --tone-start, and the --paper with its ink and gold. */
const LOOKS: Record<PageOg["look"], { ground: string; accent: string; ink: string; sub: string; ring: string; ringOpacity: number; stars: boolean }> = {
  night: { ground: NIGHT, accent: GOLD, ink: INK, sub: INK_SUB, ring: "#3a3590", ringOpacity: 0.45, stars: true },
  lilac: { ground: "#cfc6ff", accent: "#2e2a78", ink: "#2b2140", sub: "#2b2140", ring: "#f1ecff", ringOpacity: 0.55, stars: false },
  paper: { ground: "#f7efe0", accent: "#8a6416", ink: "#2b2140", sub: "#5a4f6e", ring: "#f3dca1", ringOpacity: 0.6, stars: false },
};

const ART = 400;
/** the ring's radius: wide enough that no word touches its line, so it runs off the top and bottom */
const RING = 460;
/** the words, inside the middle square */
const COLUMN = { left: 285, width: 630 } as const;

/** The ring and its dots, the first at the top (the dots above and below the picture are cut off with the ring). */
function ring(dots: number, look: (typeof LOOKS)["night"]): ReactElement {
  const { width, height } = PAGE_OG_SIZE;
  const [cx, cy] = [width / 2, height / 2];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: 0, top: 0 }}>
      <circle cx={cx} cy={cy} r={RING} fill={look.ring} fillOpacity={look.ringOpacity} stroke={look.accent} strokeOpacity="0.45" strokeWidth="2" />
      {Array.from({ length: dots }, (_, i) => {
        const turn = (i / dots) * 2 * Math.PI;
        return <circle key={i} cx={cx + RING * Math.sin(turn)} cy={cy - RING * Math.cos(turn)} r="9" fill={look.accent} />;
      })}
    </svg>
  );
}

export function pageOgImage(data: PageOgData): ReactElement {
  const { width, height } = PAGE_OG_SIZE;
  const look = LOOKS[data.look];
  // Five syllables ("나의 키워드") fill the column at the smaller size; four and fewer get more.
  const size = Math.max(...data.title.map((line) => line.replace(/\s/g, "").length)) > 4 ? 114 : 136;
  return (
    <div style={{ position: "relative", display: "flex", width: "100%", height: "100%", background: look.ground, color: look.ink, fontFamily: "Sans" }}>
      {ring(data.dots, look)}
      {/* A star between two letters reads as a smudge, so none falls in the words' column. */}
      {look.stars
        ? starField(width, height, 90, 27).filter((star) => {
            const { left } = (star.props as { style: { left: number } }).style;
            return left < COLUMN.left || left > COLUMN.left + COLUMN.width;
          })
        : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {data.art ? <img src={data.art} width={ART} height={ART} style={{ position: "absolute", bottom: 20, left: data.side === "left" ? -30 : width - ART + 30 }} /> : null}
      <div style={{ position: "absolute", left: COLUMN.left, top: 0, width: COLUMN.width, height, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", color: look.accent, fontSize: 46, fontWeight: 700, whiteSpace: "nowrap" }}>{data.eyebrow}</div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 8, fontFamily: "Serif", fontSize: size, fontWeight: 700, lineHeight: 1.16 }}>
          <div style={{ display: "flex", color: look.accent }}>{data.title[0]}</div>
          <div style={{ display: "flex", whiteSpace: "nowrap" }}>{data.title[1]}</div>
        </div>
        <div style={{ display: "flex", marginTop: 18, color: look.sub, fontSize: 42, fontWeight: 700, whiteSpace: "nowrap" }}>{data.line}</div>
        <div style={{ display: "flex", marginTop: 18, color: look.accent, fontSize: 38 }}>{data.host}</div>
      </div>
    </div>
  );
}

/** The characters each font draws, for the subset fetch (lib/og/googleFont.ts). */
export function pageOgText(data: PageOgData): { serif: string; sans: string } {
  return { serif: data.title.join(""), sans: `${data.eyebrow}${data.line}${data.host}` };
}
