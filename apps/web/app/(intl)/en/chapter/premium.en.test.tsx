// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeepTarotReadingIntlSchema, MatchReadingIntlSchema, NewYearReadingIntlSchema, TarotReadingIntlSchema } from "@/lib/ai/schemasIntl";
import api from "@/lib/i18n/messages/en/api.json";
import chapterCopy from "@/lib/i18n/messages/en/chapter.json";
import followupCopy from "@/lib/i18n/messages/en/followup.json";
import { keepMatchChapter, readMatchChapter } from "@/components/followup-en/matchDevice";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnChapter, type EnChapterProps } from "./[id]/EnChapter";

/**
 * The premium readings in the English chapter (plan 2026-12-07 task 8.4): the 2027 reading (a theme and a step for every
 * month), compatibility (each theme's clash and care) and deep tarot, each from a payload of its English shape
 * (lib/ai/schemasIntl.ts, checked below so the fixtures cannot drift from it). No PDF, share or partner screen in v1;
 * one next offer at most: 2027 ↔ compatibility, none after deep tarot.
 */

const ID = "zyxwvutsrq9876543210";
const HANGUL = /\p{Script=Hangul}/u;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const section = (heading: string) => ({ heading, body: `${heading}: a paragraph in plain words.` });

const NEWYEAR = {
  title: "2027: a year for finishing what matters",
  overview: section("The year as a whole"),
  luck: section("Your 10-year Luck Pillar"),
  areas: { heading: "Areas of life", work: section("Work"), money: section("Money"), relations: section("Relationships"), health: section("Health and rest") },
  months: MONTHS.map((name, i) => ({ month: i + 1, heading: name, theme: `${name} theme: pace`, step: `${name} step: plan one quiet evening` })),
  closing: section("How to carry the year"),
  observation: section("One sign to check"),
  followUps: ["How can I rest more?"],
};

const MATCH = {
  dayMasters: section("Your two Day Masters"),
  elements: section("How your elements meet"),
  pillars: section("Your two Day Branches"),
  luck: section("The years ahead in your charts"),
  themes: ["Plans", "Money", "Rest", "Family"].map((name) => ({ heading: name, clash: `${name}: you two often want different speeds.`, care: `${name}: agree on one step before deciding.` })),
  together: section("Ways to treat each other"),
  avoid: section("What to go easy on"),
  action: section("One thing to try together"),
  observation: section("A sign to notice"),
  followUps: [],
};

const DEEP = {
  verdict: "The question asks for patience more than a fast answer.",
  positions: Array.from({ length: 10 }, (_, i) => ({ position: `Position ${i + 1}`, cardId: `major-${String(i).padStart(2, "0")}`, heading: `Card heading ${i + 1}`, body: `Position ${i + 1} body.` })),
  crossing: section("What crosses you"),
  axes: { heading: "The two lines", vertical: section("From root to crown"), horizontal: section("From past to near future") },
  staff: section("The staff"),
  timing: section("Pace"),
  action: section("One thing to try"),
  observation: section("A sign to notice"),
  followUps: [],
};

const TAROT = {
  verdict: "This asks for one honest talk more than a quick fix.",
  cards: ["Past", "Present", "Near future"].map((position, i) => ({ position, cardId: `major-0${i}`, heading: `${position} card`, body: `${position}: what the card shows.` })),
  connection: section("How the three cards connect"),
  timing: section("Pace"),
  scenarios: { heading: "Two ways it could go", items: [{ label: "If you speak first", body: "A calmer week." }, { label: "If you wait", body: "More guessing." }] },
  messages: { heading: "Words you could use", items: ["I want to understand you.", "Can we talk tonight?"], hint: "Say it plainly." },
  avoid: { heading: "Worth avoiding", items: ["Texting late at night."] },
  alternatives: section("Other ways to look at it"),
  action: section("One thing to try this week"),
  observation: section("A sign to notice"),
  followUps: ["How do I start the talk?"],
};

