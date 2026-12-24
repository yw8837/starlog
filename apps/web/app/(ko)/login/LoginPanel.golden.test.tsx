// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginPanel } from "./LoginPanel";

/**
 * The Korean sign-in panel byte for byte (plan 2026-12-02 Stage 1.6, golden first): recorded against the code before
 * useLoginStart() was taken out of it for the English panel, and never re-recorded. Each state it draws: the props
 * (purposes, ?login= flags, 오픈 기념, review login, the checkout's way back), an app's browser, a tap before the 만 14세
 * box, and a check the server refused. Words changed on purpose (each with its test in LoginPanel.test.tsx) are changed in
 * the file by hand, those words only, so it keeps guarding every other byte and shows what the screen says: 2026-12-22, the
 * checkout's and the home's failed-login bubble and title, and the app's-browser line; 2026-12-24, what the two logins ask
 * for (every case) and the home's plain login. Never run -u on this file.
 */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Props = Omit<ComponentProps<typeof LoginPanel>, "navigate">;
const CASES: ReadonlyArray<readonly [string, Props]> = [
  ["tarot result", { next: "/tarot/result", status: null }],
  ["home", { next: "/", status: null }],
  ["bonds", { next: "/bonds", status: null }],
  ["opening", { next: "/tarot/result?unlock=opening", status: null, opening: true }],
  ["checkout", { next: "/pay/checkout?product=tarot&returnTo=%2Ftarot%2Fresult", status: null }],
  ["review login", { next: "/tarot/result", status: null, reviewLoginOn: true }],
  ["login=cancel", { next: "/", status: "cancel" }],
  ["login=busy", { next: "/", status: "busy" }],
  ["login=in-app", { next: "/", status: "in-app" }],
];

describe("the Korean LoginPanel (golden)", () => {
  it("is unchanged in every state it draws", async () => {
    const parts: string[] = [];
    const shot = (name: string, container: HTMLElement) => {
      parts.push(`<!-- ${name} -->\n${container.innerHTML}`);
      cleanup();
    };
    for (const [name, props] of CASES) shot(name, render(<LoginPanel {...props} navigate={() => {}} />).container);

    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0" });
    shot("in an app's browser", render(<LoginPanel next="/" status={null} navigate={() => {}} />).container);
    vi.unstubAllGlobals();

    const early = render(<LoginPanel next="/" status={null} navigate={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "카카오로 계속하기" }));
    shot("a tap before the age check", early.container);

    vi.stubGlobal("fetch", async () => Response.json({ code: "RATE_LIMIT" }, { status: 429 }));
    const refused = render(<LoginPanel next="/" status={null} navigate={() => {}} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "만 14세 이상이에요" }));
    fireEvent.click(screen.getByRole("button", { name: "Google로 계속하기" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).not.toBe(""));
    shot("the check refused (429)", refused.container);

    await expect(`${parts.join("\n")}\n`).toMatchFileSnapshot("./__goldens__/LoginPanel.ko.html");
  });
});
