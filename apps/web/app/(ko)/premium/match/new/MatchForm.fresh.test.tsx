// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MATCH_FLOW_KEY } from "@/lib/premium/matchFlow";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM } from "@/lib/sajuForm";
import { MatchForm } from "./MatchForm";

/**
 * `?fresh=1` (가족·친구 것도 보기, owner 2026-12-16): 프리미엄 궁합's form starts with both people empty, without the
 * saved profile or this tab's unfinished pair; opening reads, erases and writes nothing saved. Without the flag: as before.
 */
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const PROFILE = JSON.stringify({ ...DEFAULT_SAJU_FORM, year: 1993, month: 4, day: 9 });
const FLOW = JSON.stringify({ me: { ...DEFAULT_SAJU_FORM, year: 1993, month: 4, day: 9 }, partner: { ...DEFAULT_SAJU_FORM, year: 1992, month: 2, day: 26 }, partnerLabel: "민지", relation: "friend" });
const year = () => (screen.getByLabelText("태어난 연도") as HTMLSelectElement).value;

beforeEach(() => {
  localStorage.setItem(SAJU_PROFILE_KEY, PROFILE);
  sessionStorage.setItem(MATCH_FLOW_KEY, FLOW);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  router.push.mockReset();
  window.history.replaceState(null, "", "/");
});

describe("프리미엄 궁합's form with ?fresh=1", () => {
  it("asks 나 from empty fields, then 그 사람 from empty fields and no 부르는 말; opening leaves the saved profile and the tab's pair as they were", async () => {
    window.history.replaceState(null, "", "/premium/match/new?fresh=1");
    render(<MatchForm />);
    expect(await screen.findByRole("heading", { level: 1, name: "나의 태어난 날을 알려 주세요" })).toBeTruthy();
    expect(year()).toBe("");
    expect(screen.queryByText(/1993년/)).toBeNull();
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBe(PROFILE);
    expect(sessionStorage.getItem(MATCH_FLOW_KEY)).toBe(FLOW);

    fireEvent.change(screen.getByLabelText("태어난 연도"), { target: { value: "1965" } });
    fireEvent.change(screen.getByLabelText("태어난 월"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("태어난 일"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "여성" }));
    fireEvent.click(screen.getByLabelText("출생 정보를 풀이에 쓰는 데 동의해요"));
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(await screen.findByRole("heading", { level: 1, name: "그 사람의 태어난 날을 알려 주세요" })).toBeTruthy();
    expect(screen.getByText(/1965년 3월 12일/)).toBeTruthy();
    expect(year()).toBe("");
    expect((screen.getByLabelText(/부르는 말/) as HTMLInputElement).value).toBe("");
  });

  it("without the flag starts from the saved pair, as before", async () => {
    window.history.replaceState(null, "", "/premium/match/new");
    render(<MatchForm />);
    expect(await screen.findByRole("heading", { level: 1, name: "어떤 사이인지 알려 주세요" })).toBeTruthy();
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBe(PROFILE);
    expect(sessionStorage.getItem(MATCH_FLOW_KEY)).toBe(FLOW);
  });
});