const BIRTH = { calendar: "solar", year: 1991, month: 7, day: 2, isLeapMonth: false, timeKnown: true, hour: 8, minute: 30, gender: "male", placeId: "my-kuala-lumpur" };
const base = { chapterToken: "", createdAt: Date.parse("2026-12-11T01:00:00Z"), turns: [], followUpsLeft: 3 };
const CHAPTERS = {
  "newyear-2027": { ...base, kind: "newyear-2027", birth: BIRTH, title: NEWYEAR.title, reading: NEWYEAR },
  match: { ...base, kind: "match", relation: "lover", partnerLabel: "Sam", me: { birth: BIRTH }, reading: MATCH },
  tarot: { ...base, kind: "tarot", question: "How do I mend things with my friend?", conditions: [], note: "", cards: TAROT.cards.map(({ position, cardId }) => ({ position, cardId, orientation: "upright" })), reading: TAROT },
  "tarot-deep": { ...base, kind: "tarot-deep", question: "Should I take the course?", conditions: [], note: "", cards: DEEP.positions.map((p) => ({ position: p.position, cardId: p.cardId, orientation: "upright" })), reading: DEEP },
} as const;

const props = (): EnChapterProps => ({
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
    signIn: "/en/login",
    contact: "/en/contact",
    offers: { match: "/en/premium/match", "newyear-2027": "/en/premium/newyear-2027", "tarot-deep": "/en/premium/deep-tarot" },
  },
  followUpCopy: followupCopy,
  errors: api,
});

