// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asMember } from "@/lib/testing/account";
import { resetAccountForTests } from "@/lib/account/client";
import { SITE } from "@/lib/config";
import { TAROT_SAMPLE } from "@/lib/fixtures";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { CHAPTERS_KEY } from "@/lib/storage/chapters";
import { LocalChapter } from "./LocalChapter";

beforeEach(() => asMember());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/chapter/x" }));

/** The next step at the end of a finished reading (plan-reconciled §4.3): never gold, only where premium is visible. */

const OCT = Date.parse("2026-10-25T12:00:00+09:00"); // after everything went on sale (owner 2026-10-20)
const seed = (chapters: unknown[]) => localStorage.setItem(CHAPTERS_KEY, JSON.stringify({ v: 1, chapters }));
const TAROT = {
  id: "tarot0001", createdAt: OCT, chapterToken: "x", turns: [], followUpsLeft: 3, kind: "tarot", question: "q", conditions: [], note: "",
  cards: TAROT_SAMPLE.cards.map(({ position, cardId, orientation }) => ({ position, cardId, orientation })), reading: TAROT_SAMPLE.paid,
};
const SAJU = {
  id: "saju00001", createdAt: OCT, chapterToken: "x", turns: [], followUpsLeft: 3, kind: "saju",
  birth: { calendar: "solar", year: 1990, month: 1, day: 1, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "seoul" },
  title: "한겨울에 뜬 해", summary: "요약",
  reading: { sections: [{ heading: "타고난 바탕 · 태어난 계절이 나에게 주는 힘", body: "첫 절 본문" }], observation: { heading: "앞으로 몇 주 · 확인해 볼 신호", body: "신호" }, followUps: [] },
};

const section = (heading: string) => ({ heading, body: `${heading} 본문이에요.` });
const YEAR = {
  id: "year0001", createdAt: OCT, chapterToken: "t", turns: [], followUpsLeft: 3, kind: "newyear-2027", birth: SAJU.birth, title: "차근차근 쌓아 가는 해",
  reading: {
    title: "차근차근 쌓아 가는 해", overview: section("2027 정미년과 나의 명식"), luck: section("지금의 10년 속 2027년"),
    areas: { heading: "영역별로 보면", work: section("일"), money: section("돈"), relations: section("관계"), health: section("몸과 생활 리듬") },
    lucky: section("2027년을 가볍게 돕는 것"), months: [{ month: 1, heading: "1월 · 신축월", body: "1월 본문이에요." }],
    closing: section("한 해를 보내는 방법"), observation: section("첫 달에 확인해 볼 신호"), followUps: [],
  },
};
const MATCH = {
  id: "pair0001", createdAt: OCT, chapterToken: "t", turns: [], followUpsLeft: 3, kind: "match", relation: "friend", relationLabel: "친구",
  me: { birth: SAJU.birth },
  reading: {
    verdict: "결론", saju: { dayMasters: section("두 사람의 일간"), elements: section("오행"), pillars: section("두 일지"), luck: section("10년") },
    periods: ["2026년 10월~12월", "2027년 1월~3월", "2027년 4월~6월", "2027년 7월~9월"].map(section), together: section("서로에게 맞는 말과 행동"),
    avoid: section("서로 피하면 좋은 말과 행동"), action: section("오늘 해 볼 일"), observation: section("몇 주 안에 확인해 볼 신호"), followUps: [],
  },
};

function stub(visible: boolean | "fail", setOpen = false) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url !== "/api/premium/status") return new Response(null, { status: 404 });
    if (visible === "fail") throw new TypeError("offline");
    return Response.json({
      products: [
        { id: "tarot-deep", open: visible, visible, opensAt: null },
        { id: "match", open: visible, visible, opensAt: null },
        { id: "newyear-2027", open: visible === true, visible, opensAt: null },
      ],
      set: { open: setOpen, opensAt: null },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const next = () => screen.queryByRole("region", { name: "더 깊게 보고 싶다면" });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OCT);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetPremiumStatusForTests();
  resetAccountForTests();
  localStorage.clear();
});

