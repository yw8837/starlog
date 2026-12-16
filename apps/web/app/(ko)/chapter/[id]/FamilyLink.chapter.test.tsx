// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asMember } from "@/lib/testing/account";
import { resetAccountForTests } from "@/lib/account/client";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { CHAPTERS_KEY } from "@/lib/storage/chapters";

/** 가족·친구 것도 보기 at the end of the paid saju, 2027 신년운세 and 프리미엄 궁합 readings (family_cta_click mocked). */
const trackKo = vi.hoisted(() => vi.fn((_event: string, _params?: Record<string, unknown>) => true));
vi.mock("@/lib/analytics.ko", () => ({ trackKo, trackKoWhenReady: () => () => {}, resultEntry: () => "landing" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/chapter/x" }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; prefetch?: boolean; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/**
 * lib/freshStart.ts CHAPTER_FAMILY_LINK (false while the owner decides: submitting overwrites the device-saved profile),
 * read live through this mock so each describe below can set it.
 */
const gate = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/freshStart", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/freshStart")>();
  return {
    ...actual,
    get CHAPTER_FAMILY_LINK() {
      return gate.on;
    },
  };
});

const { LocalChapter } = await import("./LocalChapter");

const DAY_SALE = Date.parse("2026-12-16T12:00:00+09:00");
const seed = (chapters: unknown[]) => localStorage.setItem(CHAPTERS_KEY, JSON.stringify({ v: 1, chapters }));
const BIRTH = { calendar: "solar", year: 1990, month: 1, day: 1, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "seoul" };
const section = (heading: string) => ({ heading, body: `${heading} 본문이에요.` });
const SAJU = {
  id: "saju00001", createdAt: DAY_SALE, chapterToken: "x", turns: [], followUpsLeft: 3, kind: "saju", birth: BIRTH, title: "한겨울에 뜬 해", summary: "요약",
  reading: { sections: [{ heading: "타고난 바탕 · 태어난 계절이 나에게 주는 힘", body: "첫 절 본문" }], observation: { heading: "앞으로 몇 주 · 확인해 볼 신호", body: "신호" }, followUps: [] },
};
const YEAR = {
  id: "year0001", createdAt: DAY_SALE, chapterToken: "t", turns: [], followUpsLeft: 3, kind: "newyear-2027", birth: BIRTH, title: "차근차근 쌓아 가는 해",
  reading: {
    title: "차근차근 쌓아 가는 해", overview: section("2027 정미년과 나의 명식"), luck: section("지금의 10년 속 2027년"),
    areas: { heading: "영역별로 보면", work: section("일"), money: section("돈"), relations: section("관계"), health: section("몸과 생활 리듬") },
    lucky: section("2027년을 가볍게 돕는 것"), months: [{ month: 1, heading: "1월 · 신축월", body: "1월 본문이에요." }],
    closing: section("한 해를 보내는 방법"), observation: section("첫 달에 확인해 볼 신호"), followUps: [],
  },
};
const MATCH = {
  id: "pair0001", createdAt: DAY_SALE, chapterToken: "t", turns: [], followUpsLeft: 3, kind: "match", relation: "friend", relationLabel: "친구", me: { birth: BIRTH },
  reading: {
    verdict: "결론", saju: { dayMasters: section("두 사람의 일간"), elements: section("오행"), pillars: section("두 일지"), luck: section("10년") },
    periods: ["2026년 10월~12월", "2027년 1월~3월", "2027년 4월~6월", "2027년 7월~9월"].map(section), together: section("서로에게 맞는 말과 행동"),
    avoid: section("서로 피하면 좋은 말과 행동"), action: section("오늘 해 볼 일"), observation: section("몇 주 안에 확인해 볼 신호"), followUps: [],
  },
};

function premiumStatus(visible: boolean) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/premium/status"
        ? Response.json({ products: ["tarot-deep", "match", "newyear-2027"].map((id) => ({ id, open: visible, visible, opensAt: null })), set: { open: false } })
        : new Response(null, { status: 404 }),
    ),
  );
}

beforeEach(() => {
  asMember();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(DAY_SALE);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetPremiumStatusForTests();
  resetAccountForTests();
  localStorage.clear();
  trackKo.mockClear();
});

describe("가족·친구 것도 보기 at a paid reading's end, while CHAPTER_FAMILY_LINK is false", () => {
  it("is false as shipped", async () => {
    const actual = await vi.importActual<typeof import("@/lib/freshStart")>("@/lib/freshStart");
    expect(actual.CHAPTER_FAMILY_LINK).toBe(false);
  });

  it("is not shown after a saju, a 2027 신년운세 or a 프리미엄 궁합 reading, even with premium visible", async () => {
    gate.on = false;
    premiumStatus(true);
    seed([SAJU, YEAR, MATCH]);
    for (const id of ["saju00001", "year0001", "pair0001"]) {
      render(<LocalChapter id={id} />);
      await screen.findByRole("heading", { level: 1 });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(screen.queryByRole("link", { name: "가족·친구 것도 보기" }), id).toBeNull();
      cleanup();
    }
  });
});

describe("가족·친구 것도 보기 at a paid reading's end, with CHAPTER_FAMILY_LINK true", () => {
  beforeEach(() => {
    gate.on = true;
  });
  afterEach(() => {
    gate.on = false;
  });

  it("a saju reading: the saju start with empty fields (?fresh=1), family_cta_click saju, no claim that the birth is not saved (the form saves it)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_TOPICS", "on");
    premiumStatus(false);
    seed([SAJU]);
    const { container } = render(<LocalChapter id="saju00001" />);
    const link = await screen.findByRole("link", { name: "가족·친구 것도 보기" });
    expect(link.getAttribute("href")).toBe("/saju/start?new=1&fresh=1");
    expect(container.textContent).not.toContain("저장하지 않아요");
    fireEvent.click(link);
    expect(trackKo).toHaveBeenCalledWith("family_cta_click", { tool: "saju" });
  });

  it("with the topic step off: the birth input itself, with empty fields", async () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_TOPICS", "off");
    premiumStatus(false);
    seed([SAJU]);
    render(<LocalChapter id="saju00001" />);
    expect((await screen.findByRole("link", { name: "가족·친구 것도 보기" })).getAttribute("href")).toBe("/saju/new?new=1&fresh=1");
  });

  it("2027 신년운세 and 프리미엄 궁합: each product's own start with both births empty (?fresh=1), where it is an entry here; no claim that the birth is not saved", async () => {
    premiumStatus(true);
    seed([YEAR, MATCH]);
    render(<LocalChapter id="year0001" />);
    const year = await screen.findByRole("link", { name: "가족·친구 것도 보기" });
    expect(year.getAttribute("href")).toBe("/premium/newyear-2027/new?fresh=1");
    expect(document.body.textContent).not.toContain("저장하지 않아요");
    fireEvent.click(year);
    cleanup();
    render(<LocalChapter id="pair0001" />);
    const match = await screen.findByRole("link", { name: "가족·친구 것도 보기" });
    expect(match.getAttribute("href")).toBe("/premium/match/new?fresh=1");
    fireEvent.click(match);
    expect(trackKo.mock.calls.filter(([event]) => event === "family_cta_click")).toEqual([
      ["family_cta_click", { tool: "newyear_2027" }],
      ["family_cta_click", { tool: "match" }],
    ]);
  });

  it("no link to a premium start while premium is not visible here", async () => {
    premiumStatus(false);
    seed([YEAR]);
    render(<LocalChapter id="year0001" />);
    await screen.findByRole("heading", { level: 1 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("link", { name: "가족·친구 것도 보기" })).toBeNull();
  });
});
