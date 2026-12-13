// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests, setAccountForTests, type AccountState } from "@/lib/account/client";
import { chooseAnalytics } from "@/lib/analyticsConsent";
import api from "@/lib/i18n/messages/en/api.json";
import followup from "@/lib/i18n/messages/en/followup.json";
import lockCopy from "@/lib/i18n/messages/en/lock.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import tarot from "@/lib/i18n/messages/en/tarot.json";
import { SAMPLE_LABEL, sampleEn } from "@/lib/i18n/samples.en";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnTarotDrawPage, { generateMetadata as drawMetadata } from "./draw/page";
import { FLOW_KEY } from "./enTarotFlow";
import EnTarotNewPage, { generateMetadata as newMetadata } from "./new/page";
import EnTarotResultPage, { generateMetadata as resultMetadata } from "./result/page";

/** next/link, tagged: jsdom renders it as the same <a> a plain link is. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

const push = vi.fn();
vi.mock("next/navigation", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/navigation")>()), useRouter: () => ({ push, replace: push }) }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "");
  vi.stubEnv("NEXT_PUBLIC_EN_SALES", "1");
});
afterEach(() => {
  cleanup();
  push.mockReset();
  resetAccountForTests();
  window.sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const HANGUL = /\p{Script=Hangul}/u;
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const KOREAN_MESSAGE = "풀이권이 없어요";
/** A score in any shape design 4 bans: the word, "8/10", "8 out of 10", a percentage. */
const SCORE = /\bscores?\b|\brating\b|\b\d+\s?(?:\/|out of)\s?\d+\b|\d\s?%/i;
const QUESTION = "How will my money flow this week?";
const RESULT_RETURN = "/en/tarot/result?unlock=paid";
const CHECKOUT = `/en/pay/checkout?product=tarot&returnTo=${encodeURIComponent(RESULT_RETURN)}`;
const OFFER = "/en/premium/deep-tarot";
/** the account copy's id, as the settlement adds it to a paid or owner opening (lib/api/stream.ts) */
const READING_ID = "abcdefghij0123456789";

const visitor: AccountState = { payments: true, login: true, owner: false, user: null };
const member = (unused: Array<{ orderId: string; productId: string }> = []): AccountState => ({
  payments: true, login: true, owner: false, user: { nickname: "Star", gift: null, unused, opening: [], google: true },
});
const owner: AccountState = { ...member(), owner: true };
const withUser = (user: Partial<NonNullable<AccountState["user"]>>): AccountState => {
  const base = member();
  return { ...base, user: { ...base.user!, ...user } };
};

const DRAW = {
  templateId: "self-flow",
  drawToken: "signed.draw.token",
  cards: [
    { position: "지금의 나", cardId: "major-17-star", orientation: "upright" },
    { position: "필요한 것", cardId: "cups-03", orientation: "reversed" },
    { position: "이 시기의 흐름", cardId: "major-01-magician", orientation: "upright" },
  ],
};
const ASKED = { who: "me", topicId: "money", when: "week", conditions: {}, note: "" };

const section = (heading: string, body: string) => ({ heading, body });
const READING = {
  verdict: "A steady week if you watch the small spending.",
  cards: [
    { position: "You right now", cardId: "major-17-star", heading: "The Star: a calm start", body: "The woman pours water from two jugs: you are refilling slowly." },
    { position: "What you need", cardId: "cups-03", heading: "Three of Cups, reversed", body: "Fewer nights out this week leave room to breathe." },
    { position: "The flow of this time", cardId: "major-01-magician", heading: "The Magician", body: "The tools on the table are yours to use." },
  ],
  connection: section("How the cards fit", "Rest first, then plan."),
  timing: section("Over this week", "Early in the week suits a budget check."),
  scenarios: { heading: "Ways it could go", items: [{ label: "If you plan", body: "Bills feel lighter." }] },
  messages: { heading: "Words worth hearing", items: ["Small steps count."], hint: "Say it to yourself on payday." },
  avoid: { heading: "What to steer clear of", items: ["Buying to cheer up."] },
  alternatives: section("Other paths", "Ask a friend to swap instead of buying."),
  action: section("One thing to try", "Write down three costs you can pause."),
  observation: section("A sign to notice", "Whether you reach for your card when tired."),
  followUps: ["What should I cut first?"],
};

