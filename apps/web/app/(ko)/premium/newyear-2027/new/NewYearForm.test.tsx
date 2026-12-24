// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAccount } from "@/lib/account/client";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { SAJU_CONTEXT_KEY, SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { DEFAULT_SAJU_FORM } from "@/lib/sajuForm";
import { IN_APP_NOTICE } from "@/components/ui/InAppNotice";
import { assertVoice } from "@/lib/voice/banned";
import { NewYearForm } from "./NewYearForm";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

/** GET /api/me (undefined: could not be read; null: a visitor) and the set in GET /api/premium/status. */
function answer(user: object | null | undefined, setOpen = false) {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) === "/api/premium/status") return Response.json({ products: [], set: { open: setOpen } });
    return user === undefined ? new Response("{}", { status: 500 }) : Response.json({ payments: true, login: true, owner: false, user });
  }));
}
const MEMBER = { nickname: "별", gift: null, unused: [], opening: [] };

beforeEach(async () => {
  answer(null);
  await refreshAccount();
});
afterEach(() => {
  cleanup();
  resetPremiumStatusForTests();
  vi.unstubAllGlobals();
  localStorage.clear();
  router.push.mockReset();
  window.history.replaceState(null, "", "/");
});

describe("2027 신년운세's form (Task 21)", () => {
  it("shows the saved profile as one line with the optional status chips and no concern box; the gold button opens the preview, nothing in the address", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(DEFAULT_SAJU_FORM));
    window.history.replaceState(null, "", "/premium/newyear-2027/new");
    render(<NewYearForm />);
    expect(await screen.findByText(/1990년 1월 1일/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "나의 태어난 날 고치기" })).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    // no consent box here (the birth may come from 만세력): what the button sends is said under it
    const sends = screen.getByText("누르면 출생 정보와 고른 상황을 풀이에 쓰려고 서버로 보내요.");
    expect(sends.previousElementSibling).toBe(screen.getByRole("button", { name: /2027년 미리 보기/ }));
    // back is 2027 신년운세's own page, where most ways in come from
    expect(screen.getByRole("link", { name: "2027 신년운세 소개로 돌아가기" }).getAttribute("href")).toBe("/premium/newyear-2027");
    fireEvent.click(screen.getByRole("button", { name: "직장인" }));
    fireEvent.click(screen.getByRole("button", { name: /2027년 미리 보기/ }));
    expect(JSON.parse(localStorage.getItem(SAJU_CONTEXT_KEY)!)).toMatchObject({ workStatus: "employee" });
    expect(router.push).toHaveBeenCalledWith("/premium/newyear-2027/preview");
    expect(window.location.pathname + window.location.search).toBe("/premium/newyear-2027/new");
  });

  it("without a profile asks the birth with every field and its consent", async () => {
    render(<NewYearForm />);
    expect(await screen.findByLabelText("태어난 곳")).toBeTruthy();
    expect(screen.getByRole("checkbox")).toBeTruthy();
    expect(screen.getByRole("button", { name: /2027년 미리 보기/ })).toBeTruthy();
  });
});

describe("2027 신년운세's form from a set link", () => {
  const LINE = "신년운세 미리보기를 본 뒤 세트 18,900원으로 결제할 수 있어요";

  it("says when the set can be bought, only with the link's mark and only while the set is sold", async () => {
    assertVoice(LINE);
    for (const [search, open, shown] of [["?set=1", true, true], ["", true, false], ["?set=1", false, false]] as const) {
      answer(null, open);
      window.history.replaceState(null, "", `/premium/newyear-2027/new${search}`);
      render(<NewYearForm />);
      await screen.findByRole("heading", { level: 1 });
      await act(async () => {});
      expect(Boolean(screen.queryByText(LINE)), `${search} ${open}`).toBe(shown);
      cleanup();
      resetPremiumStatusForTests();
    }
  });
});

