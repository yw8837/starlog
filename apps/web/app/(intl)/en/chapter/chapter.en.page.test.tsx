// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackEnReadingOpen } from "@/lib/analytics.en";
import { chooseAnalytics } from "@/lib/analyticsConsent";
import api from "@/lib/i18n/messages/en/api.json";
import chapterCopy from "@/lib/i18n/messages/en/chapter.json";
import followupCopy from "@/lib/i18n/messages/en/followup.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnChapter, type EnChapterProps } from "./[id]/EnChapter";
import EnChapterPage, { generateMetadata } from "./[id]/page";

/**
 * /en/chapter/[id] (plan 2026-12-07 task 8.3, design 8): the English saju reading, opened from the account in English only
 * (GET /api/readings/en, whose route test holds a Korean reading of the same account to 404), a new composition (R7): At a
 * glance first, the sections, the disclaimer, and one next offer (compatibility).
 */

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});

const ID = "abcdefghij0123456789";
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const HANGUL = /\p{Script=Hangul}/u;
/** What an English screen shows outside the parts marked Korean (lang="ko": the footer's language switch). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.textContent ?? "";
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const SAJU_EN = {
  kind: "saju",
  birth: { calendar: "solar", year: 1994, month: 3, day: 9, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "sg-singapore" },
  title: "",
  summary: "",
  reading: {
    sections: [
      { heading: "Your Day Master: Yang Wood (甲)", body: "You lean toward steady growth and like a clear direction." },
      { heading: "How your elements mix", body: "Wood and Fire lead; Metal is light, so plans can stay loose." },
    ],
    observation: { heading: "Something to notice", body: "Notice which mornings start with a plan written down." },
    glance: {
      goesWell: "Starting things and keeping a steady pace.",
      watchOut: "Taking on more than one week can hold.",
      remedy: "Write tomorrow's three tasks before bed.",
      thisYear: "A year that rewards finishing over starting.",
      thisYearAction: "Close one open project each month.",
    },
    followUps: ["What helps me rest?"],
  },
  chapterToken: "token",
  createdAt: Date.parse("2026-12-10T05:00:00Z"),
  turns: [],
  followUpsLeft: 3,
};

/** fetch as the reading route answers it, recording what was asked. */
function answer(status: number, body: unknown) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(String(url));
      return Response.json(body, { status });
    }),
  );
  return calls;
}

const props = (over: Partial<EnChapterProps> = {}): EnChapterProps => ({
  id: ID,
  copy: chapterCopy,
  names: {
    saju: "Four Pillars (Saju) reading",
    tarot: "Tarot reading",
    "newyear-2027": "Your 2027: themes to watch",
    match: "Compatibility: how you two work together",
    "tarot-deep": "Deep tarot (10-card Celtic Cross)",
  },
  links: {
    account: "/en/me",
    signIn: `/en/login?next=${encodeURIComponent(`/en/chapter/${ID}`)}`,
    contact: "/en/contact",
    offers: { match: "/en/premium/match", "newyear-2027": "/en/premium/newyear-2027", "tarot-deep": "/en/premium/deep-tarot" },
  },
  followUpCopy: followupCopy,
  errors: api,
  ...over,
});

const pageProps = (id: string, search: Record<string, string> = {}) => ({ params: Promise.resolve({ id }), searchParams: Promise.resolve(search) }) as PageProps<"/en/chapter/[id]">;