/** What an English screen shows outside the parts marked Korean (lang="ko"). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const seed = (flow: Record<string, unknown>) => window.sessionStorage.setItem(FLOW_KEY, JSON.stringify(flow));
const stored = () => JSON.parse(window.sessionStorage.getItem(FLOW_KEY) ?? "null") as Record<string, any> | null;

/**
 * fetch answering each path from `answers`, and the calls made with their bodies. /api/me (asked again after a reading or a
 * refusal, lib/account/client.ts refreshAccount; with ?locale=en on a page whose html lang is "en") answers `me`.
 */
function server(answers: Record<string, () => Response>, me: AccountState = member([{ orderId: "o1", productId: "tarot" }])) {
  const calls: Array<[string, unknown]> = [];
  const all: Record<string, () => Response> = { "/api/me": () => Response.json(me), "/api/me?locale=en": () => Response.json(me), ...answers };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push([url, init?.body ? JSON.parse(String(init.body)) : undefined]);
    const answer = all[url];
    if (!answer) throw new TypeError(`unexpected fetch ${url}`);
    return answer();
  });
  return calls;
}

const result = async (query: Record<string, string> = {}) => render(await EnTarotResultPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) } as never));

describe("the English tarot flow (plan 2026-12-07 task 8.2)", () => {
  it("is the English 404, titled as one and noindex, while NEXT_PUBLIC_EN_COMMERCE_PAGES is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    const props = { params: Promise.resolve({}), searchParams: Promise.resolve({}) } as never;
    for (const [Page, metadata] of [[EnTarotNewPage, newMetadata], [EnTarotDrawPage, drawMetadata], [EnTarotResultPage, resultMetadata]] as const) {
      await expect(Page(props)).rejects.toHaveProperty("digest", NOT_FOUND);
      expect(await metadata()).toEqual({ title: "We couldn't find that page · Starlog", robots: { index: false, follow: false } });
    }
  });

  it("builds the question from who, what and when in English, with scoped links only, and keeps it in this tab", async () => {
    const { container } = render(await EnTarotNewPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) } as never));
    // A disabled Button link stays a link for assistive tech but has no href (components/ui/Button.tsx).
    expect(screen.getByRole("link", { name: tarot.new.next }).getAttribute("href")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: tarot.who.me }));
    fireEvent.click(screen.getByRole("button", { name: "Money" }));
    fireEvent.click(screen.getByRole("button", { name: "This week" }));
    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(screen.getByRole("link", { name: tarot.new.next }).getAttribute("href")).toBe("/en/tarot/draw");
    expect(stored()).toMatchObject({ who: "me", topicId: "money", when: "week" });
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("deals three picked cards through /api/tarot/draw for the topic's spread, keeps the draw and goes to the result", async () => {
    seed(ASKED);
    const calls = server({ "/api/tarot/draw": () => Response.json({ cards: DRAW.cards, drawToken: DRAW.drawToken }) });
    const { container } = render(await EnTarotDrawPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) } as never));
    const table = await screen.findByRole("group", { name: tarot.draw.table });
    for (const n of [2, 5, 9]) fireEvent.click(within(table).getByRole("button", { name: `Card ${n}` }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/en/tarot/result"));
    expect(calls).toEqual([["/api/tarot/draw", { templateId: "self-flow", picks: [1, 4, 8] }]]);
    expect(stored()?.draw).toEqual(DRAW);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("sends a visit without a question back to the builder", async () => {
    render(await EnTarotDrawPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) } as never));
    expect((await screen.findByRole("link", { name: tarot.draw.toQuestion })).getAttribute("href")).toBe("/en/tarot/new");
  });

  it("shows the cards on the English Starlog faces under English positions, and one lock whose one button goes to the checkout", async () => {
    seed({ ...ASKED, draw: DRAW });
    setAccountForTests(visitor);
    server({}, visitor);
    const { container } = await result();
    expect(await screen.findByText(QUESTION)).toBeTruthy();
    const faces = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(faces).toEqual(["/cards/starlog-en/major-17-star-sm.webp", "/cards/starlog-en/cups-03-sm.webp", "/cards/starlog-en/major-01-magician-sm.webp"]);
    for (const label of ["You right now", "What you need", "The flow of this time", "Three of Cups (reversed)"]) expect(screen.getByText(label)).toBeTruthy();
    const lock = screen.getByRole("region", { name: tarot.result.lockTitle });
    // The one tarot contents list (messages/en/lock.json), the same every tarot lock shows.
    expect(within(lock).getAllByRole("listitem").map((li) => li.textContent)).toEqual(lockCopy.contents.tarot);
    expect("contents" in tarot.result).toBe(false);
    // Design 4: the contents list and one sample paragraph, labelled "Sample reading" (task 8.1's samples).
    const sample = within(lock).getByRole("figure", { name: SAMPLE_LABEL });
    expect(SAMPLE_LABEL).toBe("Sample reading");
    expect([...sample.querySelectorAll("p")].map((p) => p.textContent)).toEqual([sampleEn("tarot")?.setup, sampleEn("tarot")?.paragraphs[0]]);
    const buy = await within(lock).findByRole("link", { name: "Get the full reading · $3.99" });
    expect(buy.getAttribute("href")).toBe(CHECKOUT);
    expect(screen.queryByRole("button", { name: tarot.result.open })).toBeNull();
    expect(screen.getAllByRole("region", { name: tarot.result.lockTitle })).toHaveLength(1);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expect(container.querySelector("main")?.textContent).not.toMatch(SCORE);
    expectScopedLinks(container);
  });

  it("shows no buy button while sales are off (NEXT_PUBLIC_EN_SALES), only the not-on-sale line", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_SALES", "");
    seed({ ...ASKED, draw: DRAW });
    setAccountForTests(visitor);
    server({}, visitor);
    const { container } = await result();
    expect(await screen.findByText(pay.notOnSale)).toBeTruthy();
    expect(container.querySelector('a[href^="/en/pay/checkout"]')).toBeNull();
  });

  it("asks the account afresh on arrival: a purchase made a moment ago shows the open button, not the checkout", async () => {
    seed({ ...ASKED, draw: DRAW });
    setAccountForTests(visitor);
    const calls = server({}, member([{ orderId: "o1", productId: "tarot" }]));
    const { container } = await result();
    expect(await screen.findByRole("button", { name: tarot.result.open })).toBeTruthy();
    expect(calls.some(([url]) => url === "/api/me?locale=en" || url === "/api/me")).toBe(true);
    expect(container.querySelector('a[href^="/en/pay/checkout"]')).toBeNull();
  });

  it("opens with a purchase being opened right now (`opening`) instead of offering the checkout again", async () => {
    seed({ ...ASKED, draw: DRAW });
    const opening = withUser({ unused: [], opening: [{ productId: "tarot", currency: "paid", orderId: "o1" }] });
    setAccountForTests(opening);
    const calls = server({ "/api/tarot/reading": () => Response.json({ reading: READING, chapterToken: "chapter.token" }) }, opening);
    const { container } = await result();
    fireEvent.click(await screen.findByRole("button", { name: tarot.result.open }));
    expect(container.querySelector('a[href^="/en/pay/checkout"]')).toBeNull();
    expect(await screen.findByText(READING.verdict)).toBeTruthy();
    expect(calls.find(([url]) => url === "/api/tarot/reading")?.[1]).toMatchObject({ unlock: { method: "paid" } });
  });

  it("shows a held purchase as on hold: no open button and no checkout", async () => {
    seed({ ...ASKED, draw: DRAW });
    const held = withUser({ unused: [{ orderId: "o1", productId: "tarot", held: true }] });
    setAccountForTests(held);
    server({}, held);
    const { container } = await result();
    expect(await screen.findByText(pay.orders.held)).toBeTruthy();
    expect(screen.queryByRole("button", { name: tarot.result.open })).toBeNull();
    expect(container.querySelector('a[href^="/en/pay/checkout"]')).toBeNull();
  });

  it("after the checkout (?unlock=paid) an English tarot purchase opens the reading once: At a glance first, no score, the disclaimer and one next offer", async () => {
    seed({ ...ASKED, draw: DRAW });
    setAccountForTests(member([{ orderId: "o1", productId: "tarot" }]));
    const calls = server({ "/api/tarot/reading": () => Response.json({ reading: READING, chapterToken: "chapter.token", readingId: READING_ID }) });
    const { container } = await result({ unlock: "paid" });
    expect(await screen.findByText(READING.verdict)).toBeTruthy();
    // After the reading the account is asked again (refreshAccount): only the reading call is checked here.
    expect(calls.filter(([url]) => url === "/api/tarot/reading")).toEqual([
      [
        "/api/tarot/reading",
        {
          locale: "en",
          drawToken: DRAW.drawToken,
          input: { topicId: "money", whoId: "me", whenId: "week", question: QUESTION, conditions: [] },
          unlock: { method: "paid" },
        },
      ],
    ]);
    const glance = screen.getByRole("region", { name: tarot.result.glance });
    expect(glance.textContent).toContain(READING.verdict);
    expect(container.textContent).toContain(READING.observation.body);
    expect(container.textContent).toContain(pay.disclaimer);
    expect(screen.queryByRole("region", { name: tarot.result.lockTitle })).toBeNull();
    expect(screen.queryByRole("figure", { name: SAMPLE_LABEL })).toBeNull();
    // Kept in the account (the settlement's readingId): reachable after this tab closes.
    expect(screen.getByRole("link", { name: tarot.result.kept }).getAttribute("href")).toBe(`/en/chapter/${READING_ID}`);
    const offers = [...container.querySelectorAll("a[href]")].filter((a) => /\/en\/(?:premium|pay)\//.test(a.getAttribute("href") ?? ""));
    expect(offers.map((a) => a.getAttribute("href"))).toEqual([OFFER]);
    expect(screen.getByText(products["tarot-deep"].name)).toBeTruthy();
    expect(container.querySelector("main")?.textContent).not.toMatch(SCORE);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
    expect(stored()?.opened).toMatchObject({ reading: { verdict: READING.verdict }, care: false, chapterToken: "chapter.token", turns: [], remaining: 3, readingId: READING_ID });
    expect(typeof stored()?.opened.openedAt).toBe("number");
    // The follow-up questions open with the reading, three of them, between the reading and the disclaimer.
    const box = screen.getByRole("region", { name: followup.title });
    expect(box.textContent).toContain("Questions left for this reading: 3");
    const observation = screen.getByText(READING.observation.body);
    const disclaimer = screen.getByText(pay.disclaimer);
    expect(observation.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box.compareDocumentPosition(disclaimer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("sends lock_view, reading_open and next_offer_click for tarot, only once the visitor allowed analytics (plan 9.2)", async () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    // no consent: the lock is on screen and nothing is sent
    seed({ ...ASKED, draw: DRAW });
    setAccountForTests(visitor);
    server({}, visitor);
    await result();
    await screen.findByRole("region", { name: tarot.result.lockTitle });
    expect(gtag).not.toHaveBeenCalled();
    cleanup();

    chooseAnalytics("granted", false);
    setAccountForTests(visitor);
    server({}, visitor);
    await result();
    await screen.findByRole("region", { name: tarot.result.lockTitle });
    expect(gtag.mock.calls).toEqual([["event", "lock_view", { item_id: "tarot", locale: "en" }]]);
    cleanup();
    gtag.mockClear();

    // the purchase opens the reading: reading_open, then a click on the one next offer
    window.sessionStorage.clear();
    seed({ ...ASKED, draw: DRAW });
    setAccountForTests(member([{ orderId: "o1", productId: "tarot" }]));
    server({ "/api/tarot/reading": () => Response.json({ reading: READING, chapterToken: "chapter.token", readingId: READING_ID }) });
    const { container } = await result({ unlock: "paid" });
    await screen.findByText(READING.verdict);
    expect(gtag.mock.calls.filter(([, name]) => name === "reading_open")).toEqual([["event", "reading_open", { item_id: "tarot", locale: "en" }]]);
    // the lock was only on screen while ?unlock=paid opened the purchase: not a lock view (review N1)
    expect(gtag.mock.calls.filter(([, name]) => name === "lock_view")).toEqual([]);
    container.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(container.querySelector(`a[href="${OFFER}"]`)!);
    expect(gtag.mock.calls.at(-1)).toEqual(["event", "next_offer_click", { item_id: "tarot-deep", locale: "en" }]);
    expect(JSON.stringify(gtag.mock.calls)).not.toMatch(/email|@/);
    delete window.gtag;
    window.localStorage.clear();
  });

  it("?unlock=paid: no lock_view while the purchase is being opened, one when none is found; reading_open once per reading id (review N1, S5)", async () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    chooseAnalytics("granted", false);
    const named = (name: string) => gtag.mock.calls.filter(([, event]) => event === name);
    try {
      // opened twice (the same account copy answered both times): counted once, and the lock never counted as viewed
      for (let round = 0; round < 2; round += 1) {
        window.sessionStorage.clear();
        seed({ ...ASKED, draw: DRAW });
        setAccountForTests(member([{ orderId: "o1", productId: "tarot" }]));
        server({ "/api/tarot/reading": () => Response.json({ reading: READING, chapterToken: "chapter.token", readingId: READING_ID }) });
        await result({ unlock: "paid" });
        await screen.findByText(READING.verdict);
        cleanup();
      }
      expect(named("lock_view")).toEqual([]);
      expect(named("reading_open")).toEqual([["event", "reading_open", { item_id: "tarot", locale: "en" }]]);
      // back from the checkout with no purchase in the account: the buyer is looking at the lock
      window.sessionStorage.clear();
      seed({ ...ASKED, draw: DRAW });
      setAccountForTests(member());
      server({}, member());
      await result({ unlock: "paid" });
      await screen.findByRole("region", { name: tarot.result.lockTitle });
      await waitFor(() => expect(named("lock_view")).toEqual([["event", "lock_view", { item_id: "tarot", locale: "en" }]]));
    } finally {
      delete window.gtag;
      window.localStorage.clear();
    }
  });

  it("takes follow-up questions under the opened reading: each answer shows, the count goes down and the next one asks with the new token, until none are left", async () => {
    seed({ ...ASKED, draw: DRAW, opened: { reading: READING, care: false, chapterToken: "chapter.token", openedAt: Date.now(), turns: [], remaining: 2, readingId: READING_ID } });
    setAccountForTests(member());
    const answers = [
      { answer: "Start with the subscriptions you forgot about.", chapterToken: "chapter.token.2", remaining: 1 },
      { answer: "Keep one small treat a week.", chapterToken: "chapter.token.3", remaining: 0 },
    ];
    let asked = 0;
    const calls = server({ "/api/followup": () => Response.json(answers[asked++]) });
    const { container } = await result();
    const box = await screen.findByRole("region", { name: followup.title });
    expect(box.textContent).toContain("Questions left for this reading: 2");
    // The reading's own suggestion fills the box.
    fireEvent.click(within(box).getByRole("button", { name: READING.followUps[0] }));
    expect((within(box).getByLabelText(followup.label) as HTMLTextAreaElement).value).toBe(READING.followUps[0]);
    fireEvent.click(within(box).getByRole("button", { name: followup.ask }));
    expect(await within(box).findByText(answers[0]!.answer)).toBeTruthy();
    expect(box.querySelector("ol")?.textContent).toContain(READING.followUps[0]);
    expect(box.textContent).toContain("Questions left for this reading: 1");
    expect(stored()?.opened).toMatchObject({ chapterToken: "chapter.token.2", remaining: 1, turns: [{ question: READING.followUps[0], answer: answers[0]!.answer }] });

    fireEvent.change(within(box).getByLabelText(followup.label), { target: { value: "And next month?" } });
    fireEvent.click(within(box).getByRole("button", { name: followup.ask }));
    expect(await within(box).findByText(answers[1]!.answer)).toBeTruthy();
    expect(calls.filter(([url]) => url === "/api/followup").map(([, body]) => body)).toEqual([
      { chapterToken: "chapter.token", reading: READING, question: READING.followUps[0], readingId: READING_ID },
      { chapterToken: "chapter.token.2", reading: READING, question: "And next month?", readingId: READING_ID },
    ]);
    // None left: the box closes with the used-up line; the turns stay.
    expect(within(box).queryByLabelText(followup.label)).toBeNull();
    expect(within(box).queryByRole("button", { name: followup.ask })).toBeNull();
    expect(box.textContent).toContain(followup.usedUp);
    expect(stored()?.opened).toMatchObject({ chapterToken: "chapter.token.3", remaining: 0, readingId: READING_ID });
    expect(stored()?.opened.turns).toHaveLength(2);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("keeps the follow-up box closed when none are left, and 7 days after the reading opened (its token's lifetime)", async () => {
    seed({ ...ASKED, draw: DRAW, opened: { reading: READING, care: false, chapterToken: "chapter.token", openedAt: Date.now(), turns: [], remaining: 0 } });
    setAccountForTests(member());
    server({});
    await result();
    let box = await screen.findByRole("region", { name: followup.title });
    expect(within(box).queryByLabelText(followup.label)).toBeNull();
    expect(box.textContent).toContain(followup.usedUp);
    cleanup();

    const eightDays = 8 * 24 * 60 * 60 * 1000;
    seed({ ...ASKED, draw: DRAW, opened: { reading: READING, care: false, chapterToken: "chapter.token", openedAt: Date.now() - eightDays, turns: [], remaining: 3 } });
    await result();
    box = await screen.findByRole("region", { name: followup.title });
    expect(within(box).queryByLabelText(followup.label)).toBeNull();
    expect(box.textContent).toContain("Follow-up questions close 7 days after a reading is written.");
  });

  it("closes the follow-up box when the server says the chapter takes no more (BETA_LIMIT for the chapter), worded in English", async () => {
    // A kept id that is not an account id is dropped, and the question goes without one.
    seed({ ...ASKED, draw: DRAW, opened: { reading: READING, care: false, chapterToken: "chapter.token", openedAt: Date.now(), turns: [], remaining: 3, readingId: "../not-an-id" } });
    setAccountForTests(member());
    const calls = server({ "/api/followup": () => Response.json({ code: "BETA_LIMIT", scope: "chapter", message: KOREAN_MESSAGE }, { status: 429 }) });
    const { container } = await result();
    const box = await screen.findByRole("region", { name: followup.title });
    fireEvent.change(within(box).getByLabelText(followup.label), { target: { value: "One more?" } });
    fireEvent.click(within(box).getByRole("button", { name: followup.ask }));
    await waitFor(() => expect(within(box).queryByLabelText(followup.label)).toBeNull());
    expect(box.textContent).toContain(followup.usedUp);
    expect(container.textContent).not.toContain(KOREAN_MESSAGE);
    expect(stored()?.opened).toMatchObject({ chapterToken: "chapter.token", remaining: 0, turns: [] });
    expect(stored()?.opened.readingId).toBeUndefined();
    expect(calls.filter(([url]) => url === "/api/followup").map(([, body]) => body)).toEqual([{ chapterToken: "chapter.token", reading: READING, question: "One more?" }]);
  });

  it("opens with the owner pass as `owner`, by the button", async () => {
    seed({ ...ASKED, draw: DRAW });
    setAccountForTests(owner);
    const calls = server({ "/api/tarot/reading": () => Response.json({ reading: READING, chapterToken: "chapter.token" }) }, owner);
    await result();
    fireEvent.click(await screen.findByRole("button", { name: tarot.result.open }));
    expect(await screen.findByText(READING.verdict)).toBeTruthy();
    expect(calls.find(([url]) => url === "/api/tarot/reading")?.[1]).toMatchObject({ unlock: { method: "owner" } });
    // Without the account copy's id there is nothing to link to.
    expect(screen.queryByRole("link", { name: tarot.result.kept })).toBeNull();
  });

  it("words each error by its code from api.json, never the server's Korean message; a refusal with care shows the helplines", async () => {
    const cases: Array<[number, Record<string, unknown>, string]> = [
      [402, { code: "NO_CREDIT", message: KOREAN_MESSAGE }, api.NO_CREDIT],
      [402, { code: "PAYMENT_REQUIRED", message: KOREAN_MESSAGE }, api.PAYMENT_REQUIRED],
      [400, { code: "BAD_TOKEN", message: KOREAN_MESSAGE }, api.BAD_TOKEN],
      [503, { message: KOREAN_MESSAGE }, api.UPSTREAM],
      [422, { code: "REFUSED", care: true, message: KOREAN_MESSAGE }, api.REFUSED],
    ];
    for (const [status, body, line] of cases) {
      seed({ ...ASKED, draw: DRAW });
      setAccountForTests(member([{ orderId: "o1", productId: "tarot" }]));
      server({ "/api/tarot/reading": () => Response.json(body, { status }) });
      const { container } = await result({ unlock: "paid" });
      expect((await screen.findByRole("alert")).textContent, String(body.code)).toBe(line);
      expect(container.textContent).not.toContain(KOREAN_MESSAGE);
      expect(screen.queryAllByRole("list", { name: /helplines|support lines/i }).length > 0, String(body.code)).toBe(body.care === true);
      cleanup();
      resetAccountForTests();
      window.sessionStorage.clear();
    }
  });

  it("keeps its copy free of Hangul, predictions, scores, fake urgency, gender guesses, vendor names and the prerelease word", () => {
    const strings = (node: unknown, where: string): Array<[string, string]> =>
      typeof node === "string" ? [[where, node]] : node !== null && typeof node === "object" ? Object.entries(node).flatMap(([key, value]) => strings(value, `${where}.${key}`)) : [];
    const BANS: ReadonlyArray<readonly [string, RegExp]> = [
      ["Hangul", HANGUL],
      ["prerelease", new RegExp(String.raw`\bb${"e"}ta\b`, "i")],
      ["vendor", /\b(?:Claude|Anthropic|GPT|OpenAI|Gemini|Dodo|Toss)\b/i],
      ["prediction", /\byou(?:'ll|’ll|\s+will)\b|\bwill\s+happen\b|\b(?:is|are|am)\s+going\s+to\b|\bguarantee|\bdestin(?:ed|y)\b|\bcertain\s+to\b|\bpredict|\bforecast|\bprophe|\bfortune/i],
      ["score", SCORE],
      ["urgency", /\bonly\s+\d+\s+left\b|\bhurry\b|\blimited[- ]time\b|\bcountdown\b|\bends\s+(?:in|soon)\b|\bwas\s+\$/i],
      ["gender", /\b(?:he|she|him|his|her|hers)\b/i],
    ];
    const found = strings(tarot, "tarot").flatMap(([where, text]) => BANS.filter(([, ban]) => ban.test(text)).map(([name]) => `${where}: ${name}`));
    expect(found).toEqual([]);
  });
});
