import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { metadata as keywordMeta } from "@/app/(ko)/2027-keyword/page";
import { metadata as manseryeokMeta } from "@/app/(ko)/manseryeok/page";
import { metadata as newYearMeta } from "@/app/(ko)/premium/newyear-2027/page";
import { metadata as newYearSampleMeta } from "@/app/(ko)/premium/newyear-2027/sample/page";
import { PAGE_OG, PAGE_OG_IDS, type PageOgId } from "@/lib/og/pages";
import { GET } from "./[page]/route";

/** /api/og/page/<page>: next/og and the fonts are replaced, so the test reads what the image draws and which font draws it. */
const { drawn, asked, fonts } = vi.hoisted(() => ({
  drawn: [] as Array<{ element: ReactElement; init: { width?: number; height?: number; fonts?: unknown[] } }>,
  asked: [] as Array<{ Serif: string; Sans: string }>,
  fonts: { available: true },
}));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(element: ReactElement, init: { width?: number; height?: number; fonts?: unknown[] } = {}) {
      super("png", { headers: { "content-type": "image/png" } });
      drawn.push({ element, init });
    }
  },
}));
vi.mock("@/lib/og/googleFont", () => ({
  ogFonts: async (serif: string, sans: string) => {
    asked.push({ Serif: serif, Sans: sans });
    return fonts.available ? [{ name: "Serif" }, { name: "Sans" }] : [];
  },
}));

/** Every text of the picture with the font it is set in (fontFamily is inherited, as in the picture). */
function textsOf(element: ReactElement): Array<{ text: string; font: string }> {
  const out: Array<{ text: string; font: string }> = [];
  const walk = (node: ReactNode, font: string): void => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, font));
    if (typeof node === "string" || typeof node === "number") return void out.push({ text: String(node), font });
    if (!isValidElement(node)) return;
    const props = node.props as { children?: ReactNode; style?: { fontFamily?: string } };
    walk(props.children, props.style?.fontFamily ?? font);
  };
  walk(element, "");
  return out;
}
const textOf = (element: ReactElement) => textsOf(element).map(({ text }) => text).join(" ");
/** Every font size of the picture, and the boxes of its words (the absolutely placed ones that hold text). */
const sizesOf = (node: ReactNode): number[] => {
  if (Array.isArray(node)) return node.flatMap(sizesOf);
  if (!isValidElement(node)) return [];
  const { style, children } = node.props as { style?: { fontSize?: number }; children?: ReactNode };
  return [...(style?.fontSize ? [style.fontSize] : []), ...sizesOf(children)];
};
const wordBoxesOf = (node: ReactNode): Array<{ left: number; width: number }> => {
  if (Array.isArray(node)) return node.flatMap(wordBoxesOf);
  if (!isValidElement(node)) return [];
  const { style, children } = node.props as { style?: { position?: string; left: number; width: number }; children?: ReactNode };
  return style?.position === "absolute" && textOf(node) ? [{ left: style.left, width: style.width }] : wordBoxesOf(children);
};
const hasArt = (node: ReactNode): boolean =>
  Array.isArray(node) ? node.some(hasArt) : isValidElement(node) && (node.type === "img" || hasArt((node.props as { children?: ReactNode }).children));

const get = (page: string, query = "") => GET(new Request(`https://starlog.yeolmaeapps.kr/api/og/page/${page}${query}`), { params: Promise.resolve({ page }) });

let artOk = true;
beforeEach(() => {
  drawn.length = 0;
  asked.length = 0;
  fonts.available = true;
  artOk = true;
  vi.stubGlobal("fetch", vi.fn(async () => (artOk ? new Response("png", { headers: { "content-type": "image/png" } }) : new Response("no", { status: 404 }))));
});
afterEach(() => vi.unstubAllGlobals());

const TITLES: Record<PageOgId, string> = { "newyear-2027": "2027 신년운세", "2027-keyword": "2027년 나의 키워드", manseryeok: "무료 만세력" };

