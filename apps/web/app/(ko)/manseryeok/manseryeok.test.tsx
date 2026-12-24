// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chartFor } from "@/components/saju/useSajuChart";
import { IN_APP_NOTICE } from "@/components/ui/InAppNotice";
import { refreshAccount } from "@/lib/account/client";
import { inScope } from "@/lib/i18n/scope";
import { llmsTxt } from "@/lib/llms";
import { won } from "@/lib/config";
import { PREMIUM } from "@/lib/premium/products";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { SAJU_CONTEXT_KEY, SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { sitemapEntriesFor } from "@/lib/seo";
import { assertVoice } from "@/lib/voice/banned";
import { ManseryeokView } from "./ManseryeokView";
import ManseryeokPage, { metadata } from "./page";

/** /manseryeok: the free 만세력, computed in the browser. Nothing is saved until the visitor goes on to a reading. */

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/manseryeok" }));

const SAVED: SajuForm = { ...DEFAULT_SAJU_FORM, year: 1985, month: 6, day: 1, gender: "male" };
const CONSENT = "출생 정보를 만세력 계산에 쓰는 데 동의해요";

let requests: string[] = [];
/** GET /api/premium/status's 2027 신년운세; null: could not be read. */
let newyear: { visible: boolean; open: boolean } | null = null;
beforeEach(() => {
  requests = [];
  newyear = null;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    requests.push(String(input));
    if (newyear && String(input) === "/api/premium/status") return Response.json({ products: [{ id: "newyear-2027", ...newyear, opensAt: null }] });
    return new Response("{}", { status: 404 });
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  router.push.mockReset();
  resetPremiumStatusForTests();
  vi.unstubAllGlobals();
});

const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** 1990-02-01, hour unknown: before 입춘, so the year pillar is still 己巳. */
function fill() {
  pick("태어난 연도", "1990");
  pick("태어난 월", "2");
  pick("태어난 일", "1");
  fireEvent.click(within(screen.getByRole("group", { name: "태어난 시를 아는지" })).getByText("몰라요"));
  fireEvent.click(screen.getByText("여성"));
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: "만세력 보기" }));

