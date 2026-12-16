import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BIRTH_CARDS } from "@/lib/birthCard";
import { EN_OG_QUERY, birthCardsIn } from "@/lib/birthCard.en";
import { GET } from "./[card]/route";

/** /api/og/birth-card/<slug>: next/og and the font download are replaced, so the test reads the element tree the route draws. */
const { drawn, fonts } = vi.hoisted(() => ({ drawn: [] as ReactElement[], fonts: [] as Array<[string, string]> }));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(element: ReactElement, init?: { width?: number; height?: number; headers?: Record<string, string> }) {
      super("png", { headers: { "content-type": "image/png", "x-size": `${init?.width}x${init?.height}`, ...init?.headers } });
      drawn.push(element);
    }
  },
}));
vi.mock("@/lib/og/googleFont", () => ({
  ogFonts: async (serif: string, sans: string) => {
    fonts.push([serif, sans]);
    return [];
  },
}));

type Props = { children?: ReactNode; src?: string };
/** Every text and image source in an element tree, as the renderer would draw them. */
function drawnParts(element: ReactElement): { text: string; images: string[] } {
  const text: string[] = [];
  const images: string[] = [];
  const walk = (node: ReactNode): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node === "string" || typeof node === "number") return void text.push(String(node));
    if (isValidElement(node)) {
      const props = (node as ReactElement<Props>).props;
      if (node.type === "img" && props.src) images.push(props.src);
      walk(props.children);
    }
  };
  walk(element);
  return { text: text.join(" "), images };
}

/** The faces the route fetches: a few JPEG bytes for every URL, or a refusal. */
function stubFaces(ok: boolean): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(String(url));
    return ok ? new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { headers: { "content-type": "image/jpeg" } }) : new Response("nope", { status: 404 });
  });
  return asked;
}

const get = (slug: string) => GET(new Request(`https://starlog.yeolmaeapps.kr/api/og/birth-card/${slug}`), { params: Promise.resolve({ card: slug }) });

/** A Workers edge cache that is always empty, recording what is stored in it. */
function stubEdgeCache(): string[] {
  const stored: string[] = [];
  vi.stubGlobal("caches", { default: { match: async () => undefined, put: async (request: Request) => void stored.push(request.url) } });
  return stored;
}

afterEach(() => {
  drawn.length = 0;
  fonts.length = 0;
  vi.unstubAllGlobals();
});

