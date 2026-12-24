// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAccount, setAccountForTests } from "@/lib/account/client";
import { assertVoice } from "@/lib/voice/banned";
import { IN_APP_NOTICE, InAppNotice } from "./InAppNotice";

/** 앱 안 브라우저 안내 (실행안 D1): over the sales screens, only in Threads·Instagram·Facebook, only to a visitor. */

const THREADS = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 Barcelona 350.0.0.0";
const INSTAGRAM = "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0";
const FACEBOOK = "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0]";
const agent = (userAgent: string, extra: Partial<Navigator> = {}) => vi.stubGlobal("navigator", { ...navigator, userAgent, ...extra });

/** GET /api/me: null a visitor, undefined could not be read. */
async function login(user: object | null | undefined) {
  vi.stubGlobal("fetch", vi.fn(async () => (user === undefined ? new Response("{}", { status: 500 }) : Response.json({ payments: true, login: true, owner: false, user }))));
  await refreshAccount();
}

beforeEach(async () => {
  await login(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("InAppNotice", () => {
  it("says it in plain words, naming no menu by its name", () => {
    expect(IN_APP_NOTICE).toBe("스레드·인스타 앱 안에서는 카카오톡 로그인이 바로 안 열릴 수 있어요. 오른쪽 위 메뉴(⋯)에서 다른 브라우저로 열면 편해요.");
    assertVoice(IN_APP_NOTICE, { loginProviders: true });
  });

  it("shows to a visitor in Threads, Instagram and Facebook", async () => {
    for (const ua of [THREADS, INSTAGRAM, FACEBOOK]) {
      agent(ua);
      render(<InAppNotice />);
      expect(await screen.findByText(IN_APP_NOTICE), ua).toBeTruthy();
      expect(screen.getByRole("button", { name: "주소 복사" })).toBeTruthy();
      cleanup();
    }
  });

  it("shows nothing in KakaoTalk, the other apps, the phone's own browsers or the Starlog app", async () => {
    for (const ua of [
      "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 11.0.0",
      "Mozilla/5.0 (Linux; Android 14; wv) Chrome/129.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.10.1)",
      "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 15; wv) Chrome/130.0 Mobile Safari/537.36 StarlogApp/1.0.0",
    ]) {
      agent(ua);
      const { container } = render(<InAppNotice />);
      await act(async () => {});
      expect(container.textContent, ua).toBe("");
      cleanup();
    }
  });

  it("shows nothing to a member: another browser would lose the login", async () => {
    agent(THREADS);
    await login({ nickname: "별", gift: null, unused: [], opening: [] });
    const { container } = render(<InAppNotice />);
    await act(async () => {});
    expect(container.textContent).toBe("");
  });

  it("waits while the login is being read, and shows when it could not be read", async () => {
    agent(THREADS);
    setAccountForTests(undefined);
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
    const { container } = render(<InAppNotice />);
    await act(async () => {});
    expect(container.textContent).toBe("");
    await act(async () => answer(new Response("{}", { status: 500 })));
    expect(await screen.findByText(IN_APP_NOTICE)).toBeTruthy();
  });

  it("adds the screen's own note under its words, when there is one", async () => {
    agent(THREADS);
    render(<InAppNotice note="생일을 다시 넣어야 해요." />);
    const note = await screen.findByText("생일을 다시 넣어야 해요.");
    expect(screen.getByText(IN_APP_NOTICE).nextElementSibling).toBe(note);
  });

  it("copies this page's address and says so", async () => {
    agent(THREADS, { clipboard: { writeText: vi.fn(async () => {}) } as unknown as Clipboard });
    window.history.replaceState(null, "", "/premium/newyear-2027?utm_source=threads");
    render(<InAppNotice />);
    fireEvent.click(await screen.findByRole("button", { name: "주소 복사" }));
    expect(await screen.findByRole("button", { name: "복사했어요" })).toBeTruthy();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(`${window.location.origin}/premium/newyear-2027?utm_source=threads`);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("without a clipboard shows the address as text to select", async () => {
    agent(THREADS, { clipboard: undefined });
    window.history.replaceState(null, "", "/manseryeok");
    render(<InAppNotice />);
    fireEvent.click(await screen.findByRole("button", { name: "주소 복사" }));
    const field = (await screen.findByRole("textbox", { name: /주소를 길게 눌러 복사해 주세요/ })) as HTMLInputElement;
    expect(field.value).toBe(`${window.location.origin}/manseryeok`);
    expect(field.readOnly).toBe(true);
  });

  it("is not in the server's HTML and appears after hydration without a mismatch", async () => {
    // the login is already read (beforeEach); the server knows no app, only the browser that hydrates does
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(<InAppNotice />);
    expect(container.textContent).toBe("");
    agent(INSTAGRAM);
    const mismatch = vi.fn();
    const root = await act(async () => hydrateRoot(container, <InAppNotice />, { onRecoverableError: mismatch }));
    await act(async () => {});
    expect(container.textContent).toContain(IN_APP_NOTICE);
    expect(mismatch).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    container.remove();
  });
});