function serve(chapter: unknown, createdAt: number = base.createdAt) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: ID, createdAt, chapter })));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("premium readings in the English chapter (plan 2026-12-07 task 8.4)", () => {
  it("uses fixtures of the English reading shapes", () => {
    expect(NewYearReadingIntlSchema.safeParse(NEWYEAR).success).toBe(true);
    expect(MatchReadingIntlSchema.safeParse(MATCH).success).toBe(true);
    expect(DeepTarotReadingIntlSchema.safeParse(DEEP).success).toBe(true);
    expect(TarotReadingIntlSchema.safeParse(TAROT).success).toBe(true);
  });

  it("each opens with At a glance, from sentences the reading wrote under English labels (design 8); deep tarot's key line is named", async () => {
    const cases = [
      ["newyear-2027", [["Your year in brief", NEWYEAR.overview.body], ["How to carry the year", NEWYEAR.closing.body], ["A sign to notice", NEWYEAR.observation.body]]],
      ["match", [["For the two of you", MATCH.together.body], ["Worth avoiding", MATCH.avoid.body], ["Something to try", MATCH.action.body], ["A sign to notice", MATCH.observation.body]]],
      ["tarot-deep", [["In one line", DEEP.verdict], ["Something to try", DEEP.action.body], ["A sign to notice", DEEP.observation.body]]],
      ["tarot", [["In one line", TAROT.verdict], ["Something to try", TAROT.action.body], ["A sign to notice", TAROT.observation.body]]],
    ] as const;
    for (const [kind, rows] of cases) {
      serve(CHAPTERS[kind]);
      render(<EnChapter {...props()} />);
      const glance = await screen.findByRole("region", { name: "At a glance" });
      expect(screen.getAllByRole("heading", { level: 2 })[0]?.textContent, kind).toBe("At a glance");
      expect([...glance.querySelectorAll("dt")].map((dt) => dt.textContent), kind).toEqual(rows.map(([term]) => term));
      expect([...glance.querySelectorAll("dd")].map((dd) => dd.textContent), kind).toEqual(rows.map(([, text]) => text));
      cleanup();
    }
  });

  it("first sentences only, when a paragraph has more than one", async () => {
    serve({ ...CHAPTERS.tarot, reading: { ...TAROT, action: { heading: "Try", body: "Write one line first. Then send it in the morning." } } });
    render(<EnChapter {...props()} />);
    const glance = await screen.findByRole("region", { name: "At a glance" });
    expect(within(glance).getByText("Write one line first.")).toBeTruthy();
    expect(within(glance).queryByText(/send it in the morning/)).toBeNull();
  });

  it("the three-card tarot reading from the account: the question, the cards, the reading's sections, follow-ups and the offer of deep tarot", async () => {
    const createdAt = Date.now() - 24 * 60 * 60 * 1000;
    serve({ ...CHAPTERS.tarot, chapterToken: "tt", createdAt }, createdAt);
    const { container } = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "Tarot reading" });
    expect(screen.getByText("How do I mend things with my friend?")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Your cards" })).getAllByRole("listitem")).toHaveLength(3);
    for (const heading of ["How the three cards connect", "Two ways it could go", "Words you could use", "Worth avoiding", "Other ways to look at it"]) {
      expect(screen.getByRole("heading", { level: 2, name: heading })).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: "How do I start the talk?" })).toBeTruthy();
    const offers = [...container.querySelectorAll("[data-next-offer]")];
    expect(offers.map((o) => o.getAttribute("data-next-offer"))).toEqual(["tarot-deep"]);
    expect(within(offers[0] as HTMLElement).getByRole("link").getAttribute("href")).toBe("/en/premium/deep-tarot");
    expect(container.textContent).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("a tarot reading takes follow-ups for 7 days, as saju does", async () => {
    const createdAt = Date.now() - 8 * 24 * 60 * 60 * 1000;
    serve({ ...CHAPTERS.tarot, chapterToken: "tt" }, createdAt);
    render(<EnChapter {...props()} />);
    expect(await screen.findByText("Follow-up questions close 7 days after a reading is written.")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("the 2027 reading: its title, the year, and every month with its theme to watch and its step to try; the offer is compatibility", async () => {
    serve(CHAPTERS["newyear-2027"]);
    const { container } = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: NEWYEAR.title });
    expect(screen.getByText("Your 2027: themes to watch")).toBeTruthy();
    const months = within(screen.getByRole("region", { name: "Month by month" })).getAllByRole("listitem");
    expect(months).toHaveLength(12);
    months.forEach((month, i) => {
      expect(within(month).getByRole("heading", { level: 3 }).textContent).toBe(MONTHS[i]);
      expect(within(month).getByText("Theme to watch")).toBeTruthy();
      expect(within(month).getByText(`${MONTHS[i]} theme: pace`)).toBeTruthy();
      expect(within(month).getByText("Something to try")).toBeTruthy();
      expect(within(month).getByText(`${MONTHS[i]} step: plan one quiet evening`)).toBeTruthy();
    });
    for (const heading of ["The year as a whole", "Areas of life", "How to carry the year", "One sign to check"]) expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    expect(screen.getByText("For entertainment and self-reflection.")).toBeTruthy();
    const offers = container.querySelectorAll("[data-next-offer]");
    expect([...offers].map((o) => o.getAttribute("data-next-offer"))).toEqual(["match"]);
    expect(container.textContent).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("compatibility: both charts' sections and each theme's clash and care, with whom; the offer is the 2027 reading", async () => {
    serve(CHAPTERS.match);
    const { container } = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "Compatibility: how you two work together" });
    expect(screen.getByText("With Sam")).toBeTruthy();
    const themes = within(screen.getByRole("region", { name: "Themes for the year" })).getAllByRole("listitem");
    expect(themes).toHaveLength(4);
    for (const theme of themes) {
      expect(within(theme).getByText("Where you two tend to clash")).toBeTruthy();
      expect(within(theme).getByText("How to treat each other")).toBeTruthy();
    }
    expect(screen.getByText("Plans: agree on one step before deciding.")).toBeTruthy();
    for (const heading of ["Your two Day Masters", "How your elements meet", "One thing to try together", "A sign to notice"]) expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    expect([...container.querySelectorAll("[data-next-offer]")].map((o) => o.getAttribute("data-next-offer"))).toEqual(["newyear-2027"]);
    // No partner screen, share or PDF in v1.
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.textContent).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("deep tarot: the question, the verdict, the ten positions and the closing sections, and no offer", async () => {
    serve(CHAPTERS["tarot-deep"]);
    const { container } = render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "Deep tarot (10-card Celtic Cross)" });
    expect(screen.getByText("Should I take the course?")).toBeTruthy();
    expect(screen.getByText(DEEP.verdict)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "The ten cards" })).getAllByRole("listitem")).toHaveLength(10);
    for (const heading of ["What crosses you", "The two lines", "From root to crown", "The staff", "One thing to try"]) expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    expect(screen.getByText("For entertainment and self-reflection.")).toBeTruthy();
    expect(container.querySelector("[data-next-offer]")).toBeNull();
    expect(container.textContent).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("a premium payload that does not have its English shape says it can't be shown", async () => {
    serve({ ...CHAPTERS["newyear-2027"], reading: { ...NEWYEAR, months: [{ month: 1, heading: "January", theme: "only a theme" }] } });
    render(<EnChapter {...props()} />);
    await screen.findByRole("heading", { level: 1, name: "We couldn't show this reading" });
  });
});

