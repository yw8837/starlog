// @vitest-environment jsdom
import { CARDS } from "@starlog/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cardMeaning } from "@/lib/cardMeaning";
import { GUIDE_ARTICLES } from "@/lib/guide";
import { NOT_FOUND_METADATA } from "@/lib/seo";
import { assertVoice } from "@/lib/voice/banned";
import CardMeaningPage, { generateMetadata, generateStaticParams } from "./[id]/page";
import CardFinderPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/card",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const params = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const open = async (id: string) => render(await CardMeaningPage(params(id)));
/** The deck is not on sale: neither page may speak of buying, booking, funding or a price. */
const SALES = /판매|예약|구매|주문|펀딩|텀블벅|와디즈|후원|가격|할인|\d원|출시/;

/** Said of the cat in the picture or in an everyday phrase, not of the visitor's looks, money or family. */
const ABOUT_THE_PICTURE = /얼굴|엉뚱한|빚진 느낌|집안 어른/g;

afterEach(cleanup);

describe("카드 뜻 찾기 (/card)", () => {
  const cardLinks = () => within(screen.getByRole("main")).getAllByRole("link").map((a) => a.getAttribute("href")!).filter((href) => /^\/card\/./.test(href));

  it("lists all 78 cards once, in five named groups with a way to each, without a tap", () => {
    render(<CardFinderPage />);
    expect(cardLinks()).toEqual(CARDS.map((card) => `/card/${card.id}`));
    const groups = within(screen.getByRole("navigation", { name: "카드 묶음" })).getAllByRole("link");
    expect(groups.map((a) => a.textContent)).toEqual(["메이저", "완드", "컵", "검", "펜타클"]);
    for (const a of groups) expect(document.getElementById(a.getAttribute("href")!.slice(1)), a.textContent!).toBeTruthy();
    expect(within(screen.getByRole("region", { name: /^컵/ })).getAllByRole("listitem")).toHaveLength(14);
  });

  it("finds a card by number, Roman numeral or name, and says how many it found", () => {
    render(<CardFinderPage />);
    const box = screen.getByRole("searchbox", { name: "카드 이름이나 번호" });
    for (const [typed, id] of [["17", "major-17-star"], ["XVII", "major-17-star"], ["컵 3", "cups-03"], ["소드 여왕", "swords-13"]] as const) {
      fireEvent.change(box, { target: { value: typed } });
      expect(cardLinks(), typed).toEqual([`/card/${id}`]);
      expect(screen.getByRole("status").textContent).toBe("카드 1장을 찾았어요");
    }
    fireEvent.change(box, { target: { value: "별" } });
    expect(screen.getByRole("link", { name: /조금씩 다시 채워지는 때예요/ }).getAttribute("href")).toBe("/card/major-17-star");
    fireEvent.change(box, { target: { value: "없는카드" } });
    expect(cardLinks()).toEqual([]);
    expect(screen.getByRole("status").textContent).toMatch(/그런 카드가 없어요/);
  });

  it("says nothing of a sale and keeps the voice", () => {
    render(<CardFinderPage />);
    const text = screen.getByRole("main").textContent ?? "";
    expect(text).not.toMatch(SALES);
    assertVoice(text);
  });
});

describe("a card's own page (/card/<id>)", () => {
  it("is built for the 78 card ids; any other address is a 404", async () => {
    expect(generateStaticParams()).toEqual(CARDS.map((card) => ({ id: card.id })));
    await expect(CardMeaningPage(params("major-99-cat"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(await generateMetadata(params("major-99-cat"))).toEqual(NOT_FOUND_METADATA);
  });

  it("shows the Starlog picture, the printed words, both sides and where to look", async () => {
    await open("major-17-star");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("별");
    expect(screen.getByText("메이저 아르카나 17번 · XVII")).toBeTruthy();
    expect(screen.getByRole("img", { name: "별 타로 카드" }).getAttribute("src")).toMatch(/^\/cards\/starlog\/major-17-star/);
    expect(screen.getByText("희망 · 회복 · 영감")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "정방향" })).getByText(/천천히 부어요/)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "역방향" })).getByText(/항아리가 비었는데/)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "그림에서 먼저 볼 곳" })).getByText(/작은 별 일곱/)).toBeTruthy();
    expect(screen.getByText("조금씩 다시 채워지는 때예요")).toBeTruthy();
  });

  it("goes on to a question with cards drawn on the screen (no paper deck exists yet), to the guide, and to the cards beside it", async () => {
    await open("cups-01");
    expect(screen.getByRole("link", { name: /내 질문으로 카드 3장 뽑기/ }).getAttribute("href")).toBe("/tarot/new?new=1");
    expect(screen.getByText(/로그인하면 첫 부분을 무료로 봐요/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /컵 카드 뜻/ }).getAttribute("href")).toMatch(/\/guide\/cups-suit$/);
    const beside = within(screen.getByRole("navigation", { name: "앞뒤 카드" })).getAllByRole("link");
    expect(beside.map((a) => a.getAttribute("href"))).toEqual(["/card/wands-14", "/card/cups-02"]);
    expect(screen.getByRole("link", { name: "카드 찾기로" }).getAttribute("href")).toBe("/card#cups");
  });

  it("has every part for all 78 cards: no editor's note, no 1909 picture, no sale, and a guide that exists", () => {
    const slugs = new Set(GUIDE_ARTICLES.map((article) => article.slug));
    for (const { id } of CARDS) {
      const m = cardMeaning(id)!;
      expect(m.words, id).toHaveLength(3);
      for (const side of [m.upright, m.reversed]) {
        expect(side.text, id).toMatch(/요[.?]$/);
        assertVoice(side.text.replace(ABOUT_THE_PICTURE, ""));
        expect(side.points.length, id).toBeGreaterThanOrEqual(3);
      }
      expect(m.look.length, id).toBeGreaterThanOrEqual(2);
      expect(m.line, id).toMatch(/요$/);
      expect(slugs.has(m.guide.slug), `${id} ${m.guide.slug}`).toBe(true);
      const text = JSON.stringify({ ...m, guide: null });
      expect(text, id).not.toMatch(/읽지 않음|으로 읽음|조각상|1909|여인|청년/);
      expect(text, id).not.toMatch(SALES);
    }
    expect(cardMeaning("major-16-tower")!.upright.note).toBe("사고나 재난의 예언이 아니에요.");
    expect(cardMeaning("swords-04")!.upright.note).toBeUndefined();
    expect(cardMeaning("nope")).toBeNull();
  });
});