describe("ManseryeokView", () => {
  it("asks for its own consent, then shows the chart; nothing is saved, sent or put in the address", async () => {
    render(<ManseryeokView />);
    fill();
    submit();
    expect(screen.getByRole("alert").textContent).toContain("먼저 동의해 주세요");
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();

    await waitFor(() => expect(screen.getByRole("table", { name: /지장간/ })).toBeTruthy());
    const text = document.body.textContent ?? "";
    // 정축월, 정유일, 기사년
    for (const glyph of ["己", "巳", "丁", "丑", "酉"]) expect(text).toContain(glyph);
    expect(text).toContain("1990년 2월 1일");
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBeNull();
    expect(requests.join(" ")).not.toContain("1990");
    expect(window.location.href).not.toContain("1990");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("saves the birth only when the visitor goes on to the reading", async () => {
    render(<ManseryeokView />);
    fill();
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();
    fireEvent.click(await screen.findByRole("button", { name: /이 생일로 사주 풀이 보기/ }));
    expect(JSON.parse(localStorage.getItem(SAJU_PROFILE_KEY)!)).toMatchObject({ year: 1990, month: 2, day: 1 });
    expect(router.push).toHaveBeenCalledWith("/saju/chart");
  });

  it("starts from a saved birth, and says so before another one replaces it", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(SAVED));
    render(<ManseryeokView />);
    await waitFor(() => expect((screen.getByLabelText("태어난 연도") as HTMLSelectElement).value).toBe("1985"));
    pick("태어난 연도", "1990");
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();
    expect(await screen.findByText(/저장된 생일이 이 생일로 바뀌어요/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(SAJU_PROFILE_KEY)!)).toMatchObject({ year: 1985 });
    // the pressed button is gone: focus is on the result, then on the fields again
    await waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe("만세력 결과"));
    // another birth: the fields come back empty, the chart goes
    fireEvent.click(screen.getByRole("button", { name: "다른 생일로 보기" }));
    expect((screen.getByLabelText("태어난 연도") as HTMLSelectElement).value).toBe("");
    expect(screen.queryByRole("table")).toBeNull();
    await waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe("생일 넣기"));
  });

  it("another person's birth goes on without the 요즘 상황 picked for the saved one, and says a login sends the birth", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(SAVED));
    localStorage.setItem(SAJU_CONTEXT_KEY, JSON.stringify({ loveStatus: "married", savedAt: Date.now() }));
    render(<ManseryeokView />);
    await waitFor(() => expect((screen.getByLabelText("태어난 연도") as HTMLSelectElement).value).toBe("1985"));
    pick("태어난 연도", "1990");
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();
    expect(await screen.findByText(/로그인했다면 .*출생 정보를 바로 서버로 보내요/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /이 생일로 사주 풀이 보기/ }));
    expect(localStorage.getItem(SAJU_CONTEXT_KEY) ?? "").not.toContain("married");
  });

  it("a 요즘 상황 left without a saved birth does not follow the new birth either", async () => {
    localStorage.setItem(SAJU_CONTEXT_KEY, JSON.stringify({ loveStatus: "married", savedAt: Date.now() }));
    render(<ManseryeokView />);
    await waitFor(() => expect((screen.getByLabelText("태어난 연도") as HTMLSelectElement).disabled).toBe(false));
    pick("태어난 연도", "1990");
    pick("태어난 월", "5");
    pick("태어난 일", "15");
    fireEvent.click(screen.getByText("여성"));
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();
    fireEvent.click(await screen.findByRole("button", { name: /이 생일로 사주 풀이 보기/ }));
    expect(localStorage.getItem(SAJU_CONTEXT_KEY) ?? "").not.toContain("married");
  });

  it("where 2027 신년운세 is on sale: its free preview is the first button, saving the birth and dropping the chips as the saju one does", async () => {
    newyear = { visible: true, open: true };
    localStorage.setItem(SAJU_CONTEXT_KEY, JSON.stringify({ loveStatus: "married", savedAt: Date.now() }));
    render(<ManseryeokView />);
    fill();
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();
    const year = await screen.findByRole("button", { name: /이 생일로 2027년 무료 미리 보기/ });
    const view = screen.getByRole("group", { name: "만세력 결과" });
    expect(within(view).getAllByRole("button").map((b) => b.textContent).slice(-4)).toEqual(["이 생일로 2027년 무료 미리 보기→", "이 생일로 사주 풀이 보기→", "다른 생일로 보기", "무료 만세력 공유하기"]);
    expect(within(view).getAllByRole("button").filter((b) => /(^|_|\s)primary(_|\s|$)/.test(b.className))).toEqual([year]);
    // the hour is unknown here: the offer and its lines are the same
    const price = screen.getByText(`제목과 한 해 요약은 로그인하면 무료, 전체 풀이는 ${won(PREMIUM["newyear-2027"].krw)}이에요.`);
    // the saving is said once above both buttons, then each button says when the birth goes to the server
    const stores = screen.getByText("아래 풀이 버튼을 누르면 이 생일을 이 기기에 저장해요.");
    const yearNote = screen.getByText("출생 정보는 다음 화면에서 ‘2027년 미리 보기’를 누를 때 서버로 보내요.");
    const sajuNote = screen.getByText("로그인했다면 맛보기 풀이를 쓰려고 출생 정보를 바로 서버로 보내요.");
    const order = [stores, year, price, yearNote, screen.getByRole("button", { name: /이 생일로 사주 풀이 보기/ }), sajuNote];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const line of [stores, year, price, yearNote, sajuNote]) assertVoice(line.textContent ?? "", { loginProviders: true });
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBeNull();
    fireEvent.click(year);
    expect(JSON.parse(localStorage.getItem(SAJU_PROFILE_KEY)!)).toMatchObject({ year: 1990, month: 2, day: 1, timeKnown: false });
    expect(localStorage.getItem(SAJU_CONTEXT_KEY) ?? "").not.toContain("married");
    expect(router.push.mock.calls).toEqual([["/premium/newyear-2027/new"]]);
    expect(requests.join(" ")).not.toContain("1990");
  });

  for (const [label, status] of [["not on sale", { visible: true, open: false }], ["not visible here", { visible: false, open: false }], ["unknown", null]] as const) {
    it(`offers no 2027 신년운세 while it is ${label}: the saju reading stays the first button, with its own line`, async () => {
      newyear = status;
      render(<ManseryeokView />);
      fill();
      fireEvent.click(screen.getByLabelText(CONSENT));
      submit();
      const saju = await screen.findByRole("button", { name: /이 생일로 사주 풀이 보기/ });
      await waitFor(() => expect(requests).toContain("/api/premium/status"));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(saju.className).toMatch(/primary/);
      expect(document.querySelector("[aria-label='만세력 결과']")!.textContent).not.toMatch(/2027년 (무료 )?미리 보기|14,900원/);
      expect(screen.getByText("누르면 이 생일을 이 기기에 저장해요. 로그인했다면 맛보기 풀이를 쓰려고 출생 정보를 바로 서버로 보내요.")).toBeTruthy();
    });
  }

  /** 1990-02-01's result, on a phone (`share`) or a browser with only a clipboard. */
  async function result(extra: Partial<Navigator>) {
    vi.stubGlobal("navigator", { ...navigator, share: undefined, canShare: undefined, ...extra });
    render(<ManseryeokView />);
    expect(screen.queryByRole("button", { name: "무료 만세력 공유하기" })).toBeNull();
    fill();
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();
    return screen.findByRole("button", { name: "무료 만세력 공유하기" });
  }
  const PAGE_URL = "https://starlog.yeolmaeapps.kr/manseryeok";

  it("the result's 공유하기 hands the phone's share sheet the tool's own page and no birth (실행안 D4)", async () => {
    const share = vi.fn(async (_: ShareData) => {});
    const button = await result({ share: share as Navigator["share"] });
    // a small secondary, never the screen's gold button
    expect(button.className).toMatch(/secondary/);
    expect(button.className).not.toMatch(/primary|block/);
    fireEvent.click(button);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0]![0]).toEqual({ title: "스타로그", text: "무료 만세력 · 내 사주 여덟 글자 보기", url: PAGE_URL });
    expect(screen.getByText("공유 링크에는 생일이 들어가지 않아요.")).toBeTruthy();
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBeNull();
  });

  it("without a share sheet the result's 공유하기 copies that same address (실행안 D4)", async () => {
    const writeText = vi.fn(async () => {});
    const button = await result({ clipboard: { writeText } as unknown as Clipboard });
    fireEvent.click(button);
    expect(await screen.findByText("링크를 복사했어요")).toBeTruthy();
    expect(writeText.mock.calls).toEqual([[PAGE_URL]]);
  });

  it("the server's HTML takes no pick before the saved birth is read, so none is lost", () => {
    const html = renderToStaticMarkup(<ManseryeokView />);
    expect(html).toMatch(/<select[^>]*aria-label="태어난 연도"[^>]*disabled=""/);
  });

  it("the 지장간 table is the engine's own, 본기 marked, with the unknown hour left out", async () => {
    render(<ManseryeokView />);
    fill();
    fireEvent.click(screen.getByLabelText(CONSENT));
    submit();
    const table = await screen.findByRole("table", { name: /지장간/ });
    const result = chartFor({ ...DEFAULT_SAJU_FORM, year: 1990, month: 2, day: 1, gender: "female" });
    if (!("chart" in result)) throw new Error("no chart");
    const { year, month, day } = result.chart.pillars;
    for (const h of [...year.hidden, ...month.hidden, ...day.hidden]) expect(table.textContent).toContain(h.stem);
    expect(within(table).getAllByText("본기").length).toBe(3);
    expect(within(table).getByText("모름")).toBeTruthy();
  });
});

