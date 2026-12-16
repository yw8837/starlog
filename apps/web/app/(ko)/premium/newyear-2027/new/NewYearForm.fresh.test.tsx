// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAJU_CONTEXT_KEY, SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM } from "@/lib/sajuForm";
import { NewYearForm } from "./NewYearForm";

/**
 * `?fresh=1` (가족·친구 것도 보기, owner 2026-12-16): 2027 신년운세's form asks a birth from empty fields, without the
 * saved profile or status chips; opening reads, erases and writes nothing saved. Without the flag: as before.
 */
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const PROFILE = JSON.stringify({ ...DEFAULT_SAJU_FORM, year: 1993, month: 4, day: 9 });
const CONTEXT = JSON.stringify({ workStatus: "employee", savedAt: Date.now() });

beforeEach(() => {
  localStorage.setItem(SAJU_PROFILE_KEY, PROFILE);
  localStorage.setItem(SAJU_CONTEXT_KEY, CONTEXT);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  router.push.mockReset();
  window.history.replaceState(null, "", "/");
});

describe("2027 신년운세's form with ?fresh=1", () => {
  it("asks the birth from empty fields with no chips picked; the saved profile and chips stay exactly as they were", async () => {
    window.history.replaceState(null, "", "/premium/newyear-2027/new?fresh=1");
    render(<NewYearForm />);
    expect(await screen.findByRole("heading", { level: 1, name: "태어난 날을 알려 주세요" })).toBeTruthy();
    expect((screen.getByLabelText("태어난 연도") as HTMLSelectElement).value).toBe("");
    expect(screen.queryByText(/1993년/)).toBeNull();
    expect(screen.queryByRole("button", { name: "직장인", pressed: true })).toBeNull();
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBe(PROFILE);
    expect(localStorage.getItem(SAJU_CONTEXT_KEY)).toBe(CONTEXT);
  });

  it("without the flag shows the saved profile as one line with its chips, as before", async () => {
    window.history.replaceState(null, "", "/premium/newyear-2027/new");
    render(<NewYearForm />);
    expect(await screen.findByText(/1993년 4월 9일/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "직장인", pressed: true })).toBeTruthy();
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBe(PROFILE);
  });
});
