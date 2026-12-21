import { SITE } from "@/lib/config";
import { KEYWORD_TITLE } from "@/lib/keyword2027";
import { PREMIUM } from "@/lib/premium/products";

/**
 * The link previews of the pages the owner posts by themselves (Threads, Kakao): each shows its own title big, on its own
 * ground with 사주주 in its own place, so three posts never look alike. Words only (the picture is lib/og/pageImage.tsx, app/api/og/page/[page]/route.tsx draws it), light enough
 * for a page's metadata. Fixed text: no price, no birth, no result.
 */
export interface PageOg {
  /** the line over the title: what is free there */
  eyebrow: string;
  /** the title in two lines, the first gold */
  title: readonly [string, string];
  line: string;
  /** the dots on the ring behind the words, by what the page reads: 12 months, 10 day stems, 8 letters */
  dots: number;
  /** the picture's colors (lib/og/pageImage.tsx) */
  look: "night" | "lilac" | "paper";
  /** where 사주주 sits */
  side: "left" | "right";
}

/** `text` split at its first space: "2027년" and "나의 키워드". */
const twoLines = (text: string): [string, string] => {
  const at = text.indexOf(" ");
  return [text.slice(0, at), text.slice(at + 1)];
};

export const PAGE_OG = {
  "newyear-2027": { eyebrow: "한 해 요약은 로그인하면 무료", title: twoLines(PREMIUM["newyear-2027"].name), line: "열두 달 풀이는 유료로 이어져요", dots: 12, look: "night", side: "right" },
  "2027-keyword": { eyebrow: "무료 사주 테스트", title: twoLines(KEYWORD_TITLE), line: "생일만 넣으면 키워드가 나와요", dots: 10, look: "lilac", side: "left" },
  manseryeok: { eyebrow: "로그인 없이 바로", title: ["무료", "만세력"], line: "내 사주 여덟 글자를 볼 수 있어요", dots: 8, look: "paper", side: "right" },
} as const satisfies Record<string, PageOg>;

export type PageOgId = keyof typeof PAGE_OG;
export const PAGE_OG_IDS = Object.keys(PAGE_OG) as PageOgId[];
export const isPageOgId = (id: string): id is PageOgId => Object.hasOwn(PAGE_OG, id);

/** The page's og:image, for pageMetadata's `image` (the shared picture follows it there). */
export function pagePreview(id: PageOgId): { url: string; width: number; height: number; alt: string } {
  const { eyebrow, title, line } = PAGE_OG[id];
  return { url: `/api/og/page/${id}`, width: 1200, height: 630, alt: `${title.join(" ")} · ${SITE.nameKo}. ${eyebrow}. ${line}` };
}