describe("a page's own link preview", () => {
  it.each(PAGE_OG_IDS)("%s: 1200×630, its own title, 사주주 and the host, kept a day", async (page) => {
    const res = await get(page);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
    expect(drawn[0]!.init).toMatchObject({ width: 1200, height: 630 });
    expect(PAGE_OG[page].title.join(" ")).toBe(TITLES[page]);
    const text = textOf(drawn[0]!.element);
    for (const words of [...PAGE_OG[page].title, "starlog.yeolmaeapps.kr"]) expect(text).toContain(words);
    expect(hasArt(drawn[0]!.element)).toBe(true);
  });

  it.each(PAGE_OG_IDS)("%s: every letter drawn is in the subset asked of its font, so none comes out as an empty box", async (page) => {
    await get(page);
    const texts = textsOf(drawn[0]!.element);
    expect(new Set(texts.map(({ font }) => font))).toEqual(new Set(["Serif", "Sans"]));
    for (const { text, font } of texts) {
      const missing = [...text.replace(/\s/g, "")].filter((char) => !asked[0]![font as "Serif" | "Sans"].includes(char));
      expect(missing, `${font}: ${text}`).toEqual([]);
    }
  });

  it.each(PAGE_OG_IDS)("%s: legible about 360px wide, and every word inside the middle square a crop keeps", async (page) => {
    await get(page);
    for (const size of sizesOf(drawn[0]!.element)) expect((size * 360) / 1200).toBeGreaterThan(11);
    const boxes = wordBoxesOf(drawn[0]!.element);
    expect(boxes).toHaveLength(1);
    expect(boxes[0]!.left).toBeGreaterThanOrEqual((1200 - 630) / 2);
    expect(boxes[0]!.left + boxes[0]!.width).toBeLessThanOrEqual((1200 + 630) / 2);
  });

  it("tells the three apart by their ground, not by the title alone", async () => {
    for (const page of PAGE_OG_IDS) await get(page);
    expect(new Set(drawn.map(({ element }) => (element.props as { style: { background: string } }).style.background)).size).toBe(3);
  });

  it("신년운세: says what is free after login and what is paid, in the picture and its alt text", async () => {
    await get("newyear-2027");
    const [image] = newYearMeta.openGraph!.images as Array<{ alt: string }>;
    for (const text of [textOf(drawn[0]!.element), image!.alt]) {
      expect(text).toContain("한 해 요약은 로그인하면 무료");
      expect(text).toContain("열두 달 풀이는 유료");
    }
  });

  it("says no price, score, promise or company, in the picture or its alt text", () => {
    for (const meta of [newYearMeta, keywordMeta, manseryeokMeta]) {
      const [image] = meta.openGraph!.images as Array<{ alt: string }>;
      expect(image!.alt).not.toMatch(/원|점수|적중|정확|예언|마감|할인|AI|베타/);
    }
    for (const page of Object.values(PAGE_OG)) expect(`${page.eyebrow} ${page.title.join(" ")} ${page.line}`).not.toMatch(/\d원|점수|적중|정확|예언|마감|할인|AI|베타/);
  });

  it("draws nothing for another name, and nothing from the query", async () => {
    for (const page of ["home", "toString", "newyear-2028"]) expect((await get(page)).status, page).toBe(404);
    expect(drawn).toHaveLength(0);
    await get("manseryeok", "?title=1990-01-01");
    expect(textOf(drawn[0]!.element)).not.toContain("1990");
  });

  it("without its fonts, sends the site's shared picture and keeps nothing", async () => {
    fonts.available = false;
    const res = await get("newyear-2027");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://starlog.yeolmaeapps.kr/opengraph-image");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(drawn).toHaveLength(0);
  });

  it("without 사주주, is still drawn but kept five minutes only", async () => {
    artOk = false;
    const res = await get("2027-keyword");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    expect(hasArt(drawn[0]!.element)).toBe(false);
  });
});

describe("the three pages", () => {
  it("each lead with a picture of their own", () => {
    const first = [newYearMeta, keywordMeta, manseryeokMeta].map((meta) => (meta.openGraph!.images as Array<{ url: string; width: number; height: number; alt: string }>)[0]!);
    expect(first.map(({ url }) => url)).toEqual(["/api/og/page/newyear-2027", "/api/og/page/2027-keyword", "/api/og/page/manseryeok"]);
    for (const image of first) expect(image).toMatchObject({ width: 1200, height: 630 });
    expect(first.map(({ alt }) => alt.split(" · ")[0])).toEqual(Object.values(TITLES));
  });

  it("the 신년운세 sample is shared with the 신년운세 picture too, and stays out of search", () => {
    expect((newYearSampleMeta.openGraph!.images as Array<{ url: string }>).map(({ url }) => url)).toEqual(["/api/og/page/newyear-2027"]);
    expect(newYearSampleMeta.openGraph!.siteName).toBe(newYearMeta.openGraph!.siteName);
    expect(newYearSampleMeta.openGraph!.siteName).toBeTruthy();
    expect(newYearSampleMeta.robots).toMatchObject({ index: false });
  });
});
