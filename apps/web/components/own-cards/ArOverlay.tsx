"use client";

import { useEffect, useRef } from "react";
import { cardToScreen, lerpQuad, type Point, type Quad } from "@/lib/ownCards/geometry";
import { prefersReducedMotion } from "@/lib/motion";
import s from "./ArOverlay.module.css";

type ArOverlayProps = {
  /** The card the camera sees, in this overlay's own pixels; null once it is gone. */
  quad: Quad | null;
  width: number;
  height: number;
  /** Places on the card (its unit square) that carry the numbers of the note below. */
  pins: ReadonlyArray<Point>;
  /** "완드 3 · 정방향", on a plate that follows the card. */
  title: string;
  /** Under the name, smaller: its page in Waite's book. */
  detail?: string;
};

/** How long a corner bracket runs along its edge. */
const ARM = 0.18;
/** Share of the way to the newest sighting covered per frame: quick to follow, no jitter. */
const EASE = 0.35;

const along = (from: Point, to: Point, t: number): Point => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
const spot = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** Four corner brackets, as one path. */
function brackets(quad: Quad): string {
  return quad
    .map((corner, i) => `M${spot(along(corner, quad[(i + 3) % 4]!, ARM))}L${spot(corner)}L${spot(along(corner, quad[(i + 1) % 4]!, ARM))}`)
    .join("");
}

/**
 * What is drawn onto the visitor's own card: gold corners, numbered pins on the things to look at, and the card's name.
 * It is moved outside React, once per screen frame, so it glides between the camera's sightings. Decoration only: the
 * panel under the camera says the same in words.
 */
export function ArOverlay({ quad, width, height, pins, title, detail }: ArOverlayProps) {
  const root = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const shade = useRef<SVGPathElement>(null);
  const plate = useRef<HTMLParagraphElement>(null);
  const shown = useRef<Quad | null>(null);
  const target = useRef<Quad | null>(quad);
  const last = useRef<string | null>(null);

  useEffect(() => {
    // Another card: start on it, instead of flying over from the last one.
    if (last.current !== title) shown.current = null;
    last.current = title;
    target.current = quad;
  }, [quad, title]);

  useEffect(() => {
    const still = prefersReducedMotion();
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const to = target.current;
      if (!to || !root.current) return;
      const now = shown.current && !still ? lerpQuad(shown.current, to, EASE) : to;
      shown.current = now;
      path.current?.setAttribute("d", brackets(now));
      shade.current?.setAttribute("d", `M0 0H${width}V${height}H0Z M${now.map(spot).join("L")}Z`);
      const map = cardToScreen(now);
      root.current.querySelectorAll<HTMLElement>("[data-pin]").forEach((pin, i) => {
        const at = pins[i];
        if (!at) return;
        const [x, y] = map(at);
        pin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });
      if (plate.current) {
        const xs = now.map(([x]) => x);
        const bottom = Math.max(...now.map(([, y]) => y));
        const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
        const half = plate.current.offsetWidth / 2;
        const x = Math.min(Math.max(middle, half + 8), width - half - 8);
        // Under the card; without room there, along the top of the window, clear of the name printed at the card's foot.
        const under = bottom + 10;
        const y = under + plate.current.offsetHeight + 8 <= height ? under : 8;
        plate.current.style.transform = `translate(${(x - half).toFixed(1)}px, ${y.toFixed(1)}px)`;
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [width, height, pins]);

  return (
    <div ref={root} className={s.overlay} data-on={quad ? "" : undefined} aria-hidden="true">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <path ref={shade} className={s.shade} fillRule="evenodd" />
        <path ref={path} className={s.corners} />
      </svg>
      {pins.map((pin, i) => (
        <span key={`${title}-${pin.join()}`} data-pin="" className={s.pin}>
          <span className={s.dot} style={{ animationDelay: `${160 + i * 140}ms` }}>
            {i + 1}
          </span>
        </span>
      ))}
      <p ref={plate} className={s.plate}>
        {title}
        {detail ? <span className={s.detail}>{detail}</span> : null}
      </p>
    </div>
  );
}
