import type { ReactNode } from "react";
import s from "./GuideBlocks.module.css";

/**
 * The frame every guide diagram shares (GuideDiagram, GuideSajuDiagram): a figure holding an inline SVG named by a
 * <title> and described by a <desc>, with any longer labels in an HTML legend so they wrap at 360px. `id` makes every SVG
 * id unique on the page.
 */

export function Figure({
  id,
  title,
  desc,
  viewBox,
  legend,
  caption,
  children,
}: {
  id: string;
  title: string;
  desc: string;
  viewBox: string;
  legend?: ReactNode;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <figure className={`${s.block} ${s.diagram}`}>
      <svg className={s.diagramSvg} viewBox={viewBox} role="img" aria-labelledby={`${id}-title`} aria-describedby={`${id}-desc`}>
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{desc}</desc>
        {children}
      </svg>
      {legend}
      {caption ? <figcaption className={s.caption}>{caption}</figcaption> : null}
    </figure>
  );
}

export const round = (n: number) => Math.round(n * 10) / 10;

/** An arrowhead for lines that end at a marker; `className` sets its fill. */
export const Arrow = ({ id, className }: { id: string; className: string | undefined }) => (
  <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0 0L10 5L0 10z" className={className} />
  </marker>
);
