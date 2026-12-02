// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GuideArticlePage, { generateMetadata as articleMetadata } from "@/app/(ko)/guide/[slug]/page";
import GuideLayout from "@/app/(ko)/guide/layout";
import GuideSajuPage, { metadata as sajuMetadata } from "@/app/(ko)/guide/saju/page";
import GuideTarotPage, { metadata as tarotMetadata } from "@/app/(ko)/guide/tarot/page";
import { GUIDE_HOST_LINES } from "@/app/(ko)/guide/GuideHost";
import { SITE } from "@/lib/config";
import { DECK_KEY } from "@/lib/deck";
import { GUIDE_CATEGORIES, articlesIn, findArticle, type GuideArticle } from "@/lib/guide";
import { guidePlainText } from "@/lib/guideLinks";
import nextConfig from "@/next.config";

// A plain article, as the first six once were (no 한눈에 보기, no blocks). Every real article has both since
// 2026-10-08, so findArticle serves this one next to the library to keep the page's plain path covered.
const PLAIN = vi.hoisted(
  (): GuideArticle => ({
    slug: "plain-article",
    title: "블록 없는 글",
    category: "tarot",
    description: "블록 없이 문단만 있는 글이 그려지는 모양을 확인해요.",
    sections: [
      { heading: "첫 번째 절", body: "첫 번째 절의 문단이에요." },
      { heading: "두 번째 절", body: "두 번째 절의 문단이에요." },
    ],
  }),
);
vi.mock("@/lib/guide", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/guide")>();
  return { ...actual, findArticle: (slug: string) => (slug === PLAIN.slug ? PLAIN : actual.findArticle(slug)) };
});

// next/script loads in the browser only; a stand-in puts the script on the page where a test can see it.
vi.mock("next/script", async () => {
  const { createElement } = await import("react");
  return { default: ({ src }: { src: string }) => createElement("script", { "data-ads-src": src }) };
});

// The deploy build sets NEXT_PUBLIC_SPLIT_HOSTS=1; these tests run on one origin unless a test says so.
beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", ""));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  localStorage.clear();
});

const TABS = [
  { category: "tarot", Page: GuideTarotPage, metadata: tarotMetadata, title: "타로 가이드", hero: "타로 카드를 펼치기 전에 알아 두면 좋은 이야기", host: "별을 읽는 점성술사 고양이 타로로" },
  { category: "saju", Page: GuideSajuPage, metadata: sajuMetadata, title: "사주 가이드", hero: "사주 명식을 읽기 전에 알아 두면 좋은 이야기", host: "한복 입은 토끼 선생님 사주주" },
] as const;

describe("guide tabs", () => {
  for (const tab of TABS) {
    it(`${tab.category}: tab links with the current one marked, its leader and line, only its articles`, () => {
      render(<tab.Page />);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(tab.hero);
      // The tab's own name heads its article list.
      expect(screen.getByRole("heading", { level: 2, name: tab.title })).toBeTruthy();

      const links = within(screen.getByRole("navigation", { name: "가이드 분류" })).getAllByRole("link");
      expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
        ["타로", "/guide/tarot"],
        ["사주", "/guide/saju"],
      ]);
      expect(links.map((a) => a.getAttribute("aria-current"))).toEqual(GUIDE_CATEGORIES.map((c) => (c === tab.category ? "page" : null)));

      // The leader is tap-reactive (a button), and speaks one of the tab's lines.
      expect(screen.getByRole("button", { name: tab.host })).toBeTruthy();
      expect(GUIDE_HOST_LINES[tab.category].some((line) => screen.queryByText(line))).toBe(true);

      const items = within(screen.getByRole("main").querySelector('section[aria-labelledby="guide-group-title"] ul') as HTMLElement).getAllByRole("link");
      const articles = articlesIn(tab.category);
      expect(items.map((a) => a.getAttribute("href"))).toEqual(articles.map((a) => `/guide/${a.slug}`));
      for (const [i, article] of articles.entries()) expect(items[i]?.textContent).toContain(article.title);
    });

    it(`${tab.category}: its own title, description and canonical on the root domain`, () => {
      expect(String(tab.metadata.title).startsWith(tab.title)).toBe(true);
      // The guide lives on the root domain: the canonical and og:url name it in full, whatever host serves
      // the page. The tarot tab is the guide's home, the root domain's own "/".
      const address = tab.category === "tarot" ? `${SITE.guideUrl}/` : `${SITE.guideUrl}/guide/${tab.category}`;
      expect(tab.metadata.alternates?.canonical).toBe(address);
      expect(tab.metadata.openGraph).toMatchObject({ url: address });
      const description = String(tab.metadata.description);
      expect(description.length).toBeGreaterThan(20);
      expect(description.length).toBeLessThanOrEqual(120);
      expect(description).toMatch(/요\.$/);
    });
  }

  it("keeps each tab a static route next to [slug], and no /guide page (it redirects)", () => {
    const dir = (path: string) => fileURLToPath(new URL(path, import.meta.url));
    for (const category of GUIDE_CATEGORIES) expect(existsSync(dir(`./${category}/page.tsx`)), category).toBe(true);
    expect(existsSync(dir("./page.tsx"))).toBe(false);
  });

  it("sends /guide to the tarot tab with a permanent redirect", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    expect(redirects).toContainEqual({ source: "/guide", destination: "/guide/tarot", permanent: true });
  });
});

