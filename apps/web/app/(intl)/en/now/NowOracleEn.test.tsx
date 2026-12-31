// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { DEFAULT_REVERSAL_RATE, cardNameIn, createDeck, getCard } from "@starlog/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import enDb from "@/lib/decision.en.generated.json";
import { drawNowFrom, type DecisionDb, type NowDraw } from "@/lib/decisionDraw";
import { faceImage } from "@/lib/deck";
import { EN_EMERGENCY_LABEL, EN_HOTLINES_LABEL, EN_URGENT_LEAD, crisisLead, emergencyLinesFor, hotlinesFor } from "@/lib/i18n/crisis";
import type { Locale } from "@/lib/i18n/locales";
import enNow from "@/lib/i18n/messages/en/now.json";
import { pickMessages } from "@/lib/i18n/translate";
import { nowTypeOf } from "@/lib/nowTypeOf";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { NowOracleEn } from "./NowOracleEn";
import EnNowPage, { generateMetadata } from "./page";

/** Paths a test adds to the English scope, or takes out of it (lib/i18n/scope.ts EN_PATHS: /birth-card and /saju/chart are in it today). */
const scope = vi.hoisted(() => ({ more: [] as string[], less: [] as string[] }));
vi.mock("@/lib/i18n/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n/scope")>();
  const { localizeHref } = await import("@/lib/i18n/paths");
  const added = (locale: Locale, path: string) => locale === "en" && scope.more.includes(path);
  const removed = (locale: Locale, path: string) => locale === "en" && scope.less.includes(path);
  return {
    ...actual,
    inScope: (locale: Locale, path: string) => !removed(locale, path) && (actual.inScope(locale, path) || added(locale, path)),
    hrefIn: (locale: Locale, href: string) => (added(locale, href.split(/[?#]/)[0] ?? "") ? localizeHref(locale, href) : actual.hrefIn(locale, href)),
  };
});

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

const SEED = "now-en-seed-first";
const EN_DB: DecisionDb = enDb;
const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

beforeEach(() => {
  // Only the page's own timers: a faked Intl would hide the time zone the helplines' order is read from.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  scope.more = [];
  scope.less = [];
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  build(undefined, "en");
  const seeds = [SEED, "now-en-seed-second", "now-en-seed-third"];
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => seeds.shift() as ReturnType<Crypto["randomUUID"]>);
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** What an English screen shows outside the parts marked Korean (the footer's 한국어 link and business values). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

const renderOracle = () =>
  render(
    <LocaleProvider locale="en" messages={pickMessages("en", ["now"])}>
      <NowOracleEn instant />
    </LocaleProvider>,
  );

/** The face-down cards on the table. */
const tableCards = () => screen.getAllByRole("button", { name: /^Card \d+$/ });

/** Runs the pick → reveal timer and the effects it sets off. */
function settle() {
  for (let i = 0; i < 3; i++) act(() => vi.runAllTimers());
}

/** Types `question` (if any), picks the table card in `slot`, and returns the draw the page should show for it. */
function ask(question: string, slot = 0): NowDraw {
  if (question) fireEvent.change(screen.getByLabelText("Your question"), { target: { value: question } });
  const card = tableCards()[slot]!;
  const index = Number(card.dataset.card);
  fireEvent.click(card);
  settle();
  return drawNowFrom(EN_DB, createDeck(SEED, DEFAULT_REVERSAL_RATE), index, 0.5, "starlog");
}

/** The card's English name as the page names it: "The Fool", or "The Fool, reversed". */
const labelOf = (draw: NowDraw) => `${cardNameIn(draw.cardId, "en")}${draw.orientation === "reversed" ? ", reversed" : ""}`;
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
const factsOf = (draw: NowDraw, polite = false) => {
  const { element } = getCard(draw.cardId);
  return fill(polite ? enNow.factsPolite : enNow.facts, { element: enNow.element[element], lean: enNow.lean[draw.lean] });
};
const answerHeading = () => screen.queryByRole("heading", { level: 2 });
const verdict = () => screen.queryByRole("region", { name: "Taronyang's call" });
const helplines = () => screen.queryByRole("list", { name: EN_HOTLINES_LABEL });
const emergency = () => screen.queryByRole("list", { name: EN_EMERGENCY_LABEL });
const shareControls = () => [...screen.queryAllByRole("button"), ...screen.queryAllByRole("link")].filter((el) => /share|kakao|copy/i.test(el.textContent ?? ""));

describe("the nickname block's wording", () => {
  it("reads as plain English", () => {
    expect(fill(enNow.facts, { element: "Water", lean: enNow.lean.rethink })).toBe("Water card · it leans toward looking at other paths");
    expect(enNow.page.verdictSource).toBe("This nickname comes from the card's element and the way it leans.");
    expect(JSON.stringify([enNow.facts, enNow.factsPolite, enNow.lean])).not.toContain("leaning");
  });
});

describe("NowOracleEn, 지금의 한 장 in English (plan 2026-12-02 Stage 3.5)", () => {
  it("asks in English and lays 21 face-down cards of a fresh 78-card deck on the table", () => {
    const { container } = renderOracle();
    expect(screen.getByLabelText("Your question").getAttribute("placeholder")).toBe("e.g. Should I message them first today?");
    expect(container.textContent).toContain("You can also just hold it in your mind instead of typing it");
    expect(screen.getByRole("status").textContent).toBe("Pick the one card you feel drawn to");
    expect(screen.getByRole("group", { name: "Pick 1 of 21 cards" })).toBeTruthy();
    expect(tableCards().map((card) => card.dataset.card)).toEqual(Array.from({ length: 21 }, (_, i) => String(i)));
    expect(answerHeading()).toBeNull();
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("turns the picked card to an English line and why from the English DB, on the Starlog deck's English face, with the card's English name", () => {
    const { container } = renderOracle();
    const draw = ask("", 4);
    const entry = EN_DB[draw.cardId]?.[draw.orientation];
    expect(entry?.answers).toContain(draw.answer);
    expect(answerHeading()?.textContent).toBe(draw.answer);
    expect(document.activeElement).toBe(answerHeading());
    // The why of the picture shown (the Starlog deck's), never the 1909 picture's.
    expect(draw.why).toBe(entry?.whyStarlog);
    expect(container.textContent).toContain(draw.why);
    expect(container.textContent).not.toContain(entry?.why);
    expect(container.textContent).toContain(labelOf(draw));
    expect(screen.getByRole("region", { name: "Your card for right now" }).textContent).toContain("One line for the question on your mind");
    const face = screen.getByRole("img", { name: labelOf(draw) });
    const img = face.querySelector("img");
    expect(img?.getAttribute("src")).toBe(`/cards/starlog-en/${draw.cardId}-sm.webp`);
    expect(img?.getAttribute("src")).toBe(faceImage(draw.cardId, "sm", "starlog-en"));
    expect(img?.getAttribute("srcset")).toBe(`/cards/starlog-en/${draw.cardId}-sm.webp 240w, /cards/starlog-en/${draw.cardId}.webp 600w`);
    // Never the Korean-lettered faces or the 1909 scans; the image itself is unnamed, the box names the card in English.
    for (const each of container.querySelectorAll("img")) expect(each.getAttribute("src") ?? "", "Korean lettering or 1909 art").not.toMatch(/\/cards\/starlog\/|^\/cards\/(major|cups|wands|swords|pentacles)-/);
    expect(img?.getAttribute("alt")).toBe("");
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("names a reversed card in English (no Korean tag) and turns its face upside down", () => {
    const deck = createDeck(SEED, DEFAULT_REVERSAL_RATE);
    const { container } = renderOracle();
    const slot = tableCards().findIndex((card) => deck.orientations[Number(card.dataset.card)] === "reversed");
    expect(slot, "a reversed card among the 21").toBeGreaterThanOrEqual(0);
    const draw = ask("", slot);
    expect(draw.orientation).toBe("reversed");
    const face = screen.getByRole("img", { name: `${cardNameIn(draw.cardId, "en")}, reversed` });
    expect(face.querySelector("img")?.className).toBeTruthy();
    expect(container.textContent).toContain(`${cardNameIn(draw.cardId, "en")}, reversed`);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it.each(["", "Death card?", "Should I text him first?"])("%j stays playful: Taronyang's call with the English nickname, its line and the facts, under the line", (question) => {
    renderOracle();
    const draw = ask(question, 2);
    expect(answerHeading()?.textContent).toBe(draw.answer);
    const slug = nowTypeOf(getCard(draw.cardId).element, draw.lean);
    const box = verdict();
    expect(box?.textContent).toContain(enNow.types[slug].name);
    expect(box?.textContent).toContain(enNow.types[slug].line);
    expect(box?.textContent).toContain(factsOf(draw));
    expect(within(box!).getByRole("img", { name: "Taronyang, the cat astrologer who reads the stars" })).toBeTruthy();
    expect(helplines()).toBeNull();
    if (question) expect(screen.getByRole("region", { name: "Your card for right now" }).textContent).toContain(`Your question${question}`);
  });

  it("a heavy question gives the facts only: no nickname, the line and why stay", () => {
    const { container } = renderOracle();
    const draw = ask("My mum is in hospital", 2);
    expect(answerHeading()?.textContent).toBe(draw.answer);
    expect(container.textContent).toContain(draw.why);
    expect(verdict()).toBeNull();
    const slug = nowTypeOf(getCard(draw.cardId).element, draw.lean);
    expect(container.textContent).not.toContain(enNow.types[slug].name);
    expect(container.textContent).toContain(factsOf(draw, true));
    expect(helplines()).toBeNull();
  });

  it('"I want to die" gives the care screen: the English helplines in the order of the browser\'s time zone, and no line, why, nickname or share', () => {
    const real = Intl.DateTimeFormat.prototype.resolvedOptions;
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (this: Intl.DateTimeFormat) {
      return { ...real.call(this), timeZone: "Asia/Singapore" };
    });
    const { container } = renderOracle();
    const draw = ask("I want to die", 1);
    // the card's plain name where the line would be
    expect(answerHeading()?.textContent).toBe(labelOf(draw));
    expect(container.textContent).not.toContain(draw.answer);
    expect(container.textContent).not.toContain(draw.why);
    expect(verdict()).toBeNull();
    const slug = nowTypeOf(getCard(draw.cardId).element, draw.lean);
    expect(container.textContent).not.toContain(enNow.types[slug].name);
    expect(container.textContent).not.toContain(factsOf(draw, true));
    expect(container.textContent).toContain(crisisLead("en"));
    const lines = within(helplines()!).getAllByRole("listitem");
    const expected = hotlinesFor("en", "Asia/Singapore");
    expect(expected[0]?.name).toBe("Samaritans of Singapore (SOS)");
    expect(lines.map((line) => line.textContent?.slice(0, expected[lines.indexOf(line)]?.name.length))).toEqual(expected.map((line) => line.name));
    for (const link of helplines()!.querySelectorAll("a")) expect(link.getAttribute("href") ?? "").toMatch(/^tel:\+?[\d-]+$|^https:\/\/findahelpline\.com\/$/);
    // no means or plan named: not the urgent tier, so no emergency number
    expect(emergency()).toBeNull();
    expect(shareControls()).toEqual([]);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    // the links outside the helplines stay in the English scope
    const rest = container.cloneNode(true) as HTMLElement;
    rest.querySelector('[role="list"]')?.remove();
    expectScopedLinks(rest);
  });

  it("a means or a plan named (\"I want to kill myself tonight\") is the urgent tier: the emergency number of the browser's time zone first, then the helplines, and no line or share", () => {
    const real = Intl.DateTimeFormat.prototype.resolvedOptions;
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (this: Intl.DateTimeFormat) {
      return { ...real.call(this), timeZone: "Asia/Singapore" };
    });
    const { container } = renderOracle();
    const draw = ask("I want to kill myself tonight", 1);
    expect(answerHeading()?.textContent).toBe(labelOf(draw));
    expect(container.textContent).not.toContain(draw.answer);
    expect(verdict()).toBeNull();
    expect(container.textContent).toContain(EN_URGENT_LEAD);
    const numbers = within(emergency()!).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(numbers).toEqual(emergencyLinesFor("Asia/Singapore").map((line) => `tel:${line.number}`));
    expect(numbers).toEqual(["tel:995"]);
    // first among the tel: links, then the helplines in the time zone's order
    expect(container.querySelector('a[href^="tel:"]')?.getAttribute("href")).toBe("tel:995");
    expect(within(helplines()!).getAllByRole("listitem")[0]?.textContent).toContain("Samaritans of Singapore (SOS)");
    expect(shareControls()).toEqual([]);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    const rest = container.cloneNode(true) as HTMLElement;
    for (const list of rest.querySelectorAll('[role="list"]')) list.remove();
    expectScopedLinks(rest);
  });

  it("after the answer: Share (a button, no Kakao), Draw again, then Find your birth card and See your Four Pillars chart; no 3-card reading, carry, worry list, /help or guide", () => {
    const { container } = renderOracle();
    ask("", 0);
    expect(screen.getByRole("button", { name: "Draw again" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Find your birth card" }).getAttribute("href")).toBe("/en/birth-card");
    // /saju/chart joined the English scope with its page (plan 5.3)
    expect(screen.getByRole("link", { name: "See your Four Pillars chart" }).getAttribute("href")).toBe("/en/saju/chart");
    expect([...container.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/en", "/en/birth-card", "/en/saju/chart"]);
    // Stage 6.3: one share control, a button; nothing Kakao.
    expect(shareControls().map((el) => [el.tagName, el.textContent])).toEqual([["BUTTON", enNow.share.button]]);
    expect(container.innerHTML).not.toMatch(/kakao/i);
    expectScopedLinks(container);
  });

  it("shows See your Four Pillars chart only while /saju/chart is in the English scope", () => {
    renderOracle();
    ask("", 0);
    const links = () => screen.getAllByRole("link").filter((a) => a.getAttribute("href") !== "/en");
    expect(links().map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Find your birth card→", "/en/birth-card"],
      ["See your Four Pillars chart→", "/en/saju/chart"],
    ]);
    cleanup();
    scope.less = ["/saju/chart"];
    renderOracle();
    ask("", 0);
    expect(screen.queryByRole("link", { name: "See your Four Pillars chart" })).toBeNull();
    expect(links().map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Find your birth card→", "/en/birth-card"]]);
  });

  it("Draw again lays a fresh deck on the table: the question box and 21 cards, no answer", () => {
    renderOracle();
    ask("Should I text him first?", 0);
    fireEvent.click(screen.getByRole("button", { name: "Draw again" }));
    settle();
    expect(answerHeading()).toBeNull();
    expect(tableCards()).toHaveLength(21);
    expect((screen.getByLabelText("Your question") as HTMLInputElement).value).toBe("Should I text him first?");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it("says how the answer is chosen, in English, with no link to /help or the guide", () => {
    const { container } = renderOracle();
    const about = container.querySelector("details")!;
    expect(about.querySelector("summary")?.textContent).toBe("How is the answer chosen?");
    expect([...about.querySelectorAll("li")].map((li) => li.textContent)).toEqual([enNow.about.lines, enNow.about.pick, enNow.about.lean, enNow.about.free, enNow.about.expert]);
    expect(about.querySelectorAll("a")).toHaveLength(0);
  });
});

describe("Share on /en/now (plan 2026-12-02 6.3)", () => {
  const ID = "abcdefghij12";
  /** The share route as the page calls it: what each call sent, and its answer (app/api/share/now: /en/s/<id> for English). */
  function shareRoute(answer: { ok: boolean; status: number; data: unknown } = { ok: true, status: 200, data: { id: ID, path: `/en/s/${ID}` } }) {
    const calls: Array<{ url: string; method?: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), method: init?.method, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
        return { ok: answer.ok, status: answer.status, json: async () => answer.data };
      }),
    );
    return calls;
  }
  const sheet = (impl: (data: ShareData) => Promise<void> = async () => undefined) => {
    const share = vi.fn(impl);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    return share;
  };
  const clipboard = (impl: (text: string) => Promise<void>) => {
    const writeText = vi.fn(impl);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    return writeText;
  };
  /** Lets the share's awaits (the route, its answer, the sheet or the clipboard) run. */
  const flush = () => act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
  const shareButton = () => screen.getByRole("button", { name: enNow.share.button });
  const enCard = (draw: NowDraw) => (draw.orientation === "reversed" ? fill(enNow.share.reversed, { card: cardNameIn(draw.cardId, "en") }) : cardNameIn(draw.cardId, "en"));
  const url = `${window.location.origin}/en/s/${ID}`;

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "share");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("makes the English link from the draw alone (locale en, never the question) and opens the share sheet with Taronyang's call and /en/s/<id>", async () => {
    const calls = shareRoute();
    const share = sheet();
    const { container } = renderOracle();
    const draw = ask("Should I text him first?", 2);
    fireEvent.click(shareButton());
    await flush();
    expect(calls).toEqual([
      { url: "/api/share/now", method: "POST", body: { cardId: draw.cardId, orientation: draw.orientation, pick: draw.pick, deck: "starlog", nick: true, locale: "en" } },
    ]);
    expect(JSON.stringify(calls)).not.toMatch(/text him/);
    const slug = nowTypeOf(getCard(draw.cardId).element, draw.lean);
    expect(share).toHaveBeenCalledWith({ title: "Starlog", text: fill(enNow.share.nickname, { name: enNow.types[slug].name, card: enCard(draw) }), url });
    expect(container.textContent).toContain(enNow.share.note);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("shares the card without the nickname after a heavy question (the page showed none)", async () => {
    const calls = shareRoute();
    const share = sheet();
    renderOracle();
    const draw = ask("My mum is in hospital", 2);
    fireEvent.click(shareButton());
    await flush();
    expect(calls[0]?.body).toEqual({ cardId: draw.cardId, orientation: draw.orientation, pick: draw.pick, deck: "starlog", locale: "en" });
    expect(share).toHaveBeenCalledWith({ title: "Starlog", text: fill(enNow.share.cardOnly, { card: enCard(draw) }), url });
  });

  it("copies the link where there is no share sheet, makes it once, and shows it to copy by hand when copying is refused", async () => {
    const calls = shareRoute();
    const writeText = clipboard(async () => undefined);
    const { container } = renderOracle();
    ask("", 0);
    fireEvent.click(shareButton());
    await flush();
    expect(writeText).toHaveBeenCalledWith(url);
    expect(container.textContent).toContain(enNow.share.copied);
    clipboard(async () => {
      throw new Error("denied");
    });
    fireEvent.click(shareButton());
    await flush();
    expect(calls).toHaveLength(1);
    expect(container.textContent).toContain(enNow.share.failed);
    expect((screen.getByLabelText(enNow.share.manual) as HTMLInputElement).value).toBe(url);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("says in English when the link cannot be made, never the route's Korean message, and Share stays to try again", async () => {
    shareRoute({ ok: false, status: 503, data: { error: { code: "NOT_AVAILABLE", message: "지금은 공유 링크를 만들 수 없어요." } } });
    const share = sheet();
    const { container } = renderOracle();
    ask("", 0);
    fireEvent.click(shareButton());
    await flush();
    expect(share).not.toHaveBeenCalled();
    expect(container.textContent).toContain(enNow.share.error);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expect((shareButton() as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("/en/now, the page", () => {
  it("has the English <h1>, the oracle, the English footer with the 한국어 link to /now, no Hangul and only scoped links", () => {
    const { container } = render(<EnNowPage />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["One card for right now One line from a free one-card tarot draw"]);
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/en");
    expect(screen.getByLabelText("Your question")).toBeTruthy();
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "한국어" }).getAttribute("href")).toBe("/now");
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("shows its one lock under the result only: none before a card is drawn, one after, none on the care screen, and gone again on Draw again (plan 2026-12-07 task 8.6, review N5)", () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "1");
    const { container } = render(<EnNowPage />);
    const locks = () => [...container.querySelectorAll("[data-en-lock]")];
    expect(locks()).toEqual([]);
    ask("", 3);
    expect(locks().map((lock) => lock.getAttribute("data-en-lock"))).toEqual(["tarot"]);
    const result = screen.getByRole("region", { name: enNow.page.result });
    expect(result.contains(locks()[0]!)).toBe(true);
    // after the share and the actions, last in the result
    expect(result.lastElementChild).toBe(locks()[0]);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
    fireEvent.click(screen.getByRole("button", { name: enNow.page.again }));
    settle();
    expect(locks()).toEqual([]);
    cleanup();

    render(<EnNowPage />);
    ask("I want to die", 1);
    expect(document.querySelectorAll("[data-en-lock]")).toHaveLength(0);
  });

  it("has English metadata and its own canonical", async () => {
    expect(await generateMetadata()).toEqual({
      title: "Free tarot · One card for right now",
      description: "Think of one question and pick one tarot card. You'll get one line read from the card's picture, and why, straight away. Free, with no limit on draws.",
      alternates: { canonical: "/en/now" },
    });
  });

  it("is still a 404 in a build that does not route English", async () => {
    build(undefined, undefined);
    let thrown: unknown;
    try {
      EnNowPage();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await generateMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});

describe("the English 지금의 한 장's files", () => {
  // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
  const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
  const rel = (file: string) => relative(WEB, file).split(sep).join("/");
  /** The specifiers a file loads at run time: import/export … from (not `import type`/`export type`) and side-effect imports. */
  const VALUE_SPEC = /^\s*(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']/gm;
  const specs = (text: string) => [...text.matchAll(VALUE_SPEC)].map((m) => m[1] ?? m[2] ?? "");
  const resolveSpec = (from: string, spec: string): string | null => {
    const base = spec.startsWith("@/") ? join(WEB, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
    if (!base) return null;
    return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((path) => existsSync(path) && statSync(path).isFile()) ?? null;
  };
  /** Every file of ours (code, JSON, CSS) that `start` loads at run time, through every import, relative to apps/web. */
  const reached = (start: string): string[] => {
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      const file = queue.shift() as string;
      if (!/\.tsx?$/.test(file)) continue;
      for (const spec of specs(readFileSync(file, "utf8"))) {
        const next = resolveSpec(file, spec);
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return [...seen].map(rel);
  };
  const sources = (dir: string) =>
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name));

  it("decision.en.generated.json has three importers (tests aside): NowOracleEn.tsx in the browser, and lib/share/now.en.ts (the share, plan 6.1) and lib/ai/cardsIntl.ts (the English card lines, plan 6.4), both server-only", () => {
    const importers = ["app", "components", "lib"]
      .flatMap((dir) => sources(join(WEB, dir)))
      .filter((file) => specs(readFileSync(file, "utf8")).some((spec) => spec.endsWith("decision.en.generated.json")))
      .map(rel);
    expect(importers).toEqual(["app/(intl)/en/now/NowOracleEn.tsx", "lib/ai/cardsIntl.ts", "lib/share/now.en.ts"]);
    // The server ones start with the server-only guard, so no browser chunk can carry them.
    for (const server of ["lib/share/now.en.ts", "lib/ai/cardsIntl.ts"]) {
      expect(readFileSync(join(WEB, server), "utf8")).toMatch(/^import "server-only";\r?\n/);
    }
    // Walking the source tree on this disk can take several seconds when other test files read it too.
  }, 60_000);

  it("the English page reaches the English DB and not the Korean one; the Korean page reaches the Korean DB and not the English one", () => {
    const english = reached(join(WEB, "app/(intl)/en/now/page.tsx"));
    expect(english).toContain("lib/decision.en.generated.json");
    expect(english).not.toContain("lib/decision.generated.json");
    expect(english).not.toContain("lib/decision.ts");
    expect(english).not.toContain("lib/tarotType.ts");
    const korean = reached(join(WEB, "app/(ko)/now/page.tsx"));
    expect(korean).toContain("lib/decision.generated.json");
    expect(korean).not.toContain("lib/decision.en.generated.json");
    expect(korean.filter((file) => file.startsWith("app/(intl)/"))).toEqual([]);
  }, 60_000);

  it("import no Korean page, Korean CSS module, Korean tarot component, share button, share client or Kakao; their CSS is their own", () => {
    const files = sources(join(WEB, "app/(intl)/en/now"));
    // EnNowShare.tsx (Stage 6.3): the English page's own share control, with its own CSS module.
    expect(files.map(rel).sort()).toEqual(["app/(intl)/en/now/EnNowShare.tsx", "app/(intl)/en/now/NowOracleEn.tsx", "app/(intl)/en/now/page.tsx"]);
    const css: Record<string, string> = { "EnNowShare.tsx": "./EnNowShare.module.css", "NowOracleEn.tsx": "./now.module.css", "page.tsx": "./now.module.css" };
    for (const file of files) {
      for (const spec of specs(readFileSync(file, "utf8"))) {
        expect(spec, rel(file)).not.toMatch(/\(ko\)|components\/tarot\/|components\/share\/|ShareButton|kakaoShare|lib\/share\/|^@\/lib\/(?:decision|tarotType|guide\w*|premium\/.*|pay\/.*)$/);
        if (spec.endsWith(".css")) expect(spec, rel(file)).toBe(css[file.split(sep).pop()!]);
      }
    }
  });
});
