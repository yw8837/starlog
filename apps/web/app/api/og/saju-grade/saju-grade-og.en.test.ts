import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GRADE_SLUGS, parseGradeSlug } from "@/lib/sajuGrade";
import { GRADE_NICKNAME_EN, gradeLineEn, yearNameEn } from "@/lib/sajuGrade.en";
import { GET } from "./[slug]/route";

/**
 * /api/og/saju-grade/<year>-<grade>?lang=en (plan 2026-12-02 5.5): the English page's link preview and story picture. The
 * Korean cases are saju-grade-og.test.ts, unchanged; this file reads the same element tree with the same stubs.
 */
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

function stubArt(ok: boolean): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(String(url));
    return ok ? new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), { headers: { "content-type": "image/png" } }) : new Response("nope", { status: 404 });
  });
  return asked;
}

function stubEdgeCache(): string[] {
  const stored: string[] = [];
  vi.stubGlobal("caches", { default: { match: async () => undefined, put: async (request: Request) => void stored.push(request.url) } });
  return stored;
}

const get = (slug: string, query = "") => GET(new Request(`https://starlog.yeolmaeapps.kr/api/og/saju-grade/${slug}${query}`), { params: Promise.resolve({ slug }) });

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

const at = (iso: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};

afterEach(() => {
  drawn.length = 0;
  fonts.length = 0;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

describe("/api/og/saju-grade/[slug]?lang=en (plan 2026-12-02 5.5)", () => {
  it.each(GRADE_SLUGS.map((slug) => [slug]))("%s: in a build that routes English, the English year, grade, nickname and line, 사주주 and the host, no Hangul", async (slug) => {
    at("2026-11-11T12:00:00+09:00");
    build(undefined, "en");
    const asked = stubArt(true);
    const res = await get(slug, "?lang=en");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-size")).toBe("1200x630");
    expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
    expect(asked).toEqual(["https://starlog.yeolmaeapps.kr/characters/og/rabbit-hanbok.v2-600.png"]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(images).toEqual(["data:image/png;base64,iVBORw=="]);
    const card = parseGradeSlug(slug)!;
    expect(text).toContain(yearNameEn(card.year));
    expect(text).toContain(card.year === 2026 ? "This year's Four Pillars grade" : "Four Pillars grade");
    if (card.year !== 2026) expect(text).not.toContain("This year");
    expect(text).toContain(card.grade);
    expect(text).toContain(GRADE_NICKNAME_EN[card.grade]);
    expect(text).toContain(gradeLineEn(card.grade));
    expect(text).toContain("starlog.yeolmaeapps.kr");
    expect(text).not.toMatch(HANGUL);
    // no share, no score, no rank, no birth: the slug is all it knows
    expect(text).not.toMatch(/%|score|rank|born|\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December)/i);
    const [serif, sans] = fonts[0]!;
    for (const ch of text.replace(/\s/g, "")) expect(serif + sans, ch).toContain(ch);
  });

  it("?lang=en&size=story is the 1080×1920 English story picture, kept under its own address apart from the Korean one", async () => {
    at("2026-11-11T12:00:00+09:00");
    build(undefined, "en");
    stubArt(true);
    const stored = stubEdgeCache();
    const res = await get("2026-s", "?lang=en&size=story");
    expect(res.headers.get("x-size")).toBe("1080x1920");
    const { text } = drawnParts(drawn[0] as ReactElement);
    expect(text).toContain("Full Moon Sajuju");
    expect(text).not.toMatch(HANGUL);
    await get("2026-s", "?size=story");
    await get("2027-a", "?size=story&lang=en");
    await get("2027-a", "?lang=en");
    expect(stored).toEqual([
      "https://starlog.yeolmaeapps.kr/api/og/saju-grade/2026-s?lang=en&size=story&now=2026",
      "https://starlog.yeolmaeapps.kr/api/og/saju-grade/2026-s?size=story&now=2026",
      "https://starlog.yeolmaeapps.kr/api/og/saju-grade/2027-a?lang=en&size=story",
      "https://starlog.yeolmaeapps.kr/api/og/saju-grade/2027-a?lang=en",
    ]);
  });

  it("draws the English picture without 사주주 when it cannot be read, sent for five minutes and never kept", async () => {
    build(undefined, "en");
    stubArt(false);
    const stored = stubEdgeCache();
    const res = await get("2027-c", "?lang=en");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    expect(stored).toEqual([]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(images).toEqual([]);
    expect(text).toContain("Moonbeam-Gathering Sajuju");
  });

  it("draws the Korean picture exactly, under the Korean address, for lang=en in a build that does not route English and for any other lang", async () => {
    at("2026-11-11T12:00:00+09:00");
    stubArt(true);
    const stored = stubEdgeCache();
    await get("2026-b");
    const korean = drawnParts(drawn[0] as ReactElement);
    expect(korean.text).toContain("올해의 사주 등급");
    for (const [preview, query] of [
      [undefined, "?lang=en"],
      ["en", "?lang=ja"],
      ["en", "?lang=EN"],
      ["en", "?lang=ko"],
      ["en", ""],
    ] as const) {
      build(undefined, preview);
      drawn.length = 0;
      await get("2026-b", query);
      expect(drawnParts(drawn[0] as ReactElement), query).toEqual(korean);
    }
    expect(new Set(stored)).toEqual(new Set(["https://starlog.yeolmaeapps.kr/api/og/saju-grade/2026-b?now=2026"]));
  });

  it("is a 404 for anything parseGradeSlug refuses, with lang=en too, before anything is fetched or drawn", async () => {
    build(undefined, "en");
    const asked = stubArt(true);
    for (const slug of ["2025-s", "2086-a", "2026-d", "2026-S", "constructor"]) expect((await get(slug, "?lang=en")).status, slug).toBe(404);
    expect(asked).toEqual([]);
    expect(drawn).toEqual([]);
  });
});

describe("/api/og/saju-grade/[slug]?lang=en with the English host (lib/i18n/enHost.ts)", () => {
  const enHostOn = () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
  };

  it("draws the English host on the English picture, kept under its own address (h=…) so a picture kept before the switch is never served", async () => {
    at("2026-11-11T12:00:00+09:00");
    build(undefined, "en");
    enHostOn();
    stubArt(true);
    const stored = stubEdgeCache();
    await get("2026-a", "?lang=en");
    const { text } = drawnParts(drawn[0] as ReactElement);
    expect(text).toContain("starlog.studioyeolmae.com");
    expect(text).not.toContain("yeolmaeapps.kr");
    expect(stored).toEqual(["https://starlog.yeolmaeapps.kr/api/og/saju-grade/2026-a?lang=en&h=starlog.studioyeolmae.com&now=2026"]);
  });

  it("leaves the Korean picture and its address exactly as they are", async () => {
    at("2026-11-11T12:00:00+09:00");
    build(undefined, "en");
    enHostOn();
    stubArt(true);
    const stored = stubEdgeCache();
    await get("2026-a");
    expect(drawnParts(drawn[0] as ReactElement).text).toContain("starlog.yeolmaeapps.kr");
    expect(stored).toEqual(["https://starlog.yeolmaeapps.kr/api/og/saju-grade/2026-a?now=2026"]);
  });

  it("with the flag unset, the English picture and its address as before", async () => {
    at("2026-11-11T12:00:00+09:00");
    build(undefined, "en");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", undefined);
    stubArt(true);
    const stored = stubEdgeCache();
    await get("2026-a", "?lang=en");
    expect(drawnParts(drawn[0] as ReactElement).text).toContain("starlog.yeolmaeapps.kr");
    expect(stored).toEqual(["https://starlog.yeolmaeapps.kr/api/og/saju-grade/2026-a?lang=en&now=2026"]);
  });
});