describe("guide article", () => {
  it.each([
    ["the-hermit", "타로", "/guide/tarot"],
    ["five-elements", "사주", "/guide/saju"],
    ["the-fool", "타로", "/guide/tarot"],
    ["daewoon", "사주", "/guide/saju"],
  ])("%s: the back link returns to the %s tab", async (slug, label, href) => {
    render(await GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">));
    const back = screen.getByRole("link", { name: `${label} 가이드 목록으로` });
    expect(back.getAttribute("href")).toBe(href);
  });

  it.each(["the-star", "the-fool", "daewoon"])("%s: lists its own related reads under 같이 읽어 볼 글, in order", async (slug) => {
    render(await GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">));
    const related = findArticle(slug)?.related ?? [];
    expect(related.length).toBeGreaterThanOrEqual(3);
    const nav = screen.getByRole("navigation", { name: "같이 읽어 볼 글" });
    expect(within(nav).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(related.map((other) => `/guide/${other}`));
  });

  it.each([["the-fool", "타로 보기"], ["the-star", "타로 보기"], ["daewoon", "사주 보기"]])(
    "%s: reading comes first, the related reads before the app's call-to-action (review 2026-10-23)",
    async (slug, label) => {
      render(await GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">));
      const related = screen.getByRole("navigation", { name: "같이 읽어 볼 글" });
      const cta = screen.getByRole("complementary", { name: label });
      expect(related.compareDocumentPosition(cta)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    },
  );
});

describe("guide article body", () => {
  const renderSlug = async (slug: string) => render(await GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">));
  /** The tags under each section's box, keyed by its heading. */
  const sectionTags = (heading: string) => [...(screen.getByRole("heading", { level: 2, name: heading }).parentElement?.children ?? [])].map((el) => el.tagName);

  it("renders a section without blocks exactly as before: its heading, then its body as one paragraph", async () => {
    expect(PLAIN.sections.some((section) => section.blocks) || PLAIN.keyPoints).toBeFalsy();
    await renderSlug(PLAIN.slug);
    for (const section of PLAIN.sections) {
      expect(sectionTags(section.heading)).toEqual(["H2", "P"]);
      expect(screen.getByRole("heading", { level: 2, name: section.heading }).nextElementSibling?.textContent).toBe(section.body);
    }
    expect(screen.queryByText("한눈에 보기")).toBeNull();
  });

  it("keeps a real article's sections without blocks to their heading and one paragraph", async () => {
    const article = findArticle("the-hermit");
    const plain = article?.sections.filter((section) => !section.blocks) ?? [];
    expect(plain.length).toBeGreaterThanOrEqual(2);
    await renderSlug("the-hermit");
    for (const section of plain) {
      expect(sectionTags(section.heading)).toEqual(["H2", "P"]);
      // A [text](url) link in the body shows as its words.
      expect(screen.getByRole("heading", { level: 2, name: section.heading }).nextElementSibling?.textContent).toBe(guidePlainText(section.body));
    }
  });

  it.each([
    ["the-fool", "바보 타로 카드"],
    ["the-hermit", "은둔자 타로 카드"],
    ["the-star", "별 타로 카드"],
  ])("%s: the card picture has a real alt (%s) and is announced once", async (slug, alt) => {
    await renderSlug(slug);
    // the first figure is the card picture, ahead of the sections
    const pictures = within(screen.getAllByRole("figure")[0]!).getAllByRole("img");
    expect(pictures.map((picture) => [picture.tagName, picture.getAttribute("alt")])).toEqual([["IMG", alt]]);
  });

  it("shows 한눈에 보기 under the 요약, and a section's blocks after its body paragraph", async () => {
    const article = findArticle("five-elements");
    if (!article?.keyPoints) throw new Error("five-elements has no keyPoints");
    await renderSlug(article.slug);
    const points = screen.getByRole("list", { name: "한눈에 보기" });
    expect(within(points).getAllByRole("listitem").map((li) => li.textContent)).toEqual(article.keyPoints);
    const summary = screen.getByText(article.summary ?? "");
    expect(summary.compareDocumentPosition(points) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sectionTags("살리고 누르는 관계")).toEqual(["H2", "P", "FIGURE", "UL"]);
    expect(screen.getByRole("heading", { level: 2, name: "살리고 누르는 관계" }).nextElementSibling?.textContent).toBe(
      article.sections.find((section) => section.heading === "살리고 누르는 관계")?.body,
    );
    expect(screen.getByRole("table", { name: "오행과 글자, 계절, 색" })).toBeTruthy();
  });
});

describe("guide card pictures", () => {
  // What a visitor who chose the Starlog deck and the 남색 금선 back has saved.
  const choose = () => localStorage.setItem(DECK_KEY, JSON.stringify({ front: "starlog", back: "navy-gold" }));
  /** Every card face on the page (the backs live under /cards/backs/ and follow the visitor's choice). */
  const faceSrcs = (root: HTMLElement) =>
    [...root.querySelectorAll<HTMLImageElement>('img[src^="/cards/"]')].map((img) => img.getAttribute("src") ?? "").filter((src) => !src.startsWith("/cards/backs/"));

  it.each(TABS)("$category tab: the article thumbnails are the 1909 scans, whatever deck was chosen", ({ Page, category }) => {
    choose();
    const { container } = render(<Page />);
    const faces = faceSrcs(container);
    if (category === "tarot") expect(faces.length).toBeGreaterThan(5);
    for (const src of faces) expect(src, src).toMatch(/^\/cards\/[a-z0-9-]+-sm\.webp$/);
    expect(container.innerHTML).not.toContain("/cards/starlog/");
  });

  it("the card of a card article is the 1909 scan, small and large, whatever deck was chosen", async () => {
    choose();
    const { container } = render(await GuideArticlePage({ params: Promise.resolve({ slug: "the-fool" }) } as PageProps<"/guide/[slug]">));
    const picture = within(screen.getAllByRole("figure")[0]!).getByRole("img", { name: "바보 타로 카드" });
    expect(picture.getAttribute("src")).toBe("/cards/major-00-fool-sm.webp");
    expect(picture.getAttribute("srcset")).toBe("/cards/major-00-fool-sm.webp 240w, /cards/major-00-fool.webp 600w");
    // The one Starlog face is the deck's own figure in the article body (2026-10-22; its note cut to a sentence or two on
    // 2026-10-23), there whatever deck was chosen; every
    // other face on the page (the card, the card rows) stays a 1909 scan.
    expect(faceSrcs(container).filter((src) => src.startsWith("/cards/starlog/"))).toEqual(["/cards/starlog/major-00-fool.webp"]);
  });
});

describe("guide article metadata", () => {
  it("names the article's address on the root domain as its canonical and og:url", async () => {
    for (const slug of ["the-hermit", "five-elements", "how-to-read-tarot"]) {
      const meta = await articleMetadata({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">);
      expect(meta.alternates?.canonical, slug).toBe(`${SITE.guideUrl}/guide/${slug}`);
      expect(meta.openGraph, slug).toMatchObject({ type: "article", url: `${SITE.guideUrl}/guide/${slug}` });
    }
  });
});

/** The links a rendered guide page carries, by landmark. */
function navLinks() {
  const hrefs = (nav: HTMLElement) => within(nav).getAllByRole("link").map((a) => a.getAttribute("href"));
  const [pills, bar] = screen.getAllByRole("navigation", { name: "주요 메뉴" }) as [HTMLElement, HTMLElement];
  return {
    // owner 2026-10-30: the wordmark ("Starlog") goes to the app's home, the guide's home being its 타로 가이드 tab
    brand: screen.getByRole("link", { name: "스타로그 홈" }).getAttribute("href"),
    pills: hrefs(pills),
    bar: hrefs(bar),
    footer: hrefs(screen.getByRole("navigation", { name: "사이트 안내" })),
  };
}

const APP = SITE.url;

describe("links from a guide page", () => {
  it.each(TABS)("$category tab: with one origin (dev, preview, e2e) every link stays a path", ({ Page }) => {
    render(<Page />);
    expect(navLinks()).toEqual({
      brand: "/",
      pills: ["/guide/tarot", "/guide/saju", "/guide/about", "/"],
      bar: ["/guide/tarot", "/guide/saju", "/guide/about", "/"],
      footer: ["/guide/tarot", "/guide/saju", "/guide/about", "/contact", "/terms", "/privacy", "/about", "/privacy#analytics"],
    });
  });

  it.each(TABS)("$category tab: on the real hosts, links to the app are absolute on the app host and its own links stay paths, the guide's home its /", ({ Page, category }) => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    render(<Page />);
    expect(navLinks()).toEqual({
      brand: `${APP}/`,
      pills: ["/", "/guide/saju", "/guide/about", `${APP}/`],
      bar: ["/", "/guide/saju", "/guide/about", `${APP}/`],
      footer: ["/", "/guide/saju", "/guide/about", "/contact", "/terms", "/privacy", `${APP}/about`, "/privacy#analytics"],
    });
    // The tabs and the article cards are the guide's own pages: paths, so they stay on the root domain.
    const tabs = within(screen.getByRole("navigation", { name: "가이드 분류" })).getAllByRole("link");
    expect(tabs.map((a) => a.getAttribute("href"))).toEqual(["/", "/guide/saju"]);
    const items = within(screen.getByRole("main").querySelector('section[aria-labelledby="guide-group-title"] ul') as HTMLElement).getAllByRole("link");
    expect(items.map((a) => a.getAttribute("href"))).toEqual(articlesIn(category).map((a) => `/guide/${a.slug}`));
  });

  it.each([
    // Plain entry addresses (SEO audit 2026-10-27): coming from a guide page, the flow starts clean without ?new=1.
    ["the-hermit", "타로 보기", "/tarot/new"],
    ["five-elements", "사주 보기", "/saju/start"],
  ])("%s: the %s button starts the flow on the app host when the hosts are split, and with a path otherwise", async (slug, label, path) => {
    const page = async () => GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">);
    render(await page());
    expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(path);
    cleanup();

    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    render(await page());
    expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(`${APP}${path}`);
    expect(navLinks()).toMatchObject({ brand: `${APP}/`, pills: ["/", "/guide/saju", "/guide/about", `${APP}/`] });
    // The way back and the related reads are guide pages: paths (the tarot tab is the root domain's /).
    expect(screen.getByRole("link", { name: /가이드 목록으로/ }).getAttribute("href")).toBe(slug === "the-hermit" ? "/" : "/guide/saju");
    const related = within(screen.getByRole("navigation", { name: "같이 읽어 볼 글" })).getAllByRole("link");
    expect(related.every((a) => a.getAttribute("href")?.startsWith("/guide/"))).toBe(true);
  });
});

describe("ads on guide pages", () => {
  const CLIENT = "ca-pub-1234567890123456";
  const SLOT = "1234567890";
  const article = async (slug: string) => GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">);
  const adScripts = (root: ParentNode) => [...root.querySelectorAll("script[data-ads-src]")].map((script) => script.getAttribute("data-ads-src"));

  beforeEach(() => {
    vi.stubEnv("ADSENSE_CLIENT", CLIENT);
    vi.stubEnv("ADSENSE_SLOT_GUIDE", SLOT);
  });

  it("loads the AdSense script on an article page, once", async () => {
    // Through the guide layout, as Next composes the route: the layout adds none of its own.
    const { container } = render(<GuideLayout>{await article("the-hermit")}</GuideLayout>);
    expect(adScripts(container)).toEqual([`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`]);
  });

  it.each(TABS)("loads nothing on the $category hub: it is a list to find an article by, not a page to put ads on", ({ Page }) => {
    const { container } = render(
      <GuideLayout>
        <Page />
      </GuideLayout>,
    );
    expect(adScripts(container)).toEqual([]);
    expect(container.querySelector("ins.adsbygoogle")).toBeNull();
  });

  it("keeps the AdSense script out of every file under app/guide but the article page", () => {
    // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
    const dir = ["apps/web/app/(ko)/guide", "app/(ko)/guide"].map((path) => resolve(process.cwd(), path)).find((path) => existsSync(path)) ?? "";
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => /\.(tsx?|mjs)$/.test(file) && !/\.test\.tsx?$/.test(file));
    const loaders = files.filter((file) => /adsScriptSrc|adsbygoogle\.js/.test(readFileSync(join(dir, file), "utf8")));
    expect(loaders.map((file) => file.replaceAll("\\", "/"))).toEqual(["[slug]/page.tsx"]);
  });

  it("puts the ad on the sky between two sheets of the body, after the second section, and not in front of the call-to-action button", async () => {
    const { container } = render(await article("the-hermit"));
    const slot = container.querySelector<HTMLElement>('aside[aria-label="광고"]');
    expect(slot).not.toBeNull();
    // Not inside the cream paper: the "광고" label is light ink and would vanish on it.
    expect(slot?.closest("section")).toBeNull();
    const after = slot?.nextElementSibling as HTMLElement;
    const headings = (sheet: HTMLElement | undefined) => [...(sheet?.querySelectorAll("h2") ?? [])].map((h) => h.textContent);
    // The sheets before the ad (the Waite quote may split them too, after the section on the picture).
    const sheets: HTMLElement[] = [];
    for (let el = slot?.previousElementSibling; el; el = el.previousElementSibling) if (el.querySelector("h2")) sheets.unshift(el as HTMLElement);
    const all = findArticle("the-hermit")?.sections.map((section) => section.heading) ?? [];
    expect(all.length).toBeGreaterThan(3);
    expect(sheets.flatMap(headings)).toEqual(all.slice(0, 2));
    expect(headings(after)).toEqual(all.slice(2));
    // Every section is still there once, in order, and the button comes after the whole body.
    expect([...container.querySelectorAll("article h2")].map((h) => h.textContent).slice(0, all.length)).toEqual(all);
    const cta = screen.getByRole("complementary", { name: "타로 보기" });
    expect(slot?.compareDocumentPosition(cta)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(after?.contains(cta)).toBe(false);
    expect(slot?.nextElementSibling).not.toBe(cta);
  });

  it("keeps the numbering of a section's blocks across the ad", async () => {
    const { container } = render(await article("five-elements"));
    const ids = [...container.querySelectorAll("[id^='s']")].map((el) => el.id).filter((id) => /^s\d+(-|$)/.test(id));
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("puts no ad into an article too short to have text after it: the box would end up next to the button", async () => {
    const { container } = render(await article(PLAIN.slug));
    expect(PLAIN.sections).toHaveLength(2);
    expect(container.querySelector('aside[aria-label="광고"]')).toBeNull();
  });

  it("shows no ad box while no ad unit is set", async () => {
    vi.stubEnv("ADSENSE_SLOT_GUIDE", "");
    const { container } = render(await article("the-hermit"));
    expect(container.querySelector('aside[aria-label="광고"]')).toBeNull();
  });
});
