// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import evidence from "@content/evidence.json";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DeepPage, { metadata as deepMeta } from "./deep-tarot/page";
import DeepSample, { metadata as deepSampleMeta } from "./deep-tarot/sample/page";
import MatchPage, { metadata as matchMeta } from "./match/page";
import MatchSample from "./match/sample/page";
import YearPage, { metadata as yearMeta } from "./newyear-2027/page";
import YearSample from "./newyear-2027/sample/page";
import { IN_APP_NOTICE } from "@/components/ui/InAppNotice";
import { refreshAccount } from "@/lib/account/client";
import { DECK_KEY } from "@/lib/deck";
import { MATCH_SECOND_SAMPLE, PREMIUM_SAMPLES } from "@/lib/premium/samples";

const gate = vi.hoisted(() => ({ visible: false, open: false, asked: [] as string[] }));
vi.mock("@/lib/premium/pageGate", () => ({
  premiumStateHere: async (id: string) => {
    gate.asked.push(id);
    return { visible: gate.visible, open: gate.open };
  },
}));
const notFound = vi.hoisted(() => vi.fn(() => {
  throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
}));
const redirect = vi.hoisted(() => vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT ${to}`);
}));
vi.mock("next/navigation", () => ({ notFound, redirect, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/premium" }));

const OCT = Date.parse("2026-10-20T12:00:00+09:00");
const NOV = Date.parse("2026-11-20T12:00:00+09:00");
const DEC = Date.parse("2026-12-22T12:00:00+09:00");
const BANS = /셀틱|celtic|베타|오픈 기념|claude|anthropic|gpt|opus|sonnet|정확|적중|맞혀|전통 비법|비법/i;

const PAGES = [
  { id: "tarot-deep", slug: "deep-tarot", Page: DeepPage, Sample: DeepSample, meta: deepMeta, entry: "켈틱 크로스 10장", price: "7,900원", action: "내 카드 10장 무료로 미리 보기", free: "열 장의 키워드와 '지금의 나' 풀이는 로그인하면 무료", start: "/tarot/new?new=1&spread=deep", guide: "/guide/celtic-cross-spread" },
  { id: "match", slug: "match", Page: MatchPage, Sample: MatchSample, meta: matchMeta, entry: "프리미엄 궁합", price: "7,900원", action: "우리 궁합 무료로 미리 보기", free: "두 사람의 사주 여덟 글자와 한눈에 보는 요약은 로그인하면 무료", start: "/premium/match/new", guide: "/guide/saju-compatibility" },
  { id: "newyear-2027", slug: "newyear-2027", Page: YearPage, Sample: YearSample, meta: yearMeta, entry: "2027 신년운세", price: "14,900원", action: "내 2027년 무료로 미리 보기", free: "제목과 한 해 요약은 로그인하면 무료", start: "/premium/newyear-2027/new", guide: "/guide/new-year-fortune" },
] as const;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOV);
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  notFound.mockClear();
  redirect.mockClear();
  gate.asked = [];
  gate.visible = false;
  gate.open = false;
});

const show = async (page: () => Promise<ReactElement>) => render(await page());

describe("the premium product pages (stage 3, plan-reconciled §4.6)", () => {
  it("says where the 궁합 partner's details go as it works (review 2026-10-17 #1)", async () => {
    gate.visible = true;
    const { container } = await show(MatchPage);
    expect(container.textContent).toContain("그 사람의 생년월일과 태어난 시는 스타로그 서버에 남기지 않아요");
    expect(container.textContent).toContain("30일이 지난 뒤 앱을 처음 열 때 지워요");
    expect(container.textContent).not.toContain("계정에는 관계와 부르는 말만");
  });

  it("send a shared record's link (?from=share) home instead of a 404 while premium is not visible here (review 2026-10-17 L5)", async () => {
    for (const { Page } of PAGES) {
      await expect(Page({ params: Promise.resolve({}), searchParams: Promise.resolve({ from: "share" }) })).rejects.toThrow("NEXT_REDIRECT /");
    }
    gate.visible = true;
    for (const { Page } of PAGES) render(await Page({ params: Promise.resolve({}), searchParams: Promise.resolve({ from: "share" }) }));
    expect(redirect).toHaveBeenCalledTimes(3);
  });

  it("are 404 with their samples while premium is not visible here (STARLOG_PREMIUM off)", async () => {
    for (const { Page, Sample, id } of PAGES) {
      await expect(Page()).rejects.toThrow("404");
      await expect(Sample()).rejects.toThrow("404");
      expect(gate.asked.slice(-2)).toEqual([id, id]);
    }
  });

  for (const { id, slug, Page, meta, entry, price, action, free, start, guide } of PAGES) {
    it(`${entry}: name, price, how it reads, a sample excerpt and its full sample, the guide, its questions and the refund summary`, async () => {
      gate.visible = true;
      gate.open = true;
      const { container } = await show(Page);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(entry);
      expect(container.textContent).toContain(price);
      const how = screen.getByRole("region", { name: "이렇게 읽어요" });
      expect(within(how).getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
      expect(container.textContent).toContain("이어서 물어보기 3번");
      expect(container.textContent!.split("이 기기와 계정에 보관")).toHaveLength(2);
      // every product shows its approved sample (the 궁합's real ones from 2026-10-20)
      expect(screen.getByRole("region", { name: "샘플로 미리 보기" }).textContent).toContain("가상의 입력으로 만든 샘플이에요");
      expect(screen.getByRole("link", { name: /샘플 전체 보기/ }).getAttribute("href")).toBe(`/premium/${slug}/sample`);
      expect(container.querySelector(`a[href="${guide}"]`)).not.toBeNull();
      expect(container.querySelectorAll("details")).toHaveLength(id === "newyear-2027" ? 6 : 3);
      expect(screen.getByRole("region", { name: "결제와 환불" }).querySelector('a[href="/refund"]')).not.toBeNull();
      expect(screen.getByRole("region", { name: "결제와 환불" }).textContent).toContain("토스페이먼츠에서 한 번만 결제하고, 자동으로 다시 결제되지 않아요.");
      // One gold primary: the free preview at the top; the repeat further down is a secondary. Both say it is free, and
      // the line right under each says what is free and what is paid (review 2026-12-22).
      const starts = screen.getAllByRole("link", { name: action });
      expect(starts.map((a) => a.getAttribute("href"))).toEqual([start, start]);
      expect(starts.map((a) => a.nextElementSibling?.textContent)).toEqual(Array(2).fill(`${free} · 전체 풀이 ${price} · 자동결제 없음`));
      expect(screen.queryByRole("link", { name: /시작하기/ })).toBeNull();
      expect(container.querySelectorAll('a[class*="primary"]')).toHaveLength(1);
      expect(container.textContent).not.toMatch(BANS);
      // No Product markup (SEO audit 2026-10-27): a reading has no product image to give it; name and price are on the page.
      expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
      expect(container.textContent).toContain(price);
      expect(meta.alternates?.canonical).toBe(`/premium/${slug}`);
      expect(String(meta.description).length).toBeLessThanOrEqual(155);
      expect(String(meta.description)).toContain(price);
      expect(id).toBeTruthy();
    });
  }

  it("프리미엄 궁합 reads the two people's saju only (owner 2026-10-17): its description, method, steps and questions name no card or 타로, and say the year ahead", async () => {
    gate.visible = true;
    gate.open = true;
    const { container } = await show(MatchPage);
    const how = screen.getByRole("region", { name: "이렇게 읽어요" }).textContent ?? "";
    expect(how).toContain("앞으로 1년");
    expect(how).toContain("서로에게 맞는 말과 행동");
    expect(how).toContain("'사주로 본 두 사람'과 '앞으로 1년과 서로 대하는 법'");
    // the product's own page (the site footer says 카드와 사주 for the whole site)
    expect(container.querySelector("article")!.textContent?.match(/.{0,30}(카드|(?<!스)타로).{0,30}/g) ?? []).toEqual([]);
    expect(String(matchMeta.description)).not.toMatch(/카드|타로/);
    expect(String(matchMeta.description)).toContain("앞으로 1년");
    // plain words: "두 사람의 결과" read as a result (review 2026-10-20 LOW)
    expect(String(matchMeta.description)).toContain("두 사람의 관계와 앞으로 1년");
    expect(String(matchMeta.description)).not.toContain("결과");
  });

  it("2027 신년운세 on sale now (owner 2026-10-20): the free preview, no opening date, in stock, sold until 2027-11-30", async () => {
    vi.setSystemTime(OCT);
    gate.visible = true;
    gate.open = true;
    const { container } = await show(YearPage);
    expect(screen.getAllByRole("link", { name: "내 2027년 무료로 미리 보기" }).length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/열려요|오픈 예정|2026년 11월 15일/);
    expect(container.textContent).toContain("2027년 11월 30일까지 열 수 있어요");
  });

  it("2027 신년운세 says what it holds beside the price and shows the sample before how it is read (2026-12-21); the others keep their order", async () => {
    gate.visible = true;
    gate.open = true;
    for (const { id, Page, action } of PAGES) {
      const { container } = await show(Page);
      const text = container.textContent ?? "";
      const [holds, start, how, sample] = ["자 이상", action, "이렇게 읽어요", "샘플로 미리 보기"].map((words) => text.indexOf(words)) as [number, number, number, number];
      if (id === "newyear-2027") {
        expect(text).toContain("1~12월 달마다 · 4,200자 이상");
        expect([holds < text.indexOf("14,900원"), text.indexOf("14,900원") < start, start < sample, sample < how]).toEqual([true, true, true, true]);
      } else expect([start < how, how < holds, holds < sample]).toEqual([true, true, true]);
      cleanup();
    }
  });

  it("2027 신년운세 answers how it differs from a free one and how it is written first (2026-12-22)", async () => {
    gate.visible = true;
    gate.open = true;
    const { container } = await show(YearPage);
    const [free, made, when, chatbot] = [...container.querySelectorAll("details")].map((d) => d.textContent ?? "") as [string, string, string, string];
    expect(free).toContain("띠별 무료 운세와 무엇이 달라요?");
    expect(free).toContain("1월부터 12월까지 달마다");
    expect(free).toContain("이어서 물어보기로 3번");
    expect(free).toContain("로그인하면 2027년의 제목과 한 해 요약을 먼저 무료로");
    expect(made).toContain("풀이는 어떻게 만들어져요?");
    expect(made).toContain("AI가 풀이를 써요");
    expect(made).toContain("자동 검사로 걸러요");
    expect(when).toContain("언제 볼 수 있어요?");
    // 2026-12-24: why pay when a free chatbot answers; no claim to be more accurate
    expect(chatbot).toContain("무료 챗봇에 물어봐도 되는데, 왜 여기서 봐요?");
    expect(chatbot).toContain("다시 열어도 같은 글이에요");
    expect(chatbot).toContain("비교한 적이 없어요");
  });

  it("2027 신년운세 names the set under its second button only while the set is sold, against its two real prices, through the free preview (2026-12-22)", async () => {
    vi.stubEnv("STARLOG_PREMIUM", "on");
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    gate.visible = true;
    gate.open = true;
    const line = () => screen.queryByRole("link", { name: /세트/ });
    vi.setSystemTime(DEC);
    const { container } = await show(YearPage);
    expect(line()!.getAttribute("href")).toBe("/premium/newyear-2027/new?set=1");
    expect(line()!.textContent).toContain("세트 18,900원(따로 22,800원)");
    expect(screen.getAllByRole("link", { name: "내 2027년 무료로 미리 보기" })[1]!.compareDocumentPosition(line()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll('a[class*="primary"]')).toHaveLength(1);
    cleanup();
    // the other products never name it
    for (const Page of [DeepPage, MatchPage]) {
      await show(Page);
      expect(line()).toBeNull();
      cleanup();
    }
    // before its opening moment
    vi.setSystemTime(NOV);
    await show(YearPage);
    expect(line()).toBeNull();
    cleanup();
    // sales closed, or a device that cannot start 신년운세
    vi.setSystemTime(DEC);
    vi.stubEnv("STARLOG_PAYMENTS", "paused");
    await show(YearPage);
    expect(line()).toBeNull();
    cleanup();
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    gate.open = false;
    await show(YearPage);
    expect(line()).toBeNull();
  });

  it("an undated product this device cannot start says 준비 중이에요, no button", async () => {
    gate.visible = true;
    gate.open = false;
    await show(MatchPage);
    expect(screen.getAllByText("준비 중이에요").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: /시작하기|미리 보기/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/자동결제/);
  });

  it("2027 신년운세 says its excerpt is from the 2027 reading and explains its one saju word under it (2026-12-22)", async () => {
    gate.visible = true;
    gate.open = true;
    await show(YearPage);
    const sample = screen.getByRole("region", { name: "샘플로 미리 보기" });
    expect(within(sample).getByRole("heading", { level: 3 }).textContent).toBe("2027년 풀이 중 · 관계");
    expect(sample.textContent).toContain("‘상관’은 속마음을 말과 표현으로 꺼내는 힘을 뜻하는 사주 말이에요.");
  });

  it("the 궁합 and 2027 신년운세 pages say 여덟 글자 where 명식 comes first (2026-12-22)", async () => {
    gate.visible = true;
    gate.open = true;
    for (const Page of [MatchPage, YearPage]) {
      const { container } = await show(Page);
      const text = container.textContent ?? "";
      expect(text.slice(0, text.indexOf("명식") + 3)).toMatch(/사주 여덟 글자\(명식\)$/);
      cleanup();
    }
  });

  it("2027 신년운세 names what it holds item by item, a month's share of its price and that the birth time may be unknown (실행안 D7)", async () => {
    gate.visible = true;
    gate.open = true;
    const { container } = await show(YearPage);
    const holds = screen.getByRole("list", { name: "한 번 결제하면 담기는 것" });
    // the reading's own parts (NewYearArticle: the year, the four areas, twelve months) and its follow-ups (products.ts)
    expect([...holds.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["한 해 큰 흐름 · 일·돈·관계·몸과 생활 · 1~12월 달마다 · 4,200자 이상", "읽고 나서 이어서 물어보기 3번", "이 기기와 계정에 보관"]);
    const text = container.textContent ?? "";
    // 14,900 ÷ 12 = 1,241.7: about 1,240원 a month, a share of the one price, never a cut one
    const month = screen.getByText("열두 달 풀이 · 한 달에 약 1,240원");
    expect(month.className).toMatch(/note/);
    expect(text).not.toMatch(/할인|정가|특가/);
    // the form takes 몰라요 for the hour (SajuFields), and the sample itself was read without one
    expect(text).toContain("태어난 시간을 몰라도 돼요 · 모르면 시주 없이 여섯 글자로 읽어요");
    const at = (words: string) => text.indexOf(words);
    expect([at("14,900원") < at("한 달에 약"), at("한 달에 약") < at("내 2027년 무료로 미리 보기"), at("태어난 시간을 몰라도") < at("샘플로 미리 보기")]).toEqual([true, true, true]);
    cleanup();
    // not under 준비 중이에요: the form cannot be opened then
    gate.open = false;
    expect((await show(YearPage)).container.textContent).not.toContain("태어난 시간을 몰라도");
    cleanup();
    gate.open = true;
    for (const Page of [DeepPage, MatchPage]) {
      const other = await show(Page);
      expect(other.container.textContent).not.toMatch(/한 달에 약|태어난 시간을 몰라도|읽고 나서/);
      cleanup();
    }
  });

  it("2027 신년운세 says right under its price how the chart is made, with the evidence page's own numbers and a link to them (실행안 D2)", async () => {
    gate.visible = true;
    gate.open = true;
    const { container } = await show(YearPage);
    const fact = (id: string) => evidence.find((f) => f.id === id)!;
    // the numbers /evidence shows: 192 solar terms all within a minute, 14,539 birth inputs
    expect(fact("saju-kasi-solar-terms").valueKo).toBe("192개");
    expect(fact("saju-kasi-solar-terms").detailKo).toContain("2021~2028년 24절기 시각 192개");
    expect(fact("saju-kasi-solar-terms").detailKo).toContain("192개 모두 1분 이내로 맞았고");
    expect(fact("saju-wide-sweep").valueKo).toBe("14,539건");
    const trust = screen.getByText(/계산으로 세워요/);
    expect(trust.textContent!.replace("\u00a0", " ")).toBe("사주 여덟 글자(명식)는 계산으로 세워요 · 천문연 2021~2028년 절기 시각 192개와 1분 안에서 일치 · 출생 정보 14,539건으로 교차검증 · 근거 보기 →");
    expect(within(trust).getByRole("link", { name: "근거 보기 →" }).getAttribute("href")).toBe("/evidence#saju");
    const text = container.textContent ?? "";
    expect(text.indexOf("14,900원") < text.indexOf("계산으로 세워요") && text.indexOf("계산으로 세워요") < text.indexOf("내 2027년 무료로 미리 보기")).toBe(true);
    expect(text).not.toMatch(BANS);
    cleanup();
    for (const Page of [DeepPage, MatchPage]) {
      const other = await show(Page);
      expect(other.container.textContent).not.toContain("계산으로 세워요");
      cleanup();
    }
  });

  it("2027 신년운세 puts the 앱 안 브라우저 notice first in Threads, nowhere in a phone's own browser (실행안 D1)", async () => {
    gate.visible = true;
    gate.open = true;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ payments: true, login: true, owner: false, user: null })));
    await refreshAccount();
    try {
      vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Barcelona 350.0" });
      await show(YearPage);
      const notice = await screen.findByText(IN_APP_NOTICE);
      expect(notice.compareDocumentPosition(screen.getByRole("heading", { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      cleanup();
      vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" });
      await show(YearPage);
      await act(async () => {});
      expect(screen.queryByText(IN_APP_NOTICE)).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("the premium sample pages", () => {
  it("are never indexed, say the sample is made from a made-up input, and show the whole reading", async () => {
    gate.visible = true;
    expect(deepSampleMeta.robots).toMatchObject({ index: false, follow: true });
    for (const { Sample, entry } of PAGES) {
      const { container } = await show(Sample);
      expect(container.textContent).toContain("가상의 입력으로 만든 샘플이에요");
      expect(container.textContent).toContain(entry);
      expect(container.querySelectorAll("h2").length).toBeGreaterThan(5);
      expect(container.textContent).not.toMatch(BANS);
      cleanup();
    }
  });

  it("end with the next step while this device may start it: what is free with a login, the start and the price (2026-12-22)", async () => {
    gate.visible = true;
    gate.open = true;
    const NEXT = {
      "tarot-deep": { title: "이번엔 내 고민을 펼쳐 볼 차례예요", free: "열 장의 키워드와 '지금의 나' 풀이를 무료로 먼저 봐요", action: "내 카드 10장 무료로 미리 보기" },
      match: { title: "이번엔 우리 두 사람을 볼 차례예요", free: "두 사람의 사주 여덟 글자(명식)와 한눈에 보는 요약을 무료로 먼저 봐요", action: "우리 궁합 무료로 미리 보기" },
      "newyear-2027": { title: "이번엔 내 2027년을 볼 차례예요", free: "2027년의 제목과 한 해 요약을 무료로 먼저 봐요", action: "내 2027년 무료로 미리 보기" },
    };
    for (const { id, Sample, start, price } of PAGES) {
      const { container } = await show(Sample);
      const next = screen.getByRole("region", { name: NEXT[id].title });
      expect(next.textContent).toContain("로그인하면");
      expect(next.textContent).toContain(NEXT[id].free);
      expect(next.textContent).toContain(`전체 풀이 ${price} · 자동결제 없음`);
      expect(within(next).getByRole("link", { name: NEXT[id].action }).getAttribute("href")).toBe(start);
      // the last thing in the sample, and its one gold button
      expect(container.querySelector("article")!.textContent!.endsWith(next.textContent!)).toBe(true);
      expect(container.querySelectorAll('a[class*="primary"]')).toHaveLength(1);
      expect(container.textContent).not.toMatch(BANS);
      cleanup();
    }
  });

  it("offer nothing at their end while this device cannot start the product", async () => {
    gate.visible = true;
    gate.open = false;
    for (const { Sample, start } of PAGES) {
      const { container } = await show(Sample);
      expect(container.querySelector(`a[href="${start}"]`)).toBeNull();
      expect(container.textContent).not.toMatch(/차례예요|자동결제|미리 보기/);
      cleanup();
    }
  });

  it("show the 궁합's second sample after the first: the other person's time unknown (owner 2026-10-17), with no card", async () => {
    gate.visible = true;
    const { container } = render(await MatchSample());
    const text = container.textContent ?? "";
    expect(MATCH_SECOND_SAMPLE.placeholder).toBeUndefined();
    expect(container.querySelectorAll("img[src*='/cards/']")).toHaveLength(0);
    expect(screen.getAllByRole("heading", { name: "앞으로 1년과 서로 대하는 법" })).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "상대가 태어난 시를 몰라도" })).toBeTruthy();
    expect(text.indexOf("두 사람 모두 태어난 시를 알아요")).toBeLessThan(text.indexOf("상대가 태어난 시를 몰라요"));
    expect(text.split("가상의 입력으로 만든 샘플이에요")).toHaveLength(3);
  });

  it("show each sample's cards in the deck it records (the one its text describes), whatever this visitor chose", async () => {
    gate.visible = true;
    // the 궁합's read no cards (saju only, owner 2026-10-17)
    const pages = [{ Sample: DeepSample, samples: [PREMIUM_SAMPLES["tarot-deep"]] }];
    try {
      for (const { Sample, samples } of pages) {
        for (const sample of samples) {
          // The visitor chose the other deck: the sample still shows its own.
          localStorage.setItem(DECK_KEY, JSON.stringify({ front: sample.deck === "starlog" ? "rws1909" : "starlog", back: "constellation" }));
          const { container } = await show(Sample);
          const faces = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src") ?? "").filter((src) => sample.cards.some((c) => src.includes(c.cardId)));
          expect(faces.length).toBeGreaterThan(0);
          for (const src of faces) expect([sample.deck, src.startsWith("/cards/starlog/")]).toEqual([sample.deck, sample.deck === "starlog"]);
          cleanup();
        }
      }
    } finally {
      localStorage.removeItem(DECK_KEY);
    }
  });

  it("2027 신년운세's sample opens with what it holds, each a jump to a part it really has, then one plain sentence before the reading (실행안 D5)", async () => {
    gate.visible = true;
    gate.open = true;
    const { container } = await show(YearSample);
    const holds = screen.getByRole("navigation", { name: "이 샘플에 담긴 것" });
    const links = within(holds).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["한 해 큰 흐름", "지금의 10년", "일·돈·관계·몸과 생활", "가볍게 돕는 것", "1~12월 달마다", "한 해를 보내는 방법"]);
    const reading = PREMIUM_SAMPLES["newyear-2027"].reading;
    const headings = [reading.overview.heading, reading.luck.heading, reading.areas.heading, reading.lucky.heading, reading.months[0]!.heading, reading.closing.heading];
    links.forEach((a, i) => {
      const place = container.querySelector(`[id="${a.getAttribute("href")!.slice(1)}"]`);
      expect(place, a.textContent!).not.toBeNull();
      expect(place!.querySelector("h2")!.textContent).toBe(headings[i]);
    });
    // the plain sentence: what the sample's own overview says, then that the terms follow
    const lead = screen.getByText(/^이 사람에게 2027년은/);
    expect(lead.textContent).toBe("이 사람에게 2027년은 속으로만 굴리던 생각을 말과 손으로 꺼내고 싶어지는 해로 읽혀요. 아래는 그 이유를 사주 용어와 함께 풀어 쓴 거예요.");
    for (const words of ["속으로만 굴리던 생각을 꺼내 놓고 싶어진", "말, 표현, 손으로 만들어 내는 일에 힘이 쏠리기 쉬워요"]) expect(reading.overview.body).toContain(words);
    const first = screen.getByRole("heading", { level: 2, name: reading.overview.heading });
    expect(holds.compareDocumentPosition(lead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lead.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.textContent).not.toMatch(BANS);
    cleanup();
    for (const Sample of [DeepSample, MatchSample]) {
      await show(Sample);
      expect(screen.queryByRole("navigation", { name: "이 샘플에 담긴 것" })).toBeNull();
      expect(screen.queryByText(/^이 사람에게 2027년은/)).toBeNull();
      cleanup();
    }
  });

  it("2027 신년운세's sample pins its start to the screen's bottom once past the first screen, and hides it while the end's own button shows (실행안 D5)", async () => {
    gate.visible = true;
    gate.open = true;
    const scrollTo = (y: number) =>
      act(async () => {
        Object.defineProperty(window, "scrollY", { configurable: true, value: y });
        window.dispatchEvent(new Event("scroll"));
      });
    const height = window.innerHeight;
    try {
      const { container } = await show(YearSample);
      const next = screen.getByRole("region", { name: "이번엔 내 2027년을 볼 차례예요" });
      // room above the end's box for the pinned button's height
      expect(next.className).toMatch(/nextPinned/);
      let endTop = height * 10;
      next.getBoundingClientRect = () => ({ top: endTop }) as DOMRect;
      const pinned = () => screen.queryByRole("complementary", { name: "내 2027년 무료로 미리 보기" });
      // the first screen: nothing pinned
      await scrollTo(0);
      expect(pinned()).toBeNull();
      // past it: the same start as the end's button, outside the article (which still ends with that box)
      await scrollTo(height + 1);
      const bar = pinned()!;
      expect(within(bar).getByRole("link", { name: "내 2027년 무료로 미리 보기" }).getAttribute("href")).toBe("/premium/newyear-2027/new");
      expect(container.querySelector("article")!.contains(bar)).toBe(false);
      // the end's own button on screen: the pinned one goes
      endTop = height - 100;
      await scrollTo(height * 9);
      expect(pinned()).toBeNull();
      cleanup();
      // while it cannot be started here, nothing is pinned
      gate.open = false;
      await show(YearSample);
      await scrollTo(height + 1);
      expect(pinned()).toBeNull();
    } finally {
      Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
    }
  });
});