describe("/manseryeok page", () => {
  it("serves the explanation, the calculation rules and the questions in the HTML", () => {
    const html = renderToStaticMarkup(<ManseryeokPage />);
    for (const words of ["무료 만세력", "입춘", "서머타임", "경도", "지장간", "태어난 시를 몰라도"]) expect(html, words).toContain(words);
    expect(html).toContain('id="manseryeok-guide"');
    expect(metadata.alternates?.canonical).toBe("/manseryeok");
  });

  it("opens with the 앱 안 브라우저 notice in Instagram, not in KakaoTalk (실행안 D1)", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ payments: true, login: true, owner: false, user: null }));
    await refreshAccount();
    const agent = (userAgent: string) => vi.stubGlobal("navigator", { ...navigator, userAgent });
    expect(renderToStaticMarkup(<ManseryeokPage />)).not.toContain("주소 복사");
    agent("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0");
    render(<ManseryeokPage />);
    const notice = await screen.findByText(IN_APP_NOTICE);
    expect(notice.compareDocumentPosition(screen.getByRole("link", { name: /홈으로/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    agent("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 11.0.0");
    render(<ManseryeokPage />);
    await act(async () => {});
    expect(screen.queryByText(IN_APP_NOTICE)).toBeNull();
  });

  it("is on the app's sitemap and llms.txt, Korean only", () => {
    expect(sitemapEntriesFor("app").map((e) => e.path)).toContain("/manseryeok");
    expect(sitemapEntriesFor("guide").map((e) => e.path)).not.toContain("/manseryeok");
    expect(llmsTxt()).toMatch(/- \[무료 만세력\]\(https:\/\/[^)]+\/manseryeok\): /);
    expect(inScope("en", "/manseryeok")).toBe(false);
  });
});
