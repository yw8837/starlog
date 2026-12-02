// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GuideArticlePage from "@/app/(ko)/guide/[slug]/page";
import { SITE } from "@/lib/config";
import { GUIDE_ARTICLES, findArticle } from "@/lib/guide";
import { guideReview } from "@/lib/guideReview";
import { INFO_PAGES } from "@/lib/infoPages";
import { koreanDate } from "@/lib/legal";

// The deploy build sets NEXT_PUBLIC_SPLIT_HOSTS=1; these tests run on one origin unless a test says so.
beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", ""));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
const readJson = <T,>(path: string): T => {
  const file = [path, `../../${path}`].map((p) => resolve(process.cwd(), p)).find((p) => existsSync(p)) ?? path;
  return JSON.parse(readFileSync(file, "utf8")) as T;
};

const pkt = readJson<{ cards: Record<string, { loc: string; quoteKo: string }> }>("content/kb/sources/pkt.json");
const facts = readJson<Array<{ id: string; valueKo: string }>>("content/evidence.json");
const modernCount = /(\d+)곳/.exec(facts.find((fact) => fact.id === "tarot-modern-sources")?.valueKo ?? "")?.[1];

const renderSlug = async (slug: string) => render(await GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">));
const cardArticles = GUIDE_ARTICLES.filter((article) => article.cardId);
const sajuArticles = GUIDE_ARTICLES.filter((article) => article.category === "saju");
const evidence = INFO_PAGES.evidence.path;

describe("Waite's words on a card article", () => {
  it("covers the 22 single-card articles", () => {
    expect(cardArticles).toHaveLength(22);
    expect(modernCount).toBeTruthy();
  });

  it.each(cardArticles.map((article) => [article.slug, article.cardId as string]))(
    "%s: quotes its own card from PKT under 웨이트 원전에서는, cites the picture's place, and links its sources",
    async (slug, cardId) => {
      const card = pkt.cards[cardId]!;
      const { container } = await renderSlug(slug);
      const quotes = container.querySelectorAll("blockquote");
      expect(quotes).toHaveLength(1);
      expect(quotes[0]?.textContent).toBe(card.quoteKo);
      const figure = quotes[0]?.closest("figure");
      expect(figure?.textContent).toContain("웨이트 원전에서는");
      const pictureLoc = card.loc.split("; ")[0];
      expect(figure?.querySelector("figcaption")?.textContent).toBe(`Waite, The Pictorial Key to the Tarot, ${pictureLoc}`);
      // The quote sits under the card picture, before the article body.
      expect(container.querySelector("figure")?.compareDocumentPosition(figure as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

      const line = `그림: 1909년 원판 · 원전: 웨이트 『The Pictorial Key to the Tarot』 ${card.loc} · 현대 해석 ${modernCount}곳 대조`;
      expect(screen.getByRole("link", { name: line }).getAttribute("href")).toBe(`${evidence}#tarot`);
    },
  );
});

describe("the calendar line on a saju article", () => {
  it.each(sajuArticles.map((article) => [article.slug]))("%s: names its calendar basis and links the evidence page", async (slug) => {
    const { container } = await renderSlug(slug);
    expect(screen.getByRole("link", { name: "달력: 한국천문연구원 음력 · NASA JPL 절입 시각 검증" }).getAttribute("href")).toBe(`${evidence}#saju`);
    expect(container.querySelector("blockquote")).toBeNull();
  });
});

describe("other guide articles", () => {
  it("carry no source line: the tarot basics and spreads are about no single card", async () => {
    const others = GUIDE_ARTICLES.filter((article) => article.category === "tarot" && !article.cardId);
    expect(others.length).toBeGreaterThan(0);
    for (const article of others) {
      const { container } = await renderSlug(article.slug);
      // The article itself; the site footer links the evidence page on every page, and the byline under the
      // title does too, without an anchor: the source line is the link to a section (#tarot, #saju).
      const body = container.querySelector("article") as HTMLElement;
      expect(body.querySelector("blockquote"), article.slug).toBeNull();
      expect(body.querySelector(`a[href^="${evidence}#"]`), article.slug).toBeNull();
      cleanup();
    }
  });
});

describe("the source line on the real hosts", () => {
  it("goes to the evidence page on the app host: the guide lives on the root domain", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    const { container } = await renderSlug("the-hermit");
    expect(container.querySelector(`a[href="${SITE.url}${evidence}#tarot"]`)).not.toBeNull();
    cleanup();
    const saju = await renderSlug("five-elements");
    expect(saju.container.querySelector(`a[href="${SITE.url}${evidence}#saju"]`)).not.toBeNull();
  });
});

describe("the byline under the title", () => {
  // The full line, both dates and the editorial link are in GuideTrust.test.tsx; the evidence page moved to the
  // trust box after the body.
  const byline = (container: HTMLElement) => [...container.querySelectorAll("article header p")].find((p) => p.textContent?.startsWith("만든 방법 ")) as HTMLElement | undefined;

  it.each(GUIDE_ARTICLES.map((article) => [article.slug]))("%s: one line under the title, with two dates (a third only for an owner's review)", async (slug) => {
    const article = findArticle(slug);
    if (!article?.published || !article.updated) throw new Error(`${slug} has no dates`);
    const { container } = await renderSlug(slug);
    expect(byline(container)?.textContent).toContain(`처음 쓴 날 ${koreanDate(article.published)}`);
    // One line, not the old "업데이트" line besides it.
    expect(container.querySelectorAll("article header time")).toHaveLength(guideReview(slug) ? 3 : 2);
  });

  it("links the evidence page on the app host when the hosts are split: the guide lives on the root domain", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    const { container } = await renderSlug("the-hermit");
    expect(container.querySelector(`section[aria-labelledby="trust-title"] a[href="${SITE.url}${evidence}"]`)).not.toBeNull();
  });
});

describe("the Waite quote stands by the section it belongs to (2026-11-10, AdSense audit task F: not one fixed skeleton)", () => {
  // After the section on the card's history and Waite's book, or else the one on its picture (the deck figure's).
  const pictureAt = (article: (typeof cardArticles)[number]) => {
    const history = article.sections.findIndex((section) => /웨이트|옛/.test(section.heading));
    return history >= 0 ? history : article.sections.findIndex((section) => (section.blocks ?? []).some((block) => block.kind === "figure"));
  };

  it.each(cardArticles.map((article) => [article.slug, article] as const))("%s: right after the section on its history or picture, before the next heading", async (slug, article) => {
    const { container } = await renderSlug(slug);
    const quote = container.querySelector("blockquote")?.closest("figure") as HTMLElement;
    const headings = [...container.querySelectorAll("article h2")].filter((h) => article.sections.some((s) => s.heading === h.textContent));
    const at = pictureAt(article);
    expect(at, slug).toBeGreaterThanOrEqual(0);
    expect(headings[at]?.compareDocumentPosition(quote)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const next = headings[at + 1];
    if (next) expect(quote.compareDocumentPosition(next)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("so it falls at three or more different places across the 22", () => {
    expect(new Set(cardArticles.map(pictureAt)).size).toBeGreaterThanOrEqual(3);
  });
});