describe("/api/og/birth-card/[card]", () => {
  it.each(BIRTH_CARDS.map((card) => [card.slug, card] as const))("%s: a 1200×630 PNG with the Starlog face, the name and the test's name", async (slug, card) => {
    const asked = stubFaces(true);
    const res = await get(slug);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-size")).toBe("1200x630");
    expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
    // Always the Starlog deck's JPEG (satori cannot decode WebP), never the 1909 scans.
    expect(asked).toEqual([`https://starlog.yeolmaeapps.kr/cards/og/starlog/${card.cardId}.jpg`]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(images).toEqual(["data:image/jpeg;base64,/9j/2Q=="]);
    expect(text).toContain(card.name);
    expect(text).toContain("나를 닮은 타로 카드 · 스타로그");
    expect(text).toContain(card.traits[0]);
    expect(text).toContain("starlog.yeolmaeapps.kr");
    // Every drawn character is in the subsets asked for.
    const [serif, sans] = fonts[0]!;
    for (const ch of text.replace(/\s/g, "")) expect(serif + sans, ch).toContain(ch);
  });

  it("keeps a drawn preview at the edge for a day under the slug's address", async () => {
    stubFaces(true);
    const stored = stubEdgeCache();
    const res = await get("hermit");
    expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
    expect(stored).toEqual(["https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit"]);
  });

  it("draws a face it cannot read as a framed numeral, sent for five minutes and never kept at the edge, so the next request tries the face again", async () => {
    stubFaces(false);
    const stored = stubEdgeCache();
    const res = await get("hermit");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    expect(stored).toEqual([]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(images).toEqual([]);
    expect(text).toContain("IX");
    expect(text).toContain("은둔자");
  });

  it("is a 404 for anything but the 22 slugs, with nothing fetched or drawn", async () => {
    const asked = stubFaces(true);
    for (const slug of ["major-09-hermit", "cups-03", "HERMIT", "constructor", "1990-05-15"]) expect((await get(slug)).status).toBe(404);
    expect(asked).toEqual([]);
    expect(drawn).toEqual([]);
  });
});

/** The address with a query, as the English page's og:image asks for it (/api/og/birth-card/<slug>?lang=en). */
const getWith = (slug: string, query: string) => GET(new Request(`https://starlog.yeolmaeapps.kr/api/og/birth-card/${slug}${query}`), { params: Promise.resolve({ card: slug }) });
const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

describe("/api/og/birth-card/[card]?lang=en (plan 2026-12-02 Stage 2.3)", () => {
  /** The two build flags (lib/i18n/locales.ts), as a build would have them. */
  const build = (publicFlag: string | undefined, previewFlag: string | undefined) => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
  };
  afterEach(() => vi.unstubAllEnvs());

  it.each(birthCardsIn("en").map((card) => [card.slug, card] as const))("%s: in a build that routes English, the Starlog deck's English face, the English name, the test's English name and the first trait, no Hangul", async (slug, card) => {
    build(undefined, "en");
    const asked = stubFaces(true);
    const res = await getWith(slug, "?lang=en");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-size")).toBe("1200x630");
    expect(asked).toEqual([`https://starlog.yeolmaeapps.kr/cards/og/starlog-en/${card.cardId}.jpg`]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(images).toEqual(["data:image/jpeg;base64,/9j/2Q=="]);
    expect(text).toContain(card.name);
    expect(text).toContain("Your tarot birth card · Starlog");
    expect(text).toContain(card.traits[0]);
    expect(text).toContain("starlog.yeolmaeapps.kr");
    expect(text).not.toMatch(HANGUL);
    const [serif, sans] = fonts[0]!;
    for (const ch of text.replace(/\s/g, "")) expect(serif + sans, ch).toContain(ch);
  });

  it("keeps the English preview at the edge under its own address with the deck's mark, apart from the Korean one", async () => {
    build(undefined, "en");
    stubFaces(true);
    const stored = stubEdgeCache();
    expect(EN_OG_QUERY).toBe("?lang=en&deck=starlog-en");
    await getWith("hermit", EN_OG_QUERY);
    await get("hermit");
    expect(stored).toEqual(["https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit?lang=en&deck=starlog-en", "https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit"]);
  });

  it("never serves an English preview kept under the old key (?lang=en, before the English faces became starlog-en): an old address is drawn again and kept under the marked key", async () => {
    build(undefined, "en");
    const asked = stubFaces(true);
    const OLD = "https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit?lang=en";
    const looked: string[] = [];
    const stored: string[] = [];
    vi.stubGlobal("caches", {
      default: {
        match: async (request: Request) => (looked.push(request.url), request.url === OLD ? new Response("old preview") : undefined),
        put: async (request: Request) => void stored.push(request.url),
      },
    });
    const res = await getWith("hermit", "?lang=en");
    expect(await res.text()).toBe("png");
    expect(looked).toEqual([`${OLD}&deck=starlog-en`]);
    expect(asked).toEqual(["https://starlog.yeolmaeapps.kr/cards/og/starlog-en/major-09-hermit.jpg"]);
    expect(stored).toEqual([`${OLD}&deck=starlog-en`]);
  });

  it("draws the Korean preview exactly, under the Korean address, for lang=en in a build that does not route English and for any other lang", async () => {
    stubFaces(true);
    const stored = stubEdgeCache();
    await get("hermit");
    const korean = drawnParts(drawn[0] as ReactElement);
    for (const [preview, query] of [
      [undefined, "?lang=en"],
      ["en", "?lang=ja"],
      ["en", "?lang=EN"],
      ["en", ""],
    ] as const) {
      build(undefined, preview);
      drawn.length = 0;
      const asked = stubFaces(true);
      await getWith("hermit", query);
      expect(asked, query).toEqual(["https://starlog.yeolmaeapps.kr/cards/og/starlog/major-09-hermit.jpg"]);
      expect(drawnParts(drawn[0] as ReactElement), query).toEqual(korean);
    }
    expect(new Set(stored)).toEqual(new Set(["https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit"]));
  });
});

describe("/api/og/birth-card/[card]?lang=en with the English host (lib/i18n/enHost.ts)", () => {
  const routeEnglish = (enHost: string | undefined) => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", enHost);
  };
  afterEach(() => vi.unstubAllEnvs());

  it("draws the English host on the English preview, kept under its own address (&h=…)", async () => {
    routeEnglish("starlog.studioyeolmae.com");
    stubFaces(true);
    const stored = stubEdgeCache();
    await getWith("hermit", EN_OG_QUERY);
    const { text } = drawnParts(drawn[0] as ReactElement);
    expect(text).toContain("starlog.studioyeolmae.com");
    expect(text).not.toContain("yeolmaeapps.kr");
    expect(stored).toEqual(["https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit?lang=en&deck=starlog-en&h=starlog.studioyeolmae.com"]);
  });

  it("leaves the Korean preview and its address as they are, and with the flag unset the English one too", async () => {
    routeEnglish("starlog.studioyeolmae.com");
    stubFaces(true);
    const stored = stubEdgeCache();
    await get("hermit");
    expect(drawnParts(drawn[0] as ReactElement).text).toContain("starlog.yeolmaeapps.kr");
    routeEnglish(undefined);
    await getWith("hermit", EN_OG_QUERY);
    expect(drawnParts(drawn[1] as ReactElement).text).toContain("starlog.yeolmaeapps.kr");
    expect(stored).toEqual(["https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit", "https://starlog.yeolmaeapps.kr/api/og/birth-card/hermit?lang=en&deck=starlog-en"]);
  });
});
