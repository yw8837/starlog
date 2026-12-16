import { getCard } from "@starlog/core";
import { GUIDE_ARTICLES_EN } from "./guide-articles-en";
import { guidePlainText } from "./guideLinks";
import { chartNumber, chartUnitText, guidePublished, lastReviewed, spanLabel, type GuideArticle, type GuideBlock, type GuideCategory, type GuideSection } from "./guideMeta";

/**
 * The English guide's loader (plan 2026-12-15), the English half of lib/guide.ts: the articles of lib/guide-articles-en,
 * their lists by tab, neighbours and plain text. It reads no Korean article: GUIDE_ARTICLES (and so the Korean tabs, the
 * sitemap, the feed and llms-full) never holds an English one. Imports only the light halves (lib/guideMeta, lib/guideLinks)
 * and the English article folder, so app/(intl) may reach it (lib/i18n/enLinks.test.tsx).
 */

/** Every English article, dated ahead or not. */
export const ALL_GUIDE_ARTICLES_EN: readonly GuideArticle[] = GUIDE_ARTICLES_EN;

/** The articles out at `now`: no publishAt, or that day has begun in Korea (guidePublished, the Korean rule). */
export const publishedArticlesEn = (articles: readonly GuideArticle[], now: number = Date.now()): GuideArticle[] =>
  articles.filter((article) => guidePublished(article, now));

/** The articles out when this module loads: the built tabs and hub. An article's own address is read per request (findArticleEn). */
export const GUIDE_ARTICLES_EN_OUT: readonly GuideArticle[] = publishedArticlesEn(ALL_GUIDE_ARTICLES_EN);

/** An English article by slug if it is out at `now`: one dated ahead is not found until its day (its page is a 404). */
export const findArticleEn = (slug: string, now: number = Date.now()): GuideArticle | undefined => {
  const article = ALL_GUIDE_ARTICLES_EN.find((entry) => entry.slug === slug);
  return article && guidePublished(article, now) ? article : undefined;
};

/** One tab's list: the category's articles in their order. */
export const articlesInEn = (category: GuideCategory): GuideArticle[] => GUIDE_ARTICLES_EN_OUT.filter((article) => article.category === category);

/** The articles before and after this one in its tab's order; none past either end. */
export function adjacentArticlesEn(article: Pick<GuideArticle, "slug" | "category">): { prev: GuideArticle | undefined; next: GuideArticle | undefined } {
  const list = articlesInEn(article.category);
  const at = list.findIndex((other) => other.slug === article.slug);
  return { prev: at > 0 ? list[at - 1] : undefined, next: at >= 0 ? list[at + 1] : undefined };
}

/** The newest last-updated first, ties in the guide's own order. */
export function recentlyReviewedEn(count: number): GuideArticle[] {
  return GUIDE_ARTICLES_EN_OUT.map((article, i) => ({ article, i, date: lastReviewed(article) ?? "" }))
    .sort((a, b) => (a.date === b.date ? a.i - b.i : a.date < b.date ? 1 : -1))
    .slice(0, count)
    .map(({ article }) => article);
}

/** The newest last-updated date over the built list, or undefined for an empty one. */
export const newestUpdateEn = (): string | undefined =>
  GUIDE_ARTICLES_EN_OUT.map(lastReviewed)
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(-1);

/** An article's path without /en. */
export const guideArticlePathEn = (article: Pick<GuideArticle, "slug">): string => `/guide/${article.slug}`;

/** A block's text as plain lines, as lib/guide.ts blockLines does, with the cards' English names. */
function blockLines(block: GuideBlock): string[] {
  switch (block.kind) {
    case "p":
      return [block.text];
    case "list":
      return [...block.items];
    case "steps":
      return block.items.map((step) => `${step.title}: ${step.text}`);
    case "callout":
      return [`${block.title}: ${block.text}`];
    case "table":
      return [block.caption, ...block.rows.map((row) => row.map((cell, i) => `${block.head[i]}: ${cell}`).join(", "))];
    case "cardRow":
    case "cardGrid":
      return [...(block.caption ? [block.caption] : []), block.cards.map((id) => getCard(id).names.en).join(" · ")];
    case "figure":
    case "diagram":
      return block.caption ? [block.caption] : [];
    case "chart":
      return [
        block.caption,
        ...(block.chart === "bar"
          ? block.rows.map((row) => `${row.label}: ${chartNumber(row.value, "en")}${chartUnitText(row.value, block.unit, "en")}`)
          : block.lanes.map((lane) => `${lane.label}: ${lane.spans.map(spanLabel).join(", ")}`)),
      ];
  }
}

/** A section as plain text: its body, then its blocks' lines, each [text](address) link read as its words. */
export const guideSectionTextEn = (section: GuideSection): string => guidePlainText([section.body, ...(section.blocks ?? []).flatMap(blockLines)].join("\n"));
