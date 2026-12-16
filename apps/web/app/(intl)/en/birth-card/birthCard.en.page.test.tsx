// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BIRTH_CARDS, pairCardOf } from "@/lib/birthCard";
import { birthCardsIn } from "@/lib/birthCard.en";
import { faceImage } from "@/lib/deck";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnBirthCardPage, { generateMetadata as hubMetadata } from "./page";
import EnBirthCardResultPage, { dynamicParams, generateMetadata, generateStaticParams } from "./[card]/page";

const nav = vi.hoisted(() => ({ push: vi.fn(), pathname: "/en/birth-card" }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: nav.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
}));

// next/link as a plain anchor that shows whether it prefetches, so the list's links can be checked.
vi.mock("next/link", () => ({
  default: ({ href, prefetch, children, ...rest }: { href: string; prefetch?: boolean; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} data-prefetch={prefetch === false ? "false" : undefined} {...rest}>
      {children}
    </a>
  ),
}));

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
});
afterEach(() => {
  cleanup();
  nav.push.mockClear();
  nav.pathname = "/en/birth-card";
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  delete (navigator as { share?: unknown }).share;
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
/** A year, month or day of a birth date, as it could leak into an address. */
const DATEY = /19\d\d|20\d\d/;
const EN = birthCardsIn("en");
const params = (card: string) => ({ params: Promise.resolve({ card }) }) as never;

/** What an English screen shows outside the parts marked Korean (the 한국어 link and the footer's Korean business values). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

describe("/en/birth-card, the English hub (plan 2026-12-02 Stage 2.3)", () => {
  it("has the test's English name as its <h1>, the form, the rule with the deck's English names, and the 22 cards, each by its slug under /en", () => {
    const { container } = render(<EnBirthCardPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your tarot birth card Found from your date of birth");
    expect(screen.getByRole("button", { name: "Find my card" })).toBeTruthy();
    const text = container.textContent ?? "";
    expect(text).toContain("e.g. 15 May 1990 → 1+9+9+0+0+5+1+5 = 30 → 3+0 = 3, The Empress");
    expect(text).toContain("2+0+0+0+0+9+2+9 = 22 → 0, The Fool");
    expect(text).toContain("For 19, The Sun, that's 1+9 = 10, Wheel of Fortune.");
    const list = screen.getByRole("navigation", { name: "The 22 Major Arcana" });
    const links = within(list).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(BIRTH_CARDS.map((card) => `/en/birth-card/${card.slug}`));
    for (const [i, card] of EN.entries()) {
      expect(links[i]?.textContent, card.slug).toContain(card.name);
      expect(links[i]?.textContent, card.slug).toContain(card.traits[0]);
      // 22 links on one screen: none is prefetched before it is tapped.
      expect(links[i]?.getAttribute("data-prefetch"), card.slug).toBe("false");
    }
    expect(text).toContain("This is a test for fun.");
  });

  it("has no Hangul outside the parts marked Korean, only links in the English scope, and the 한국어 link to the Korean hub", () => {
    const { container } = render(<EnBirthCardPage />);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/en");
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe("/birth-card");
  });

  it("has English metadata and its own canonical", async () => {
    expect(await hubMetadata()).toEqual({
      title: "Your tarot birth card · A test by date of birth",
      description: "Pick your date of birth to find the one card of the 22 Major Arcana that's most like you, and what it says about you. Free, and no sign-in needed.",
      alternates: { canonical: "/en/birth-card" },
    });
  });

  it("is still a 404 in a build that does not route English", async () => {
    build(undefined, undefined);
    let thrown: unknown;
    try {
      EnBirthCardPage();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await hubMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});

describe("/en/birth-card/<slug>, the next steps", () => {
  it("offers the Four Pillars chart form and one card for right now, as quiet links under /en", async () => {
    nav.pathname = "/en/birth-card/strength";
    const { container } = render(await EnBirthCardResultPage(params("strength")));
    expect(screen.getByRole("link", { name: /See your Four Pillars chart/ }).getAttribute("href")).toBe("/en/saju/new");
    expect(screen.getByRole("link", { name: /Draw one card for right now/ }).getAttribute("href")).toBe("/en/now");
    expectScopedLinks(container);
  });
});

describe("/en/birth-card/<slug>, the English result", () => {
  it("is built for exactly the 22 slugs, and rendered on demand when the built copy cannot be read, like the Korean page", () => {
    expect(generateStaticParams()).toEqual(BIRTH_CARDS.map((card) => ({ card: card.slug })));
    expect(dynamicParams).toBe(true);
  });

  it.each(EN.map((card) => [card.slug, card] as const))("%s: the Starlog deck's English face, the English name, three traits, the question, the pair card and the ways on, all English", async (slug, card) => {
    nav.pathname = `/en/birth-card/${slug}`;
    const { container } = render(await EnBirthCardResultPage(params(slug)));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(`${card.roman} ${card.name}`);
    expect(container.textContent).toContain("Your tarot birth card");

    // The face is the Starlog deck's in English lettering (starlog-en), named in English; never the Korean lettering or a 1909 scan.
    const face = screen.getByRole("img", { name: `${card.name} tarot card` }) as HTMLImageElement;
    expect(face.getAttribute("src")).toBe(faceImage(card.cardId, "sm", "starlog-en"));
    expect(face.getAttribute("srcset")).toBe(`/cards/starlog-en/${card.cardId}-sm.webp 240w, /cards/starlog-en/${card.cardId}.webp 600w`);
    const faces = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src") ?? "").filter((src) => src.startsWith("/cards/") && !src.startsWith("/cards/backs/"));
    expect(faces.length, "the card and its pair").toBeGreaterThan(0);
    for (const src of faces) expect(src, "Korean lettering or 1909 art").toMatch(/^\/cards\/starlog-en\//);

    const traits = screen.getByRole("list", { name: "What you're like" });
    expect(within(traits).getAllByRole("listitem").map((li) => li.textContent)).toEqual([...card.traits]);
    expect(container.textContent).toContain(card.asks);

    const korean = BIRTH_CARDS[card.number]!;
    const pair = pairCardOf(korean);
    const slot = screen.queryByRole("region", { name: "Pair card" });
    if (pair) {
      const enPair = EN[pair.number]!;
      const [tens, ones] = String(card.number);
      expect(slot!.textContent).toContain(`${tens}+${ones} = ${pair.number}`);
      const link = within(slot!).getByRole("link");
      expect(link.getAttribute("href")).toBe(`/en/birth-card/${enPair.slug}`);
      expect(link.textContent).toContain(enPair.name);
      expect(link.textContent).toContain(enPair.traits[0]);
    } else {
      expect(slot, slug).toBeNull();
    }

    expect(screen.getByRole("link", { name: "Try a friend's birthday" }).getAttribute("href")).toBe(`/en/birth-card/${slug}#find`);
    expect(container.querySelector("#find")?.textContent).toContain("Find your card");
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
    // No Kakao in English, and no way to a page outside the English scope (a reading, the guide, 지금의 한 장).
    expect(screen.queryByRole("button", { name: /kakao|카카오/i })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to the birth card test" }).getAttribute("href")).toBe("/en/birth-card");
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe(`/birth-card/${slug}`);

    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
    for (const a of container.querySelectorAll("a")) expect(a.getAttribute("href") ?? "", a.textContent ?? "").not.toMatch(DATEY);
  });

  it("names the trail in English for search (BreadcrumbList), each step an /en address", async () => {
    const { container } = render(await EnBirthCardResultPage(params("hermit")));
    const data = JSON.parse(container.querySelector('script[type="application/ld+json"]')?.textContent ?? "null");
    expect(data).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Starlog", item: "https://starlog.yeolmaeapps.kr/en" },
        { "@type": "ListItem", position: 2, name: "Your tarot birth card", item: "https://starlog.yeolmaeapps.kr/en/birth-card" },
        { "@type": "ListItem", position: 3, name: "The Hermit", item: "https://starlog.yeolmaeapps.kr/en/birth-card/hermit" },
      ],
    });
  });

  it("shares the card's own English page with its English name, never a date and never Kakao", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true, writable: true });
    render(await EnBirthCardResultPage(params("hermit")));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share" }));
    });
    expect(share).toHaveBeenCalledExactlyOnceWith({ title: "Starlog", text: "My tarot birth card is The Hermit · Starlog", url: "https://starlog.yeolmaeapps.kr/en/birth-card/hermit" });
  });

  it("finds a friend's card from the form below it, onto that card's English page", async () => {
    nav.pathname = "/en/birth-card/hermit";
    render(await EnBirthCardResultPage(params("hermit")));
    const find = document.getElementById("find")!;
    fireEvent.change(within(find).getByLabelText("Year of birth"), { target: { value: "1985" } });
    fireEvent.change(within(find).getByLabelText("Month of birth"), { target: { value: "7" } });
    fireEvent.change(within(find).getByLabelText("Day of birth"), { target: { value: "23" } });
    fireEvent.click(within(find).getByRole("button", { name: "Find my card" }));
    expect(nav.push).toHaveBeenCalledExactlyOnceWith("/en/birth-card/strength", undefined);
  });

  it("gives each card English metadata, its own canonical and the English preview image (?lang=en, with the deck's mark)", async () => {
    const titles = new Set<string>();
    for (const card of EN) {
      const meta = await generateMetadata(params(card.slug));
      expect(meta.title).toBe(`Your tarot birth card · ${card.name}`);
      titles.add(String(meta.title));
      const description = String(meta.description);
      expect(description).toContain(`${card.roman} ${card.name}`);
      expect(description).not.toMatch(HANGUL);
      expect(description).not.toContain("..");
      expect(meta.alternates?.canonical).toBe(`/en/birth-card/${card.slug}`);
      const og = meta.openGraph as { url: string; siteName: string; images: Array<{ url: string; width: number; height: number; alt: string }> };
      expect(og.url).toBe(`/en/birth-card/${card.slug}`);
      expect(og.siteName).toBe("Starlog");
      // the deck in the address: a link card scraped before the English faces became starlog-en is asked for again
      expect(og.images).toEqual([{ url: `/api/og/birth-card/${card.slug}?lang=en&deck=starlog-en`, width: 1200, height: 630, alt: `Your tarot birth card · ${card.name} · Starlog` }]);
      // robots: the layout's noindex while English is a preview
      expect(meta.robots).toBeUndefined();
    }
    expect(titles.size).toBe(22);
  });

  it("keeps the result pages out of the index and its links followed once English is public, as the Korean pages are", async () => {
    build("en", undefined);
    expect((await generateMetadata(params("hermit"))).robots).toEqual({ index: false, follow: true });
  });

  it("is the English 404 for any other slug", async () => {
    await expect(EnBirthCardResultPage(params("major-09-hermit"))).rejects.toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await generateMetadata(params("nope"))).toEqual({ title: "We couldn't find that page · Starlog", robots: { index: false, follow: false } });
  });

  it("is still a 404 in a build that does not route English", async () => {
    build(undefined, undefined);
    await expect(EnBirthCardResultPage(params("hermit"))).rejects.toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await generateMetadata(params("hermit"))).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});

describe("the English birth card's files", () => {
  // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
  const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
  const dir = join(web, "app/(intl)/en/birth-card");
  const sources = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));

  it("import no Korean CSS module, no Korean birth card component and no Kakao share (controller decision 2026-12-06)", () => {
    expect(sources.length).toBeGreaterThanOrEqual(5);
    for (const file of sources) {
      const text = readFileSync(file, "utf8");
      const specs = [...text.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((m) => m[1] ?? "");
      for (const spec of specs) {
        expect(spec, file).not.toMatch(/\(ko\)|components\/bonds\/|components\/ui\/ShareButton|kakaoShare/);
        if (spec.endsWith(".css")) expect(spec, file).toMatch(/^\.{1,2}\/(?:\.\.\/)?birthCard\.module\.css$/);
      }
    }
  });
});