describe("the next step at a reading's end", () => {
  for (const state of [false, "fail"] as const) {
    it(`adds nothing to a tarot or saju record while premium is ${state === false ? "off" : "unknown"}`, async () => {
      const fetchMock = stub(state);
      seed([TAROT, SAJU]);
      const tarot = render(<LocalChapter id="tarot0001" />);
      await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === "/api/premium/status")).toBe(true));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(next()).toBeNull();
      expect(tarot.container.querySelector('a[href^="/premium/"]')).toBeNull();
      cleanup();
      const saju = render(<LocalChapter id="saju00001" />);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(next()).toBeNull();
      expect(saju.container.querySelector('a[href^="/premium/"]')).toBeNull();
      expect(screen.getByRole("heading", { name: "카드로 이어서 보기" })).toBeTruthy();
    });
  }

  it("offers 켈틱 크로스 10장 after a tarot reading's follow-ups and rating, never gold", async () => {
    stub(true);
    seed([TAROT]);
    render(<LocalChapter id="tarot0001" />);
    const section = await screen.findByRole("region", { name: "더 깊게 보고 싶다면" });
    const [link] = within(section).getAllByRole("link");
    expect(link!.getAttribute("href")).toBe("/premium/deep-tarot");
    expect(link!.textContent).toContain("켈틱 크로스 10장");
    expect(link!.textContent).toContain("카드 10장");
    expect(document.getElementById("chapter-follow-up")!.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section.querySelector('[class*="primary"]')).toBeNull();
  });

  it("offers 프리미엄 궁합 first after a tarot reading about love, then 켈틱 크로스 10장, at their normal prices (sales 2026-11-10 item 2)", async () => {
    stub(true);
    seed([{ ...TAROT, question: "이번 달 그 사람과의 연애는 순탄할까?" }]);
    render(<LocalChapter id="tarot0001" />);
    const section = await screen.findByRole("region", { name: "더 깊게 보고 싶다면" });
    expect(within(section).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/premium/match", "/premium/deep-tarot"]);
    expect(section.textContent).toContain("7,900원");
    expect(section.textContent).not.toMatch(/지금만|오늘만|마감|할인/);
  });

  for (const [kind, other] of [["newyear-2027", "/premium/match"], ["match", "/premium/newyear-2027"]] as const) {
    it(`offers the other one after a ${kind} reading: ${other} (sales 2026-11-10 item 2)`, async () => {
      stub(true);
      seed([kind === "match" ? MATCH : YEAR]);
      render(<LocalChapter id={kind === "match" ? "pair0001" : "year0001"} />);
      const section = await screen.findByRole("region", { name: "이어서 보면 좋은 풀이" });
      expect(within(section).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([other]);
      expect(section.querySelector('[class*="primary"]')).toBeNull();
    });
  }

  it("offers 2027 신년운세 and 프리미엄 궁합 after a saju reading, both on sale now (owner 2026-10-20)", async () => {
    stub(true);
    seed([SAJU]);
    render(<LocalChapter id="saju00001" />);
    const next = await screen.findByRole("region", { name: "더 깊게 보고 싶다면" });
    expect(within(next).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/premium/newyear-2027", "/premium/match"]);
    expect(next.textContent).toContain("다른 사람과 함께");
  });

  it("adds the 2027 신년운세 + 프리미엄 궁합 set after a saju reading where the server sells it, and only there (owner 2026-11-10)", async () => {
    stub(true, true);
    seed([SAJU, YEAR, MATCH]);
    render(<LocalChapter id="saju00001" />);
    const section = await screen.findByRole("region", { name: "더 깊게 보고 싶다면" });
    const hrefs = within(section).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs.slice(0, 2)).toEqual(["/premium/newyear-2027", "/premium/match"]);
    // The free preview first; the set is paid for from there (2026-12-22).
    expect(hrefs[2]).toBe("/premium/newyear-2027/new?set=1");
    expect(section.textContent).toContain("3,900원 아껴요");
    cleanup();
    // After a 신년 or 궁합 record the set would buy that reading again: the other reading only.
    for (const id of ["year0001", "pair0001"]) {
      render(<LocalChapter id={id} />);
      const after = await screen.findByRole("region", { name: "이어서 보면 좋은 풀이" });
      expect(within(after).getAllByRole("link")).toHaveLength(1);
      cleanup();
    }
  });
});

/** 다음 고민 (spec 2026-11-26 worry catalog §7 as §12.5 narrowed it): one worry, only when a chosen situation says it. */
describe("다음 고민 at a tarot reading's end", () => {
  const nextWorry = () => screen.queryByRole("region", { name: "다음 고민" });

  it("follows 썸·고백 with 연락이 뜸함 to 답 없는 톡, 먼저 할까, above 더 깊게 보고 싶다면, never gold", async () => {
    stub(true);
    seed([{ ...TAROT, question: "이번 달 그 사람과 나 사이는 어떻게 될까?", conditions: [{ label: "관계", value: "연락이 뜸함" }] }]);
    render(<LocalChapter id="tarot0001" />);
    const deeper = await screen.findByRole("region", { name: "더 깊게 보고 싶다면" });
    const section = nextWorry()!;
    expect(within(section).getAllByRole("link").map((a) => [a.getAttribute("href"), a.textContent])).toEqual([["/w/no-reply", "답 없는 톡, 먼저 할까타로 3장 · 2,900원"]]);
    expect(section.compareDocumentPosition(deeper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section.querySelector('[class*="primary"]')).toBeNull();
  });

  it("follows 연락 with 헤어진 사이 to 다시 만나도 될까, whatever premium says", async () => {
    stub(false);
    seed([{ ...TAROT, question: "이번 주 그 사람에게 먼저 연락해도 될까?", conditions: [{ label: "관계", value: "헤어진 사이" }] }]);
    render(<LocalChapter id="tarot0001" />);
    await waitFor(() => expect(within(nextWorry()!).getByRole("link").getAttribute("href")).toBe("/w/again"));
  });

  // Spec 2026-11-26 worry catalog §8 (code review 2026-11-26 A3): off, a reading that would match ends as it did before.
  it("adds none while SITE.features.worries is off, even after a matching situation", async () => {
    const features = SITE.features as { worries: boolean };
    features.worries = false;
    try {
      stub(true);
      seed([{ ...TAROT, question: "이번 달 그 사람과 나 사이는 어떻게 될까?", conditions: [{ label: "관계", value: "연락이 뜸함" }] }]);
      render(<LocalChapter id="tarot0001" />);
      await screen.findByRole("region", { name: "더 깊게 보고 싶다면" });
      expect(nextWorry()).toBeNull();
      expect(document.querySelector('a[href^="/w/"]')).toBeNull();
    } finally {
      features.worries = true;
    }
  });

  it("adds none without a matching situation, after crisis words, or after a saju reading", async () => {
    stub(true);
    seed([
      { ...TAROT, conditions: [{ label: "관계", value: "자주 연락하거나 만남" }] },
      { ...TAROT, id: "tarot0002", conditions: [{ label: "관계", value: "연락이 뜸함" }], note: "그냥 죽고 싶어요" },
      SAJU,
    ]);
    for (const id of ["tarot0001", "tarot0002", "saju00001"]) {
      render(<LocalChapter id={id} />);
      await screen.findByRole("region", { name: "더 깊게 보고 싶다면" });
      expect(nextWorry(), id).toBeNull();
      cleanup();
    }
  });
});
