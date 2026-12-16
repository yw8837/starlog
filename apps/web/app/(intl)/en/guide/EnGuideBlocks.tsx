import { getCard } from "@starlog/core";
import { TarotCard } from "@/components/tarot/TarotCard";
import type { GuideBlock, GuideCalloutTone } from "@/lib/guideMeta";
import { getT } from "@/lib/i18n/server";
import { GuideChart } from "../../../(ko)/guide/GuideChart";
import s from "../../../(ko)/guide/GuideBlocks.module.css";
import { EnGuideText } from "./EnGuideText";

/**
 * An English article section's rich blocks (app/(ko)/guide/GuideBlocks.tsx for English: the Korean file keeps its Korean
 * callout labels and card names, and must not import English copy, scripts/check-client-bundle.mjs): the cream paper's
 * block styles, English labels from messages/en/guide.json, the cards' English names, EnGuideText for links. A chart is
 * the Korean GuideChart with locale "en". A diagram (its labels are drawn in Korean) shows its caption only.
 */

/** A column with a cell longer than this wraps; shorter columns keep each cell on one line (as GuideBlocks). */
const LONG_CELL = 12;
const TIGHT_CELL = 5;

function Block({ block, id }: { block: GuideBlock; id: string }) {
  const t = getT("en", "guide");
  const tone: Record<GuideCalloutTone, string> = { tip: t("article.tone.tip"), note: t("article.tone.note"), caution: t("article.tone.caution") };
  switch (block.kind) {
    case "p":
      return (
        <p className={`${s.block} ${s.p}`}>
          <EnGuideText text={block.text} />
        </p>
      );
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className={`${s.block} ${s.list}`}>
          {block.items.map((item) => (
            <li key={item}>
              <EnGuideText text={item} />
            </li>
          ))}
        </List>
      );
    }
    case "table": {
      const widest = block.head.map((head, column) => Math.max(head.length, ...block.rows.map((row) => (row[column] ?? "").length)));
      const wraps = widest.map((length) => length > LONG_CELL);
      const keep = (column: number) => (wraps[column] ? undefined : widest[column]! <= TIGHT_CELL ? `${s.nowrap} ${s.tight}` : s.nowrap);
      return (
        <div className={`${s.block} ${s.tableWrap}`} role="region" aria-labelledby={`${id}-caption`} tabIndex={0}>
          <table className={s.table}>
            <caption id={`${id}-caption`} className={s.tableCaption}>
              {block.caption}
            </caption>
            <thead>
              <tr>
                {block.head.map((cell, column) => (
                  <th key={cell} scope="col" className={keep(column)}>
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map(([first, ...rest], r) => (
                <tr key={r}>
                  <th scope="row" className={keep(0)}>
                    {first}
                  </th>
                  {rest.map((cell, i) => (
                    <td key={i} className={keep(i + 1)}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "figure":
      return (
        <figure className={`${s.block} ${s.figure}`}>
          <img
            src={block.src}
            alt={block.alt}
            width={block.width}
            height={block.height}
            loading="lazy"
            decoding="async"
            className={block.height > block.width ? `${s.image} ${s.imagePortrait}` : s.image}
          />
          {block.caption ? <figcaption className={s.caption}>{block.caption}</figcaption> : null}
        </figure>
      );
    case "callout":
      return (
        <div className={`${s.block} ${s.callout}`} data-tone={block.tone} role="note">
          <p className={s.calloutTitle}>
            <span className={s.calloutTone}>{tone[block.tone]}</span>
            {block.title}
          </p>
          <p className={s.calloutText}>
            <EnGuideText text={block.text} />
          </p>
        </div>
      );
    case "steps":
      return (
        <ol className={`${s.block} ${s.steps}`} role="list">
          {block.items.map((step, i) => (
            <li key={step.title} className={s.step}>
              <span className={s.stepNumber} aria-hidden="true">
                {i + 1}
              </span>
              <p className={s.stepTitle}>{step.title}</p>
              <p className={s.stepText}>
                <EnGuideText text={step.text} />
              </p>
            </li>
          ))}
        </ol>
      );
    case "cardRow":
    case "cardGrid": {
      const grid = block.kind === "cardGrid";
      return (
        <figure className={`${s.block} ${s.cardRow}`}>
          <ul className={grid ? `${s.cards} ${s.cardGrid}` : s.cards}>
            {block.cards.map((cardId) => (
              <li key={cardId} className={grid ? `${s.cardItem} ${s.cardGridItem}` : s.cardItem}>
                <TarotCard cardId={cardId} faceUp size="sm" className={s.card} imageSizes={grid ? "62px" : "96px"} loading="lazy" deck="rws1909" alt={getCard(cardId).names.en} />
                <span className={s.cardName}>{getCard(cardId).names.en}</span>
              </li>
            ))}
          </ul>
          {block.caption ? <figcaption className={s.caption}>{block.caption}</figcaption> : null}
        </figure>
      );
    }
    case "diagram":
      return block.caption ? (
        <figure className={`${s.block} ${s.diagram}`}>
          <figcaption className={s.caption}>{block.caption}</figcaption>
        </figure>
      ) : null;
    case "chart":
      return <GuideChart block={block} id={id} locale="en" />;
  }
}

export function EnGuideBlocks({ blocks, id }: { blocks: readonly GuideBlock[]; id: string }) {
  return blocks.map((block, i) => <Block key={i} block={block} id={`${id}-${i}`} />);
}
