// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeckNewsLine } from "@/components/deckNews/DeckNewsLine";
import { DECK_HERO, DECK_MORE, DECK_TO_REDRAW } from "@/lib/deckNews/shared";
import { resetBotCheck } from "@/lib/reading/api";
import { NOT_FOUND_METADATA } from "@/lib/seo";
import { voiceProblems } from "@/lib/voice/banned";
import DeckNewsPage, { generateMetadata } from "./page";

const { owner } = vi.hoisted(() => ({ owner: { here: false } }));
vi.mock("@/lib/premium/pageGate", () => ({ ownerHere: async () => owner.here }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
const { challenge } = vi.hoisted(() => ({ challenge: { keys: [] as string[] } }));
vi.mock("@/lib/reading/turnstile", () => ({ turnstileToken: async (key: string) => (challenge.keys.push(key), "bot-token") }));

const OPENS = Date.parse("2027-01-15T00:00:00+09:00");
const EMAIL = "deck.reader@example.com";
const calls: Array<{ url: string; body: unknown; token: string | null }> = [];
let answer: (url: string, token: string | null) => { status?: number; json: unknown };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OPENS);
  owner.here = false;
  challenge.keys = [];
  resetBotCheck();
  localStorage.clear();
  calls.length = 0;
  answer = () => ({ json: { ok: true } });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const token = new Headers(init.headers).get("x-turnstile-token");
    calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : null, token });
    const { status = 200, json } = answer(url, token);
    return Response.json(json, { status });
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = async () => render(await DeckNewsPage());
const form = () => screen.getByRole("region", { name: "덱 소식을 이메일로 받아 보세요" });
const submit = async () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "덱 소식 메일로 받기" })));
const fill = (email = EMAIL) => {
  fireEvent.change(within(form()).getByLabelText("이메일"), { target: { value: email } });
  for (const box of within(form()).getAllByRole("checkbox")) fireEvent.click(box);
};
const sent = () => calls.filter((call) => call.url.startsWith("/api/deck-news"));

