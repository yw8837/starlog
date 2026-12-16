// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GuideArticlePage from "@/app/(ko)/guide/[slug]/page";
import { AdSlot } from "@/components/ads/AdSlot";
import { SITE } from "@/lib/config";
import { GUIDE_ARTICLES, findArticle } from "@/lib/guide";
import { sitemapEntries } from "@/lib/seo";
import type { GuideArticle } from "@/lib/guideMeta";
import { bannedReach, sources, WEB } from "@/lib/i18n/testing/importWalk";
import { expectScopedLinks, unscopedLinks } from "@/lib/testing/enLinks";
import EnGuideHome from "./page";
import EnGuideLayout from "./layout";
import EnGuideAboutPage, { generateMetadata as aboutMetadata } from "./about/page";
import EnGuideArticlePage, { generateMetadata as articleMetadata, generateStaticParams } from "./[slug]/page";
import EnSajuTab from "./saju/page";
import EnTarotTab from "./tarot/page";

/**
 * The English guide (plan 2026-12-15), on fixture articles standing in for lib/guide-articles-en: the tabs, an article, the
 * editorial page, the trust elements, the JSON-LD, the canonical, the ad flag, and that the Korean guide stays as it was.
 * The pages are called as Next calls them (an async page with `params`).
 */

const { LONG_BODY, FIXTURE } = vi.hoisted(() => {
  const sentence = "Each card shows a scene, and the scene is where a reading starts. ";
  const long = sentence.repeat(14);
  const base = { published: "2026-10-01", updated: "2026-11-02" } as const;
  const articles: GuideArticle[] = [
    {
      slug: "en-the-fool",
      title: "The Fool: What Does the Card Mean?",
      category: "tarot",
      description: "What the Fool shows, and how to read it upright and reversed.",
      cardId: "major-00-fool",
      summary: "The Fool shows a traveller at the edge of a cliff, looking up.",
      keyPoints: ["Number 0, the start of the Major Arcana.", "The picture, not a list of words, is where to begin.", "Reversed does not mean bad."],
      ...base,
      related: ["en-saju-pillars"],
      sections: [
        { heading: "What does the Fool show?", body: "A traveller with a small bag stands at a cliff edge. See [the Four Pillars](/guide/en-saju-pillars) for a different kind of chart." },
        {
          heading: "What is in the picture?",
          body: "A white dog, a rose and a bundle on a stick.",
          blocks: [
            { kind: "table", caption: "Parts of the picture", head: ["Part", "Shows"], rows: [["Dog", "A companion"], ["Rose", "Purity"]] },
            { kind: "callout", tone: "note", title: "Reading order", text: "Start with the place on the table, then the picture." },
            { kind: "cardRow", cards: ["major-00-fool", "major-01-magician"], caption: "Cards 0 and 1" },
            { kind: "p", text: "Try a one-card reading in [the app](APP_URL/now), or see [today's card](APP_URL/today). Source: [Waite](https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot)." },
            { kind: "chart", chart: "bar", caption: "Cards per suit", unit: " cards", rows: [{ label: "Wands", value: 14 }, { label: "Cups", value: 14 }] },
          ],
        },
        { heading: "Why does it matter?", body: "It starts the journey." },
      ],
    },
    {
      slug: "en-saju-pillars",
      title: "What Are the Four Pillars?",
      category: "saju",
      description: "How a Saju chart is built from a birth date and time.",
      summary: "A Saju chart has four pillars: year, month, day and hour.",
      ...base,
      sections: [
        { heading: "What are the pillars?", body: "Year, month, day and hour." },
        { heading: "Which one matters most?", body: "Many readers begin with the day." },
      ],
    },
    {
      slug: "en-long-article",
      title: "A Long Article",
      category: "saju",
      description: "Long enough to carry an ad.",
      ...base,
      sections: [
        { heading: "One", body: long },
        { heading: "Two", body: long },
        { heading: "Three", body: long },
        { heading: "Four", body: long },
      ],
    },
    { slug: "en-out-already", title: "Out Already", category: "tarot", description: "Dated in the past.", published: "2020-01-01", updated: "2020-01-01", publishAt: "2020-01-01", sections: [{ heading: "Only", body: "Text." }] },
    { slug: "en-not-yet", title: "Not Yet", category: "tarot", description: "Dated ahead.", published: "2999-01-01", updated: "2999-01-01", publishAt: "2999-01-01", sections: [{ heading: "Only", body: "Text." }] },
  ];
  return { LONG_BODY: long, FIXTURE: articles };
});
vi.mock("@/lib/guide-articles-en", () => ({ GUIDE_ARTICLES_EN: FIXTURE }));
// The app's address is not known where vi.hoisted runs: the fixture's paragraph names it here, on the same objects the pages read.
for (const block of FIXTURE.flatMap((a) => a.sections.flatMap((section) => section.blocks ?? []))) {
  if (block.kind === "p") (block as { text: string }).text = block.text.replaceAll("APP_URL", SITE.url);
}
vi.mock("next/script", async () => {
  const { createElement } = await import("react");
  return { default: ({ src }: { src: string }) => createElement("script", { "data-ads-src": src }) };
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const CLIENT = "ca-pub-1234567890123456";
const SLOT = "1234567890";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("ADSENSE_CLIENT", CLIENT);
  vi.stubEnv("ADSENSE_SLOT_GUIDE", SLOT);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const props = (slug: string) => ({ params: Promise.resolve({ slug }) }) as PageProps<"/en/guide/[slug]">;
const article = async (slug: string) => EnGuideArticlePage(props(slug));
const jsonLd = (root: ParentNode) => [...root.querySelectorAll('script[type="application/ld+json"]')].map((node) => JSON.parse(node.textContent ?? "{}") as Record<string, unknown>);
const adParts = (root: ParentNode) => ({
  scripts: root.querySelectorAll("script[data-ads-src]").length,
  units: root.querySelectorAll("ins.adsbygoogle").length,
  slots: root.querySelectorAll('aside[aria-label="Advertisement"]').length,
});
/**
 * What a page shows outside the parts marked Korean (the editor's registered name). Scripts are not shown: the Article
 * JSON-LD's author carries that registered name as data.
 */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"], script')) korean.remove();
  return copy.textContent ?? "";
}
const external = (container: ParentNode) => unscopedLinks(container).filter((href) => href.startsWith("https://"));

describe("the English tabs", () => {
  it("lists the tarot tab's published articles only, links each under /en/guide, and has no Korean outside the 한국어 link", () => {
    const { container } = render(<EnGuideLayout>{EnTarotTab()}</EnGuideLayout>);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Before you lay out the cards");
    const list = container.querySelector("section[aria-labelledby='guide-group-title'] ul") as HTMLElement;
    expect(within(list).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/en/guide/en-the-fool", "/en/guide/en-out-already"]);
    expect(container.innerHTML).not.toContain("en-not-yet");
    expectScopedLinks(container);
    expect(HANGUL.test(outsideKorean(container))).toBe(false);
  });

  it("lists the saju tab's articles, with the tab strip marking the current tab", () => {
    const { container } = render(EnSajuTab());
    const list = container.querySelector("section[aria-labelledby='guide-group-title'] ul") as HTMLElement;
    expect(within(list).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/en/guide/en-saju-pillars", "/en/guide/en-long-article"]);
    const strip = screen.getByRole("navigation", { name: "Guide categories" });
    expect(within(strip).getByRole("link", { name: "Saju" }).getAttribute("aria-current")).toBe("page");
    expect(within(strip).getByRole("link", { name: "Tarot" }).getAttribute("href")).toBe("/en/guide/tarot");
    expectScopedLinks(container);
  });

  it("the guide's home is the tarot tab, and every tab carries ItemList and BreadcrumbList in English, and no ad", () => {
    const { container } = render(<EnGuideLayout>{EnGuideHome()}</EnGuideLayout>);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Before you lay out the cards");
    const kinds = jsonLd(container).map((node) => node["@type"]);
    expect(kinds).toEqual(expect.arrayContaining(["BreadcrumbList", "ItemList", "WebSite"]));
    const site = jsonLd(container).find((node) => node["@type"] === "WebSite");
    // the WebSite's address is the home page's canonical (the tarot tab)
    expect(site).toMatchObject({ name: "Starlog Guide", inLanguage: "en", url: `${SITE.url}/en/guide/tarot` });
    expect(adParts(container)).toEqual({ scripts: 0, units: 0, slots: 0 });
  });

  it("keeps the English articles out of the Korean list, the Korean lookup and the Korean sitemap", () => {
    const slugs = FIXTURE.map((a) => a.slug);
    expect(GUIDE_ARTICLES.filter((a) => slugs.includes(a.slug))).toEqual([]);
    for (const slug of slugs) expect(findArticle(slug), slug).toBeUndefined();
    expect(sitemapEntries().filter((entry) => entry.path.includes("/en/") || slugs.some((slug) => entry.path.endsWith(slug)))).toEqual([]);
  });
});

describe("an English article", () => {
  it("shows the summary first, at a glance, the byline with the editor, how it was made, both dates and the editorial policy", async () => {
    const { container } = render(await article("en-the-fool"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("The Fool: What Does the Card Mean?");
    expect(screen.getByText("Summary")).toBeTruthy();
    expect(screen.getByText("At a glance")).toBeTruthy();
    const byline = container.querySelector("article > header > p") as HTMLElement;
    expect(byline.textContent).toContain("How it was made Drafted with an AI tool; picture notes follow the app's card knowledge base");
    expect(byline.textContent).toContain(`Editor ${SITE.business.ceo} (Representative, Studio Yeolmae)`);
    expect(byline.textContent).toContain("First published October 1, 2026");
    expect(byline.textContent).toContain("Last updated November 2, 2026");
    expect(within(byline).getByRole("link", { name: "Editorial policy" }).getAttribute("href")).toBe("/en/guide/about");
    // the registered name is the only Korean, and is marked
    expect(container.querySelector('[lang="ko"][data-i18n-allow="ko"]')?.textContent).toBe(SITE.business.ceo);
    expect(HANGUL.test(outsideKorean(container))).toBe(false);
    // no credential and no review mark
    expect(container.textContent).not.toMatch(/Reviewed by|certified|PhD|licensed/i);
  });

  it("ends with About this article: editor, how it was made, dates, sources, the editorial policy; the contact link only once the English contact page is in the scope", async () => {
    let render1 = render(await article("en-the-fool"));
    const box = () => render1.container.querySelector("section[aria-labelledby='trust-title']") as HTMLElement;
    expect(within(box()).getByRole("heading", { level: 2 }).textContent).toBe("About this article");
    expect(box().textContent).toContain("Representative, Studio Yeolmae");
    expect(box().textContent).toContain("A. E. Waite, The Pictorial Key to the Tarot (1910)");
    expect(box().textContent).toContain("Rider-Waite-Smith deck (1909)");
    // only what the English articles cite: not Book T, not the seven modern sites
    expect(box().textContent).not.toMatch(/Book T|Golden Dawn|Biddy Tarot|modern reference/);
    expect(within(box()).queryByRole("link", { name: "Contact page" })).toBeNull();
    // without the contact page, the same support address the footer shows
    expect(within(box()).getByRole("link", { name: SITE.business.email }).getAttribute("href")).toBe(`mailto:${SITE.business.email}`);
    cleanup();
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    render1 = render(await article("en-the-fool"));
    expect(within(box()).getByRole("link", { name: "Contact page" }).getAttribute("href")).toBe("/en/contact");
    expect(within(box()).queryByRole("link", { name: SITE.business.email })).toBeNull();
    expect(within(box()).getByRole("link", { name: "Editorial policy" }).getAttribute("href")).toBe("/en/guide/about");
    cleanup();
    // a saju article rests on the calendar sources instead
    render1 = render(await article("en-saju-pillars"));
    expect(box().textContent).toContain("NASA JPL Horizons (DE441)");
    expect(box().textContent).not.toContain("Waite");
    const osm = within(box()).getByRole("link", { name: /OpenStreetMap/ });
    expect(osm.getAttribute("href")).toBe("https://www.openstreetmap.org/copyright");
  });

  it("renders the body with English labels, the cards' English names, links under /en and app links only where English has the page", async () => {
    const { container } = render(await article("en-the-fool"));
    expect(container.querySelector("img[alt='The Fool tarot card']")).toBeTruthy();
    expect(screen.getByText("Note")).toBeTruthy();
    expect(screen.getAllByText("The Magician").length).toBeGreaterThan(0);
    expect(container.querySelector("figcaption")?.textContent).toContain("Rider-Waite-Smith deck (1909)");
    // a guide link goes to the English article; the app's /now page is English (in scope), /today is not: its words only
    expect(screen.getByRole("link", { name: "the Four Pillars" }).getAttribute("href")).toBe("/en/guide/en-saju-pillars");
    expect(screen.getByRole("link", { name: "the app" }).getAttribute("href")).toBe("/en/now");
    expect(screen.queryByRole("link", { name: "today's card" })).toBeNull();
    expect(container.textContent).toContain("today's card");
    // a source site opens in a new tab; it is the only link English scope does not hold
    expect(screen.getByRole("link", { name: "Waite" }).getAttribute("rel")).toBe("noopener");
    expect(external(container)).toEqual(["https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot"]);
    expect(unscopedLinks(container).filter((href) => !href.startsWith("https://"))).toEqual([]);
    // the chart reads English
    expect(container.querySelector("svg[role='img'] title")?.textContent).toBe("Cards per suit");
  });

  it("links the tab's order and the related reads under /en: no previous for the first, the next one after it", async () => {
    const { container } = render(await article("en-saju-pillars"));
    const pager = container.querySelector("nav[aria-labelledby='pager-title']") as HTMLElement;
    expect(pager.querySelector("a[rel='prev']")).toBeNull();
    expect(pager.querySelector("a[rel='next']")?.getAttribute("href")).toBe("/en/guide/en-long-article");
    expect(within(pager).getByRole("link", { name: "See all 2 articles in the Saju guide" }).getAttribute("href")).toBe("/en/guide/saju");
    // no related picks: the first others of its tab
    const related = container.querySelector("nav[aria-labelledby='more-title']") as HTMLElement;
    expect(within(related).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/en/guide/en-long-article"]);
  });

  it("answers an unknown slug and an article dated ahead with the English 404, and builds the published ones ahead", async () => {
    for (const slug of ["en-not-yet", "nope"]) {
      await expect(article(slug), slug).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    }
    expect(generateStaticParams().map((p) => p.slug)).toEqual(["en-the-fool", "en-saju-pillars", "en-long-article", "en-out-already"]);
    expect(await articleMetadata(props("nope"))).toMatchObject({ robots: { index: false } });
  });
});

describe("English article JSON-LD and metadata", () => {
  it("carries Article, BreadcrumbList and (with two questions) FAQPage, all in English, with the editor as author and the editorial page as principles", async () => {
    const { container } = render(await article("en-the-fool"));
    const nodes = jsonLd(container);
    const articleNode = nodes.find((node) => node["@type"] === "Article") as Record<string, any>;
    expect(articleNode).toMatchObject({
      headline: "The Fool: What Does the Card Mean?",
      inLanguage: "en",
      datePublished: "2026-10-01",
      dateModified: "2026-11-02",
      articleSection: "Tarot guide",
      url: `${SITE.url}/en/guide/en-the-fool`,
      publishingPrinciples: `${SITE.url}/en/guide/about`,
      author: { "@type": "Person", name: SITE.business.ceo, jobTitle: "Representative, Studio Yeolmae", url: `${SITE.url}/en/guide/about#editor` },
    });
    expect(articleNode.mainEntityOfPage).not.toHaveProperty("reviewedBy");
    expect(articleNode.image[0]).toContain("major-00-fool");
    const crumbs = nodes.find((node) => node["@type"] === "BreadcrumbList") as Record<string, any>;
    expect(crumbs.itemListElement.map((item: { name: string; item: string }) => [item.name, item.item])).toEqual([
      ["Starlog", `${SITE.url}/en`],
      ["Tarot guide", `${SITE.url}/en/guide/tarot`],
      ["The Fool: What Does the Card Mean?", `${SITE.url}/en/guide/en-the-fool`],
    ]);
    // the title and two section headings ask: three questions, so FAQPage, with the summary and the sections' text as answers
    const faq = nodes.find((node) => node["@type"] === "FAQPage") as Record<string, any>;
    expect(faq.inLanguage).toBe("en");
    expect(faq.mainEntity.map((q: { name: string }) => q.name)).toEqual(["The Fool: What Does the Card Mean?", "What does the Fool show?", "What is in the picture?", "Why does it matter?"]);
    expect(JSON.stringify(nodes)).not.toMatch(/ko-KR|"ko"/);
    expect(HANGUL.test(JSON.stringify(nodes.filter((node) => node["@type"] !== "Article")))).toBe(false);
  });

  it("gives no FAQPage to an article with fewer than two questions", async () => {
    const { container } = render(await article("en-long-article"));
    expect(jsonLd(container).some((node) => node["@type"] === "FAQPage")).toBe(false);
  });

  it("names the English path as canonical and og:url, en_US, article dates and the editor as author; the card scan leads the preview", async () => {
    const meta = await articleMetadata(props("en-the-fool"));
    expect(meta.title).toBe("The Fool: What Does the Card Mean?");
    expect(meta.alternates).toEqual({ canonical: "/en/guide/en-the-fool" });
    expect(meta.openGraph).toMatchObject({ type: "article", url: "/en/guide/en-the-fool", locale: "en_US", publishedTime: "2026-10-01", modifiedTime: "2026-11-02", authors: [SITE.business.ceo] });
    const images = (meta.openGraph as { images: Array<{ url: string; width: number }> }).images;
    expect(images[0]).toMatchObject({ width: 600 });
    expect(images[0]?.url).toContain("major-00-fool");
    // not a Korean page's metadata: no ko_KR, no feed alternate
    expect(JSON.stringify(meta)).not.toContain("ko_KR");
    expect(meta.alternates).not.toHaveProperty("types");
  });

  it("on the English host, every JSON-LD address is on that host with no /en (never the Korean site's /guide)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    const origin = "https://starlog.studioyeolmae.com";
    const { container } = render(<EnGuideLayout>{await article("en-the-fool")}</EnGuideLayout>);
    const nodes = jsonLd(container);
    const articleNode = nodes.find((node) => node["@type"] === "Article") as Record<string, any>;
    expect(articleNode).toMatchObject({
      url: `${origin}/guide/en-the-fool`,
      publishingPrinciples: `${origin}/guide/about`,
      author: { url: `${origin}/guide/about#editor` },
    });
    const crumbs = nodes.find((node) => node["@type"] === "BreadcrumbList") as Record<string, any>;
    expect(crumbs.itemListElement.map((item: { item: string }) => item.item)).toEqual([`${origin}/`, `${origin}/guide/tarot`, `${origin}/guide/en-the-fool`]);
    const site = nodes.find((node) => node["@type"] === "WebSite") as Record<string, any>;
    expect(site.url).toBe(`${origin}/guide/tarot`);
    expect(site["@id"]).toBe(`${origin}/guide/tarot#website`);
    // no address of the page's own data is left on the Korean site
    const own = JSON.stringify(nodes.filter((node) => node["@type"] !== "Article")).match(/https:\/\/[^"]+/g) ?? [];
    for (const url of own.filter((u) => u.startsWith(SITE.url))) expect(url).toMatch(/#organization$/);
    expect(JSON.stringify(nodes)).not.toContain("/en/guide");
  });

  it("names the guide's canonical home (the tarot tab) in the editorial page's breadcrumb, not /guide", () => {
    const { container } = render(EnGuideAboutPage());
    const crumbs = jsonLd(container).find((node) => node["@type"] === "BreadcrumbList") as Record<string, any>;
    expect(crumbs.itemListElement.map((item: { item: string }) => item.item)).toEqual([`${SITE.url}/en`, `${SITE.url}/en/guide/tarot`, `${SITE.url}/en/guide/about`]);
  });

  it("gives the editorial page its own English canonical", async () => {
    const meta = await aboutMetadata();
    expect(meta.alternates).toEqual({ canonical: "/en/guide/about" });
    expect(meta.openGraph).toMatchObject({ locale: "en_US" });
  });
});

describe("the editorial page in English", () => {
  it("has the editor (#editor) and the report-a-mistake (#contact) sections, the sources, the policy, no credentials and no review marks", () => {
    const { container } = render(<EnGuideLayout>{EnGuideAboutPage()}</EnGuideLayout>);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("About This Guide and Our Editorial Policy");
    const editor = container.querySelector("#editor") as HTMLElement;
    expect(within(editor).getByRole("heading", { level: 2 }).textContent).toBe("Editor");
    expect(editor.textContent).toContain(`${SITE.business.ceo} (Representative, Studio Yeolmae)`);
    expect(container.querySelector("#contact")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sources for tarot articles" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sources for Saju articles" })).toBeTruthy();
    expect(container.textContent).toContain("Tarot articles (2)");
    expect(container.textContent).not.toMatch(/certified|PhD|licensed|award/i);
    expect(HANGUL.test(outsideKorean(container))).toBe(false);
    expectScopedLinks(container);
    // without the contact page in the scope: the footer's support address, as the way to report a mistake, and no contact link
    const contact = container.querySelector("#contact") as HTMLElement;
    expect(within(contact).queryByRole("link", { name: "contact page" })).toBeNull();
    expect(within(contact).getByRole("link", { name: SITE.business.email }).getAttribute("href")).toBe(`mailto:${SITE.business.email}`);
    expect(adParts(container)).toEqual({ scripts: 0, units: 0, slots: 0 });
  });

  it("links the English contact page once it is in the scope", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    const { container } = render(EnGuideAboutPage());
    expect(within(container.querySelector("#contact") as HTMLElement).getByRole("link", { name: "contact page" }).getAttribute("href")).toBe("/en/contact");
    expect(container.querySelector("#contact a[href^='mailto:']")).toBeNull();
    expectScopedLinks(container);
  });
});

describe("ads on the English guide, only with NEXT_PUBLIC_EN_ADS", () => {
  it("renders nothing ad-shaped and loads no script by default, whatever the AdSense settings", async () => {
    const { container } = render(await article("en-long-article"));
    expect(adParts(container)).toEqual({ scripts: 0, units: 0, slots: 0 });
  });

  it("puts one unit after section 2 and loads the script once the flag is on, for a long body only", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_ADS", "1");
    const long = render(await article("en-long-article"));
    expect(LONG_BODY.length * 4).toBeGreaterThanOrEqual(2500);
    expect(adParts(long.container)).toEqual({ scripts: 1, units: 1, slots: 1 });
    const ad = long.container.querySelector('aside[aria-label="Advertisement"]') as HTMLElement;
    expect(ad.getAttribute("hidden")).toBeNull();
    const headings = [...long.container.querySelectorAll("h2")].map((h) => h.textContent);
    // before section three's heading, after section two's
    const sections = [...long.container.querySelectorAll("section h2")];
    const two = sections.find((h) => h.textContent === "Two") as HTMLElement;
    const three = sections.find((h) => h.textContent === "Three") as HTMLElement;
    expect(two.compareDocumentPosition(ad)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(ad.compareDocumentPosition(three)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(ad.closest('section[aria-labelledby="trust-title"]')).toBeNull();
    expect(ad.closest("header")).toBeNull();
    expect(headings).toContain("About this article");
    cleanup();
    // a short body gets the script's page but no unit
    const short = render(await article("en-saju-pillars"));
    expect(adParts(short.container)).toEqual({ scripts: 1, units: 0, slots: 0 });
  });

  it("loads no script when the publisher id is invalid, even with the flag on", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_ADS", "1");
    vi.stubEnv("ADSENSE_CLIENT", "");
    const { container } = render(await article("en-long-article"));
    expect(adParts(container)).toEqual({ scripts: 0, units: 0, slots: 0 });
  });

  it("names the slot in English where a page says so, and keeps the Korean 광고 by default", () => {
    const english = render(<AdSlot client={CLIENT} slot={SLOT} label="Advertisement" />);
    expect(english.container.querySelector("aside")?.getAttribute("aria-label")).toBe("Advertisement");
    cleanup();
    const korean = render(<AdSlot client={CLIENT} slot={SLOT} />);
    expect(korean.container.querySelector("aside")?.getAttribute("aria-label")).toBe("광고");
  });
});

describe("the Korean guide stays as it was", () => {
  const korean = async (slug: string) => GuideArticlePage({ params: Promise.resolve({ slug }) } as PageProps<"/guide/[slug]">);

  it.each(["how-to-read-tarot", "five-elements"])("%s: Korean landmarks, no English guide word, no /en link, the Korean 광고 label", async (slug) => {
    const { container } = render(await korean(slug));
    const html = container.innerHTML;
    for (const landmark of ['aria-label="현재 위치"', "이 글에 대해", "만든 방법", "편집 책임", "같이 읽어 볼 글"]) expect(html, `${slug}: ${landmark}`).toContain(landmark);
    for (const english of ["About this article", "Editorial policy", "Representative", "At a glance", "Advertisement", 'href="/en/', "en-the-fool"]) expect(html, `${slug}: ${english}`).not.toContain(english);
    expect(container.querySelectorAll("a[href^='/en']")).toHaveLength(0);
    expect(container.querySelector("article")?.getAttribute("class")).toBeTruthy();
  });

  it("keeps the Korean article's 'ko-KR' numbers and its chart words in Korean (GuideChart's default is Korean)", async () => {
    const { GuideChart } = await import("@/app/(ko)/guide/GuideChart");
    const block = { kind: "chart", chart: "bar", caption: "표", unit: "개", rows: [{ label: "가", value: 1234.5 }] } as const;
    const ko = render(<GuideChart block={block} id="t" />);
    const en = render(<GuideChart block={block} id="t" locale="en" />);
    // the number format is the only difference: 1,234.5 in both, so the Korean markup is today's
    expect(ko.container.innerHTML).toBe(en.container.innerHTML);
  });

  it("sets an English chart's unit off the number, singular for 1, and leaves the Korean chart's bytes as they were", async () => {
    const { GuideChart } = await import("@/app/(ko)/guide/GuideChart");
    const { guideSectionTextEn } = await import("@/lib/guideEn");
    const block = { kind: "chart", chart: "bar", caption: "Length", unit: "days", rows: [{ label: "A", value: 36 }, { label: "B", value: 1 }] } as const;
    const en = render(<GuideChart block={block} id="t" locale="en" />).container;
    const shown = [...en.querySelectorAll("text")].map((node) => node.textContent);
    expect(shown).toEqual(expect.arrayContaining(["36 days", "1 day"]));
    expect(en.querySelector("desc")?.textContent).toBe("A 36 days, B 1 day");
    expect(guideSectionTextEn({ heading: "H", body: "b", blocks: [block] })).toContain("A: 36 days");
    expect(guideSectionTextEn({ heading: "H", body: "b", blocks: [block] })).toContain("B: 1 day");
    // the same formatter as the screen: thousands separators, and the plural of a singular unit for any other value
    const big = { kind: "chart", chart: "bar", caption: "Big", unit: "day", rows: [{ label: "C", value: 1234 }, { label: "D", value: 2 }, { label: "E", value: 1 }] } as const;
    const bigText = guideSectionTextEn({ heading: "H", body: "b", blocks: [big] });
    expect(bigText).toContain("C: 1,234 days");
    expect(bigText).toContain("D: 2 days");
    expect(bigText).toContain("E: 1 day");
    expect(render(<GuideChart block={big} id="b" locale="en" />).container.querySelector("desc")?.textContent).toBe("C 1,234 days, D 2 days, E 1 day");
    // abbreviations and words that merely end in s are never cut: 1 ms, 5 Mbps, 1 bus
    const { chartUnitText } = await import("@/lib/guideMeta");
    expect([chartUnitText(1, "ms", "en"), chartUnitText(5, "Mbps", "en"), chartUnitText(1, "Mbps", "en"), chartUnitText(1, "bus", "en"), chartUnitText(1, "matches", "en")]).toEqual([" ms", " Mbps", " Mbps", " bus", " matches"]);
    expect([chartUnitText(1, "characters", "en"), chartUnitText(2, "character", "en"), chartUnitText(0, "day", "en"), chartUnitText(1.5, "year", "en")]).toEqual([" character", " characters", " days", " years"]);
    expect(en.innerHTML).not.toMatch(/\d(?:days|day)\b/);
    // Korean (the default locale): the unit stays attached, "36일"
    const ko = render(<GuideChart block={{ ...block, unit: "일" }} id="k" />).container;
    expect([...ko.querySelectorAll("text")].map((node) => node.textContent)).toEqual(expect.arrayContaining(["36일", "1일"]));
  });

  it("keeps English copy out of the Korean guide's files: none imports messages/en, lib/guideEn*, lib/guide-articles-en or app/(intl)", () => {
    const files = [...sources(join(WEB, "app/(ko)/guide")), ...sources(join(WEB, "components/ads")), ...readdirSync(join(WEB, "lib")).filter((name) => /^guide(?!En).*\.tsx?$/.test(name) && !/\.test\./.test(name)).map((name) => join(WEB, "lib", name))];
    expect(files.length).toBeGreaterThan(10);
    const banned = /(?:^|\/)(?:lib\/guideEn|lib\/guide-articles-en|app\/\(intl\)\/)/;
    const specifier = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;
    // JSON is not walked (lib/i18n/testing/importWalk.ts reads code files only), so the messages are read as written.
    const direct = files.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(specifier)].map((m) => m[1] ?? "").filter((spec) => /\/messages\/en\/|guideEn|guide-articles-en|\(intl\)/.test(spec)).map((spec) => `${file}: ${spec}`),
    );
    expect(direct).toEqual([]);
    expect(bannedReach(files, { modules: banned, texts: [] }), "each line: the import chain, then the English module it loads").toEqual([]);
  }, 120_000);
});
