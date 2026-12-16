// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { SAJU_PROFILE_KEY, clearSajuProfile } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM } from "@/lib/sajuForm";

/**
 * `?fresh=1` (가족·친구 것도 보기, owner 2026-12-16 "button only: starts a fresh empty form, stores nothing"): the saju
 * form starts empty instead of from the saved profile, and the topic step carries the flag on to it. Opening reads,
 * erases and writes nothing saved; without the flag everything is as before.
 */
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; prefetch?: boolean; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { SajuForm } = await import("./SajuForm");
const { TopicPicker } = await import("./TopicPicker");

const SAVED = JSON.stringify({ ...DEFAULT_SAJU_FORM, year: 1993, month: 4, day: 9, gender: "male" });
const year = () => (screen.getByLabelText("태어난 연도") as HTMLSelectElement).value;
const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

beforeEach(() => {
  localStorage.setItem(SAJU_PROFILE_KEY, SAVED);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/premium/status"
        ? Response.json({ products: ["tarot-deep", "match", "newyear-2027"].map((id) => ({ id, open: true, visible: true, opensAt: null })), set: { open: false } })
        : Response.json({ payments: false, login: false, owner: false, user: null }),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetPremiumStatusForTests();
  clearSajuProfile();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("SajuForm with ?fresh=1", () => {
  it("starts empty, the saved profile left exactly as it was", () => {
    window.history.replaceState(null, "", "/saju/new?topic=money&fresh=1");
    render(<SajuForm />);
    expect(year()).toBe("");
    expect([pressed("여성"), pressed("남성")]).toEqual(["false", "false"]);
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBe(SAVED);
  });

  it("without the flag starts from the saved profile, as before", () => {
    window.history.replaceState(null, "", "/saju/new?topic=money");
    render(<SajuForm />);
    expect(year()).toBe("1993");
    expect(pressed("남성")).toBe("true");
    expect(localStorage.getItem(SAJU_PROFILE_KEY)).toBe(SAVED);
  });
});

describe("the topic step carries ?fresh=1 on", () => {
  const hrefs = () => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));

  it("to the birth input and the premium forms", async () => {
    window.history.replaceState(null, "", "/saju/start?fresh=1");
    render(<TopicPicker />);
    await screen.findByText("프리미엄");
    expect(hrefs().filter((href) => href!.startsWith("/saju/new")).every((href) => href!.endsWith("&fresh=1"))).toBe(true);
    expect(hrefs()).toContain("/premium/match/new?fresh=1");
    expect(hrefs()).toContain("/premium/newyear-2027/new?fresh=1");
  });

  it("and without it links as before", async () => {
    window.history.replaceState(null, "", "/saju/start");
    render(<TopicPicker />);
    await screen.findByText("프리미엄");
    expect(hrefs().some((href) => href!.includes("fresh"))).toBe(false);
    expect(hrefs()).toContain("/premium/match/new");
  });
});
