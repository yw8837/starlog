// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import api from "@/lib/i18n/messages/en/api.json";
import followup from "@/lib/i18n/messages/en/followup.json";
import { askFollowUpEn, type EnAskResult } from "./askFollowUpEn";
import { EnFollowUp, FOLLOW_UP_MAX, type EnFollowUpProps } from "./EnFollowUp";
import { keepMatchChapter, readMatchChapter } from "./matchDevice";

/**
 * The shared English follow-up questions (plan 2026-12-07 task 6.13, design 6.1): the turns, the box while questions are left,
 * errors by code (never the server's Korean message), the English helplines on a refusal or an answer written with care.
 */

const HANGUL = /\p{Script=Hangul}/u;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const props = (over: Partial<EnFollowUpProps> = {}): EnFollowUpProps => ({
  copy: followup,
  turns: [],
  remaining: 3,
  suggestions: ["What helps me rest?"],
  onAsk: vi.fn(async (): Promise<EnAskResult> => ({ ok: true, answer: "A short walk after dinner.", chapterToken: "t2", remaining: 2, care: false })),
  ...over,
});

describe("EnFollowUp", () => {
  it("shows the turns so far and, while questions are left, the box with the count left and the reading's suggestions", () => {
    render(<EnFollowUp {...props({ turns: [{ question: "Why mornings?", answer: "Your chart leans on Wood." }] })} />);
    expect(screen.getByRole("heading", { level: 2, name: "Ask a follow-up question" })).toBeTruthy();
    expect(screen.getByText("Why mornings?")).toBeTruthy();
    expect(screen.getByText("Your chart leans on Wood.")).toBeTruthy();
    expect(screen.getByText("Questions left for this reading: 3")).toBeTruthy();
    const box = screen.getByRole("textbox", { name: "Your question" }) as HTMLTextAreaElement;
    expect(box.maxLength).toBe(FOLLOW_UP_MAX);
    fireEvent.click(screen.getByRole("button", { name: "What helps me rest?" }));
    expect(box.value).toBe("What helps me rest?");
  });

  it("sends the trimmed question once, and empties the box after an answer", async () => {
    const onAsk = vi.fn(async (): Promise<EnAskResult> => ({ ok: true, answer: "A short walk.", chapterToken: "t2", remaining: 2, care: false }));
    render(<EnFollowUp {...props({ onAsk })} />);
    const box = screen.getByRole("textbox", { name: "Your question" }) as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText("Please write a question first.")).toBeTruthy();
    expect(onAsk).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "  Can I rest more?  " } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(box.value).toBe(""));
    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(onAsk).toHaveBeenCalledWith("Can I rest more?");
  });

  it("says an error in English and shows the helplines on a refusal with care", async () => {
    const onAsk = vi.fn(async (): Promise<EnAskResult> => ({ ok: false, line: api.REFUSED, code: "REFUSED", closed: false, care: true, urgent: false }));
    const { container } = render(<EnFollowUp {...props({ onAsk })} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), { target: { value: "Is it worth going on?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect((await screen.findByRole("alert")).textContent).toBe(api.REFUSED);
    expect(screen.getByRole("list", { name: "Helplines" })).toBeTruthy();
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("closes the box when the server says the chapter takes no more: used up, or a token that no longer reads", async () => {
    for (const [code, line] of [
      ["BETA_LIMIT", followup.usedUp],
      ["BAD_TOKEN", followup.unavailable],
    ] as const) {
      const onAsk = vi.fn(async (): Promise<EnAskResult> => ({ ok: false, line: "x", code, closed: true, care: false, urgent: false }));
      render(<EnFollowUp {...props({ onAsk })} />);
      fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), { target: { value: "One more?" } });
      fireEvent.click(screen.getByRole("button", { name: "Ask" }));
      expect((await screen.findByText(line)).getAttribute("role"), code).toBe("status");
      expect(screen.queryByRole("textbox"), code).toBeNull();
      cleanup();
    }
  });

  it("no box when none are left (used up) or when the chapter is closed for a reason, which it says", () => {
    render(<EnFollowUp {...props({ remaining: 0 })} />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(followup.usedUp)).toBeTruthy();
    cleanup();
    render(<EnFollowUp {...props({ closedText: followup.deviceOnly })} />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(followup.deviceOnly)).toBeTruthy();
  });
});

describe("askFollowUpEn", () => {
  const body = { chapterToken: "t1", reading: { a: 1 }, question: "Why?", readingId: "abcdefghij0123456789" };

  it("posts the body to /api/followup and hands back the answer, the next token and the count", async () => {
    const post = vi.fn(async () => ({ ok: true as const, data: { answer: "Because.", chapterToken: "t2", remaining: 1, care: true } }));
    expect(await askFollowUpEn(body, api, post as never)).toEqual({ ok: true, answer: "Because.", chapterToken: "t2", remaining: 1, care: true });
    expect(post).toHaveBeenCalledWith("/api/followup", body, expect.objectContaining({ accept: expect.any(Function) }));
  });

  it("words an error by its code and closes the chapter when it is used up, its token no longer reads or it is not offered", async () => {
    const cases: Array<[Record<string, unknown>, boolean]> = [
      [{ code: "BETA_LIMIT", status: 429, scope: "chapter", message: "질문을 다 썼어요" }, true],
      [{ code: "BAD_TOKEN", status: 400, message: "이어 갈 수 없어요" }, true],
      [{ code: "NOT_AVAILABLE", status: 409 }, true],
      [{ code: "UPSTREAM", status: 502 }, false],
    ];
    for (const [error, closed] of cases) {
      const result = await askFollowUpEn(body, api, (async () => ({ ok: false, error })) as never);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.closed, String(error.code)).toBe(closed);
      expect(result.line).not.toMatch(HANGUL);
      expect(result.line).toBe((api as Record<string, unknown>)[String(error.code)] ?? api.default);
    }
  });
});

describe("a compatibility chapter kept in this browser", () => {
  it("is read back, and dropped after 30 days", () => {
    const now = Date.parse("2026-12-12T00:00:00Z");
    keepMatchChapter("abcdefghij0123456789", { chapterToken: "t", reading: { x: 1 }, turns: [], createdAt: now });
    expect(readMatchChapter("abcdefghij0123456789", now)).toEqual({ chapterToken: "t", reading: { x: 1 }, turns: [], createdAt: now });
    expect(readMatchChapter("abcdefghij0123456789", now + 30 * 24 * 60 * 60 * 1000)).toBeNull();
    expect(readMatchChapter("abcdefghij0123456789", now)).toBeNull();
  });
});