describe("/en/chapter/[id] (plan 2026-12-07 task 8.3)", () => {
  it("is the English 404 while the commerce pages are off, and for an id no saved reading can have", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    await expect(EnChapterPage(pageProps(ID))).rejects.toHaveProperty("digest", NOT_FOUND);
    expect(await generateMetadata(pageProps(ID))).toMatchObject({ robots: { index: false, follow: false } });
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    for (const id of ["sample", "short", "ABCDEFGHIJ0123456789", `${ID}x`]) await expect(EnChapterPage(pageProps(id)), id).rejects.toHaveProperty("digest", NOT_FOUND);
  });

  it("sends reading_open when the reading shows and next_offer_click on its offer link, only once the visitor allowed analytics (plan 9.2)", async () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    answer(200, { id: ID, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
    const first = render(await EnChapterPage(pageProps(ID)));
    await screen.findByRole("heading", { level: 1, name: "Your reading" });
    first.container.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(within(first.container.querySelector("[data-next-offer]") as HTMLElement).getByRole("link"));
    expect(gtag).not.toHaveBeenCalled();
    cleanup();

    chooseAnalytics("granted", false);
    answer(200, { id: ID, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
    const { container } = render(await EnChapterPage(pageProps(ID)));
    await screen.findByRole("heading", { level: 1, name: "Your reading" });
    container.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(within(container.querySelector("[data-next-offer]") as HTMLElement).getByRole("link"));
    expect(gtag.mock.calls).toEqual([
      ["event", "reading_open", { item_id: "saju", locale: "en" }],
      ["event", "next_offer_click", { item_id: "match", locale: "en" }],
    ]);
    delete window.gtag;
    window.localStorage.clear();
  });

  it("sends reading_open once per reading and browser: not again on a reopen, nor for a reading the tarot result already counted (review S5)", async () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    chooseAnalytics("granted", false);
    const opens = () => gtag.mock.calls.filter(([, name]) => name === "reading_open");
    try {
      for (let visit = 0; visit < 2; visit += 1) {
        answer(200, { id: ID, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
        render(await EnChapterPage(pageProps(ID)));
        await screen.findByRole("heading", { level: 1, name: "Your reading" });
        cleanup();
      }
      expect(opens()).toEqual([["event", "reading_open", { item_id: "saju", locale: "en" }]]);
      // another reading counts on its own
      const OTHER = "zyxwvutsrq9876543210";
      answer(200, { id: OTHER, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
      render(await EnChapterPage(pageProps(OTHER)));
      await screen.findByRole("heading", { level: 1, name: "Your reading" });
      cleanup();
      expect(opens()).toHaveLength(2);
      // the tarot result opened this one and counted it (EnTarotResult: trackEnReadingOpen with the same account id)
      const OPENED = "openedbytarot0123456";
      expect(trackEnReadingOpen(OPENED, "tarot")).toBe(true);
      answer(200, { id: OPENED, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
      render(await EnChapterPage(pageProps(OPENED)));
      await screen.findByRole("heading", { level: 1, name: "Your reading" });
      expect(opens()).toHaveLength(3);
      expect(opens().at(-1)).toEqual(["event", "reading_open", { item_id: "tarot", locale: "en" }]);
    } finally {
      delete window.gtag;
      window.localStorage.clear();
    }
  });

  it("renders an English saju reading from the account: At a glance first, the sections, the disclaimer and exactly one offer, compatibility", async () => {
    const calls = answer(200, { id: ID, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
    const { container } = render(await EnChapterPage(pageProps(ID)));
    await screen.findByRole("heading", { level: 1, name: "Your reading" });
    expect(calls).toEqual([`/api/readings/en?id=${ID}`]);

    const glance = screen.getByRole("region", { name: "At a glance" });
    expect(within(glance).getByText("Starting things and keeping a steady pace.")).toBeTruthy();
    expect(within(glance).getByText("Close one open project each month.")).toBeTruthy();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 4)).toEqual(["At a glance", "Your Day Master: Yang Wood (甲)", "How your elements mix", "Something to notice"]);
    expect(screen.getByText("Four Pillars (Saju) reading")).toBeTruthy();
    expect(screen.getByText("Read on December 10, 2026")).toBeTruthy();
    expect(screen.getByText("For entertainment and self-reflection.")).toBeTruthy();

    const offers = container.querySelectorAll("[data-next-offer]");
    expect(offers).toHaveLength(1);
    expect(offers[0]?.getAttribute("data-next-offer")).toBe("match");
    expect(within(offers[0] as HTMLElement).getByRole("link").getAttribute("href")).toBe("/en/premium/match");

    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expect(container.textContent).not.toMatch(/\bscores?\b|\d+\s?\/\s?\d+|\d\s?%/i);
    expectScopedLinks(container);
  });

  it("a Korean reading's id (the route answers 404) shows the English not-found screen, and none of a reading", async () => {
    answer(404, { found: false });
    const { container } = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "We couldn't find this reading" });
    expect(screen.getByRole("link", { name: "Go to my account" }).getAttribute("href")).toBe("/en/me");
    expect(container.querySelector("[data-next-offer]")).toBeNull();
    expect(screen.queryByText("For entertainment and self-reflection.")).toBeNull();
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("asks a visitor without a session to sign in, back to this reading; a failure says so in English, never the server's message", async () => {
    answer(401, { code: "LOGIN_REQUIRED", message: "로그인이 필요해요." });
    const signedOut = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "Sign in to see this reading" });
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe(`/en/login?next=${encodeURIComponent(`/en/chapter/${ID}`)}`);
    expect(signedOut.container.textContent).not.toMatch(HANGUL);
    cleanup();

    answer(503, { code: "PAY_UNAVAILABLE", message: "잠시 뒤에 다시 시도해 주세요." });
    const failed = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "We couldn't open this reading just now" });
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(failed.container.textContent).not.toMatch(HANGUL);
  });

  it("a kept reading without its English shape says it can't be shown, with the way to contact us; a kind it does not show is not found", async () => {
    answer(200, { id: ID, createdAt: 1, chapter: { ...SAJU_EN, reading: { sections: "x" } } });
    const { container } = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "We couldn't show this reading" });
    expect(screen.getByRole("link", { name: "Contact us" }).getAttribute("href")).toBe("/en/contact");
    expect(screen.queryByText(chapterCopy.missing.body)).toBeNull();
    expect(container.querySelector("[data-next-offer]")).toBeNull();
    cleanup();

    answer(200, { id: ID, createdAt: 1, chapter: { ...SAJU_EN, kind: "daily" } });
    render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "We couldn't find this reading" });
  });

  it("offers the 2027 reading after a saju reading bought from the grade card (?from=grade), compatibility otherwise (design 4)", async () => {
    answer(200, { id: ID, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
    const fromGrade = render(await EnChapterPage(pageProps(ID, { from: "grade" })));
    await screen.findByRole("heading", { level: 1, name: "Your reading" });
    const offer = fromGrade.container.querySelector("[data-next-offer]") as HTMLElement;
    expect(offer.getAttribute("data-next-offer")).toBe("newyear-2027");
    expect(within(offer).getByRole("link").getAttribute("href")).toBe("/en/premium/newyear-2027");
    cleanup();

    for (const search of [{ from: "chart" }, { from: "elsewhere" }, {}] as Record<string, string>[]) {
      const other = render(await EnChapterPage(pageProps(ID, search)));
      await screen.findByRole("heading", { level: 1, name: "Your reading" });
      expect(other.container.querySelector("[data-next-offer]")?.getAttribute("data-next-offer"), JSON.stringify(search)).toBe("match");
      cleanup();
    }
  });

  it("its language switch goes to the Korean account page (the Korean chapter does not open an English reading)", async () => {
    answer(200, { id: ID, createdAt: SAJU_EN.createdAt, chapter: SAJU_EN });
    const { container } = render(await EnChapterPage(pageProps(ID)));
    expect(container.querySelector('a[hreflang="ko"]')?.getAttribute("href")).toMatch(/\/me$/);
  });
});

describe("follow-up questions in the English chapter (plan 2026-12-07 tasks 6.13, 8.3)", () => {
  const DAY = 24 * 60 * 60 * 1000;
  /** The reading route and POST /api/followup, recording the follow-up bodies. */
  function serve(chapter: unknown, createdAt: number, followUp: { status: number; body: unknown }) {
    const asked: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).startsWith("/api/readings/en")) return Response.json({ id: ID, createdAt, chapter });
        asked.push(JSON.parse(String(init?.body)));
        return Response.json(followUp.body, { status: followUp.status });
      }),
    );
    return asked;
  }

  it("asks with the reading's token, the reading as kept and its id, then shows the answer and the count left", async () => {
    const createdAt = Date.now() - DAY;
    const asked = serve({ ...SAJU_EN, createdAt }, createdAt, { status: 200, body: { kind: "clarify", answer: "Mornings suit your Wood.", chapterToken: "token2", remaining: 2 } });
    const { container } = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 2, name: "Ask a follow-up question" });
    expect(screen.getByText("Questions left for this reading: 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "What helps me rest?" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await screen.findByText("Mornings suit your Wood.");
    expect(asked).toEqual([{ chapterToken: "token", reading: SAJU_EN.reading, question: "What helps me rest?", readingId: ID }]);
    expect(screen.getByText("Questions left for this reading: 2")).toBeTruthy();
    expect(container.querySelectorAll("[data-next-offer]")).toHaveLength(1);
  });

  it("an error is said by its code in English; the box stays for another try", async () => {
    const createdAt = Date.now() - DAY;
    serve({ ...SAJU_EN, createdAt }, createdAt, { status: 502, body: { code: "UPSTREAM", message: "답을 만들지 못했어요." } });
    const { container } = render(<EnChapter {...props()} />);
    fireEvent.change(await screen.findByRole("textbox", { name: "Your question" }), { target: { value: "Why?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect((await screen.findByRole("alert")).textContent).toBe(api.UPSTREAM);
    expect(screen.getByRole("textbox", { name: "Your question" })).toBeTruthy();
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("shows the turns kept in the account, and no box once the 7 days after the reading are over", async () => {
    const createdAt = Date.now() - 8 * DAY;
    serve({ ...SAJU_EN, createdAt, turns: [{ question: "Why Wood?", answer: "Your Day Master." }] }, createdAt, { status: 500, body: {} });
    render(<EnChapter {...props()} />);
    await screen.findByText("Your Day Master.");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Follow-up questions close 7 days after a reading is written.")).toBeTruthy();
  });
});