describe("2027 신년운세's form in an app's own browser", () => {
  const LINE = "앱 안에서는 카카오로 로그인해 주세요. 안 되면 Safari·Chrome에서 열고 생일을 다시 넣어 주세요.";
  const THREADS = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 Barcelona 350.0.0.0";
  const AGAIN = "다른 브라우저에서는 생일을 다시 넣어야 해요.";
  const NAVER = "Mozilla/5.0 (Linux; Android 14; wv) Chrome/129.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.10.1)";
  const agent = (userAgent: string) => vi.stubGlobal("navigator", { ...navigator, userAgent });

  it("in Threads, Instagram and Facebook: the notice with 주소 복사 is the first thing on the screen, with or without a saved birth, and the old line is not said again", async () => {
    agent(THREADS);
    render(<NewYearForm />);
    const notice = await screen.findByText(IN_APP_NOTICE);
    expect(notice.compareDocumentPosition(screen.getByRole("link", { name: "2027 신년운세 소개로 돌아가기" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: "주소 복사" })).toBeTruthy();
    expect(screen.queryByText(LINE)).toBeNull();
    // nothing saved yet: nothing to enter again
    expect(screen.queryByText(AGAIN)).toBeNull();
    cleanup();
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(DEFAULT_SAJU_FORM));
    render(<NewYearForm />);
    expect(await screen.findByText(IN_APP_NOTICE)).toBeTruthy();
    expect(screen.queryByText(LINE)).toBeNull();
    // the saved birth stays in this app's browser
    assertVoice(AGAIN);
    expect(screen.getByText(AGAIN)).toBeTruthy();
  });

  it("in another app's browser (NAVER, X…) tells a visitor under the title that the login works here; nothing in KakaoTalk, Safari, Chrome or the Starlog app", async () => {
    assertVoice(LINE, { loginProviders: true });
    agent(NAVER);
    render(<NewYearForm />);
    const line = await screen.findByText(LINE);
    expect(line.compareDocumentPosition(screen.getByRole("heading", { level: 1 })) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(screen.queryByText(IN_APP_NOTICE)).toBeNull();
    cleanup();
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(DEFAULT_SAJU_FORM));
    render(<NewYearForm />);
    expect(await screen.findByText(LINE)).toBeTruthy();
    for (const other of [
      "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 11.0.0",
      "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 15; wv) Chrome/130.0 Mobile Safari/537.36 StarlogApp/1.0.0",
    ]) {
      cleanup();
      agent(other);
      render(<NewYearForm />);
      await screen.findByRole("heading", { level: 1 });
      await act(async () => {});
      expect(screen.queryByText(/앱 안에서는 카카오로/), other).toBeNull();
      expect(screen.queryByText(IN_APP_NOTICE), other).toBeNull();
    }
  });

  it("says nothing to a member; a login that could not be read keeps only the top notice", async () => {
    for (const ua of [THREADS, NAVER]) {
      agent(ua);
      for (const user of [MEMBER, undefined]) {
        answer(user);
        await refreshAccount();
        render(<NewYearForm />);
        await screen.findByRole("heading", { level: 1 });
        await act(async () => {});
        expect(screen.queryByText(LINE)).toBeNull();
        // the top notice needs no login to be known (a failed read), only not a member
        expect(Boolean(screen.queryByText(IN_APP_NOTICE))).toBe(ua === THREADS && user === undefined);
        cleanup();
      }
    }
  });

  it("is not in the server's HTML with the set's line, and both appear after hydration without a mismatch", async () => {
    agent("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0");
    answer(null, true);
    window.history.replaceState(null, "", "/premium/newyear-2027/new?set=1");
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(<NewYearForm />);
    expect(container.textContent).not.toMatch(/카카오톡|주소 복사|세트/);
    const mismatch = vi.fn();
    const root = await act(async () => hydrateRoot(container, <NewYearForm />, { onRecoverableError: mismatch }));
    await act(async () => {});
    expect(container.textContent).toContain(IN_APP_NOTICE);
    expect(container.textContent).toContain("세트 18,900원");
    expect(mismatch).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    container.remove();
  });
});
