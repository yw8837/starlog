// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chartFor } from "@/components/saju/useSajuChart";
import { inScope } from "@/lib/i18n/scope";
import { llmsTxt } from "@/lib/llms";
import { SAJU_CONTEXT_KEY, SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM, type SajuForm } from "@/lib/sajuForm";
import { sitemapEntriesFor } from "@/lib/seo";
import { ManseryeokView } from "./ManseryeokView";
import ManseryeokPage, { metadata } from "./page";

/** /manseryeok: the free 만세력, computed in the browser. Nothing is saved until the visitor goes on to a reading. */

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/manseryeok" }));

const SAVED: SajuForm = { ...DEFAULT_SAJU_FORM, year: 1985, month: 6, day: 1, gender: "male" };
const CONSENT = "출생 정보를 만세력 계산에 쓰는 데 동의해요";

let requests: string[] = [];
beforeEach(() => {
  requests = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return new Response("{}", { status: 404 });
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  router.push.mockReset();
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
    expect(await screen.findByText(/로그인했다면 .*출생 정보를 서버로 보내요/)).toBeTruthy();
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

  it("is on the app's sitemap and llms.txt, Korean only", () => {
    expect(sitemapEntriesFor("app").map((e) => e.path)).toContain("/manseryeok");
    expect(sitemapEntriesFor("guide").map((e) => e.path)).not.toContain("/manseryeok");
    expect(llmsTxt()).toMatch(/- \[무료 만세력\]\(https:\/\/[^)]+\/manseryeok\): /);
    expect(inScope("en", "/manseryeok")).toBe(false);
  });
});