describe("/deck: the paper deck is not on sale; an address hears the answer", () => {
  it("is a 404 before 2027-01-15 00:00 KST, except on the owner's device, which is told so", async () => {
    vi.setSystemTime(OPENS - 1);
    await expect(DeckNewsPage()).rejects.toThrow("NOT_FOUND");
    expect(await generateMetadata()).toEqual(NOT_FOUND_METADATA);
    owner.here = true;
    await open();
    expect(screen.getByText("운영자 기기에만 보여요. 모두에게는 2027년 1월 15일에 열려요.")).toBeTruthy();
    cleanup();
    owner.here = false;
    vi.setSystemTime(OPENS);
    const { container } = await open();
    expect(container.textContent).not.toContain("운영자 기기에만");
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: false });
  });

  it("says what it is before the form: AI art, not on sale, the price in mind; and presses nobody", async () => {
    const { container } = await open();
    const text = container.querySelector("main")!.textContent!;
    const formAt = text.indexOf("덱 소식을 이메일로 받아 보세요");
    for (const words of ["카드 그림은 AI로 만들었어요", "아직 팔지 않아요.", "예약이나 결제도 받지 않아요", "49,000원", "배송비는 아직 정하지 않았어요"]) {
      expect(text.indexOf(words), words).toBeGreaterThanOrEqual(0);
      expect(text.indexOf(words), words).toBeLessThan(formAt);
    }
    expect(voiceProblems(text)).toEqual([]);
    expect(text).not.toMatch(/선착순|얼리버드|곧 출시|출시 임박|명이 신청|할인|40명|유일|최초/);
    expect(container.querySelectorAll('[class*="primary"]')).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("shows no card that has to be redrawn, and only files that exist", () => {
    const shown = [...DECK_HERO, ...DECK_MORE];
    expect(new Set(shown).size).toBe(shown.length);
    for (const id of shown) {
      expect(DECK_TO_REDRAW as readonly string[]).not.toContain(id);
      expect(readFileSync(join(process.cwd(), process.cwd().endsWith("web") ? "" : "apps/web", "public/cards/starlog", `${id}.webp`)).length).toBeGreaterThan(1000);
    }
  });

  it("keeps the address out of the URL when the button is tapped before the script is there, and out of the app", async () => {
    const { container } = await open();
    expect(container.querySelectorAll("form [name]")).toHaveLength(0);
    // lib/app/mode.ts sets <html data-app>; app/globals.css hides .web-only there and .app-only everywhere else
    expect(form().className).toMatch(/^web-only /);
    expect(screen.getByText(/^앱에서는 신청을 받지 않아요/).className).toMatch(/^app-only /);
    expect(screen.getByRole("region", { name: "신청을 취소할 때" }).className).not.toContain("web-only");
  });

  it("starts with three separate empty boxes and sends nothing until each is ticked", async () => {
    await open();
    const boxes = within(form()).getAllByRole<HTMLInputElement>("checkbox");
    expect(boxes.map((box) => box.checked)).toEqual([false, false, false]);
    expect(boxes.map((box) => box.closest("label")!.textContent)).toEqual([
      "(필수) 만 14세 이상이에요", "(필수) 개인정보 수집·이용에 동의해요", "(필수) 스타로그가 이메일로 보내는 광고성 정보(타로 덱 소식) 수신에 동의해요",
    ]);
    // What the consent has to say: the purpose, the items, how long, and that no is fine.
    for (const words of ["타로 덱 소식(광고성 정보) 메일 보내기", "이메일 주소, 동의한 시각", "신청한 날부터 최장 1년. 취소하면 바로 지워요", "동의하지 않아도 돼요"]) expect(form().textContent).toContain(words);
    await submit();
    expect(screen.getByRole("alert").textContent).toBe("이메일 주소를 다시 확인해 주세요.");
    expect(document.activeElement).toBe(within(form()).getByLabelText("이메일"));
    fireEvent.change(within(form()).getByLabelText("이메일"), { target: { value: EMAIL } });
    expect(screen.queryByRole("alert")).toBeNull();
    for (const [i, words] of ["만 14세 이상인지", "개인정보 수집·이용에", "광고성 정보 수신에"].entries()) {
      await submit();
      expect(screen.getByRole("alert").textContent).toContain(words);
      expect(document.activeElement).toBe(boxes[i]);
      fireEvent.click(boxes[i]!);
      expect(screen.queryByRole("alert")).toBeNull();
    }
    expect(sent()).toEqual([]);
    await submit();
    expect(sent()).toEqual([{ url: "/api/deck-news", body: { email: EMAIL, age: true, privacy: true, ads: true }, token: null }]);
  });

  it("then says who, what was agreed to and the date, and takes it back in one tap", async () => {
    await open();
    fill();
    await submit();
    expect(document.activeElement?.textContent).toBe("덱 소식 신청이 끝났어요");
    expect(screen.getByText("2027년 1월 15일에 스타로그의 광고성 정보(타로 덱 소식) 이메일 수신에 동의하셨어요.")).toBeTruthy();
    expect(screen.getByText(EMAIL)).toBeTruthy();
    const done = screen.getByRole("region", { name: "덱 소식 신청이 끝났어요" });
    await act(async () => void fireEvent.click(within(done).getByRole("button", { name: "신청 취소하기" })));
    expect(sent()[1]).toEqual({ url: "/api/deck-news/cancel", body: { email: EMAIL }, token: null });
    expect(screen.getByRole("heading", { name: "덱 소식 신청을 취소했어요" })).toBeTruthy();
    // tapped by mistake, or to put a typo right: the address is there, and every consent is asked again
    fireEvent.click(screen.getByRole("button", { name: "다시 신청하기" }));
    expect(document.activeElement).toBe(within(form()).getByLabelText("이메일"));
    expect(within(form()).getByLabelText<HTMLInputElement>("이메일").value).toBe(EMAIL);
    expect(within(form()).getAllByRole<HTMLInputElement>("checkbox").map((box) => box.checked)).toEqual([false, false, false]);
  });

  it("runs the bot check when asked, then sends once more; a failure keeps what was typed", async () => {
    await open();
    answer = (url, token) => (url !== "/api/deck-news" || token ? { json: { ok: true } } : { status: 403, json: { code: "BOT_CHECK", siteKey: "key" } });
    fill();
    await submit();
    expect(challenge.keys).toEqual(["key"]);
    expect(sent().map((call) => call.token)).toEqual([null, "bot-token"]);
    cleanup();
    await open();
    answer = () => ({ status: 503, json: { code: "PAY_UNAVAILABLE", message: "결제 안내" } });
    fill();
    await submit();
    expect(screen.getByRole("alert").textContent).toBe("처리하지 못했어요. 잠시 뒤에 다시 시도해 주세요.");
    expect(within(form()).getByLabelText<HTMLInputElement>("이메일").value).toBe(EMAIL);
  });

  it("cancels by the address alone, and never says whether it was on the list", async () => {
    await open();
    const cancel = screen.getByRole("region", { name: "신청을 취소할 때" });
    fireEvent.change(within(cancel).getByLabelText("신청한 이메일"), { target: { value: EMAIL } });
    await act(async () => void fireEvent.click(within(cancel).getByRole("button", { name: "신청 취소하기" })));
    expect(sent()).toEqual([{ url: "/api/deck-news/cancel", body: { email: EMAIL }, token: null }]);
    expect(within(cancel).getByRole("status").textContent).toMatch(/^deck\.reader@example\.com 주소로는 이제 덱 소식을 보내지 않아요\. 이 주소로 받은 신청이 있었다면 2027년 1월 15일에/);
  });
});

describe("DeckNewsLine (home and /my-cards)", () => {
  it("shows from the opening day only", () => {
    vi.setSystemTime(OPENS - 1);
    expect(render(<DeckNewsLine />).container.innerHTML).toBe("");
    cleanup();
    vi.setSystemTime(OPENS);
    render(<DeckNewsLine />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/deck");
    expect(screen.getByRole("link").parentElement!.className).toBe("web-only");
  });
});