describe("follow-up questions on the premium readings (plan 2026-12-07 tasks 6.13, 8.4)", () => {
  afterEach(() => localStorage.clear());

  it("the 2027 reading and deep tarot ask with the account's token, the reading's id and the 30 days of a premium chapter", async () => {
    const createdAt = Date.now() - 20 * 24 * 60 * 60 * 1000;
    const asked: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).startsWith("/api/readings/en")) return Response.json({ id: ID, createdAt, chapter: { ...CHAPTERS["newyear-2027"], chapterToken: "ny", createdAt } });
        asked.push(JSON.parse(String(init?.body)));
        return Response.json({ kind: "clarify", answer: "Plan the quiet evening early.", chapterToken: "ny2", remaining: 2 });
      }),
    );
    render(<EnChapter {...props()} />);
    fireEvent.click(await screen.findByRole("button", { name: "How can I rest more?" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await screen.findByText("Plan the quiet evening early.");
    expect(asked).toEqual([{ chapterToken: "ny", reading: NEWYEAR, question: "How can I rest more?", readingId: ID }]);
  });

  it("compatibility from the account alone takes no questions here, and says why (the other person's birth stays where it was written)", async () => {
    const createdAt = Date.now();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: ID, createdAt, chapter: { ...CHAPTERS.match, createdAt } })));
    render(<EnChapter {...props()} />);
    expect(await screen.findByText(followupCopy.deviceOnly)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("compatibility in the browser it was written in asks with its kept token and reading, without the account id, and keeps the turn there", async () => {
    const createdAt = Date.now();
    keepMatchChapter(ID, { chapterToken: "mt", reading: MATCH, turns: [], createdAt });
    const asked: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).startsWith("/api/readings/en")) return Response.json({ id: ID, createdAt, chapter: { ...CHAPTERS.match, createdAt } });
        asked.push(JSON.parse(String(init?.body)));
        return Response.json({ kind: "clarify", answer: "Agree on one plan a week.", chapterToken: "mt2", remaining: 2 });
      }),
    );
    render(<EnChapter {...props()} />);
    fireEvent.change(await screen.findByRole("textbox", { name: "Your question" }), { target: { value: "How do we plan?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await screen.findByText("Agree on one plan a week.");
    expect(asked).toEqual([{ chapterToken: "mt", reading: MATCH, question: "How do we plan?" }]);
    expect(readMatchChapter(ID)).toMatchObject({ chapterToken: "mt2", turns: [{ question: "How do we plan?", answer: "Agree on one plan a week." }], followUpsLeft: 2 });
  });
});
