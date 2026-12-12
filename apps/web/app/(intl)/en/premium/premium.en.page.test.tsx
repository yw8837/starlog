// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MATCH_RELATIONS } from "@/lib/ai/prompts/match";
import { topicLabel, whenLabel } from "@starlog/core";
import { readMatchChapter } from "@/components/followup-en/matchDevice";
import { resetAccountForTests } from "@/lib/account/client";
import api from "@/lib/i18n/messages/en/api.json";
import chapterCopy from "@/lib/i18n/messages/en/chapter.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import lock from "@/lib/i18n/messages/en/lock.json";
import premium from "@/lib/i18n/messages/en/premium.json";
import deepDraw from "@/lib/i18n/messages/en/deepDraw.json";
import sajuForm from "@/lib/i18n/messages/en/sajuForm.json";
import tarot from "@/lib/i18n/messages/en/tarot.json";
import { sampleEn } from "@/lib/i18n/samples.en";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import DeepTarotLanding from "./deep-tarot/page";
import MatchLanding from "./match/page";
import NewYearLanding from "./newyear-2027/page";
import { deepTopicsFor } from "./EnDeepQuestion";
import { EnPremiumStart, RELATIONS, storageKey, type EnPremiumStartProps, type PremiumStartId } from "./EnPremiumStart";

/**
 * The English premium landings and their input (plan 2026-12-07 task 8.5, design 4, 8): /en/premium/{newyear-2027,match,
 * deep-tarot}, each the product's name, its dollar price, how it reads, what it holds (the lock's list), its sample reading
 * (task 8.1) and the disclaimer; one way on: with sales on, Start (the English birth form, then the reading; checkout first
 * when there is no purchase), else the launch-notify form, else a plain line. The form stays on the landing (the scope holds
 * the landings, not the Korean /new pages).
 */

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});
/** The ten-card draw is its own component with its own test (components/tarot-en/EnDeepDraw.test.tsx): here a deal at one tap. */
vi.mock("@/components/tarot-en/EnDeepDraw", async () => {
  const { createElement } = await import("react");
  return {
    EnDeepDraw: ({ onDrawn, heading }: { onDrawn: (d: unknown) => void; heading?: string }) =>
      createElement("button", { type: "button", "data-heading": heading, onClick: () => onDrawn({ templateId: "deep-tarot", drawToken: "deal-1", cards: [] }) }, "Deal ten cards"),
  };
});
vi.mock("next/navigation", async (original) => ({ ...(await original<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }) }));

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const HANGUL = /\p{Script=Hangul}/u;
/** What an English screen shows outside the parts marked Korean (lang="ko": the footer's language switch and business details). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.textContent ?? "";
}
const LANDINGS = [
  ["newyear-2027", NewYearLanding, "Your 2027: themes to watch", "$12.99"],
  ["match", MatchLanding, "Compatibility: how you two work together", "$9.99"],
  ["tarot-deep", DeepTarotLanding, "Deep tarot (10-card Celtic Cross)", "$7.99"],
] as const;

function flags({ pages = "1", sales = "", notify = "" }: { pages?: string; sales?: string; notify?: string }) {
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", pages);
  vi.stubEnv("NEXT_PUBLIC_EN_SALES", sales);
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", notify);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  flags({});
  document.documentElement.lang = "en";
  sessionStorage.clear();
  resetAccountForTests();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("the English premium landings (plan 2026-12-07 task 8.5)", () => {
  it("are the English 404 while the commerce pages are off, and in a build that does not route English", async () => {
    for (const [id, Landing] of LANDINGS) {
      flags({ pages: "", sales: "1", notify: "1" });
      await expect(Landing(), id).rejects.toHaveProperty("digest", NOT_FOUND);
      vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
      flags({ pages: "1" });
      await expect(Landing(), id).rejects.toHaveProperty("digest", NOT_FOUND);
      vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    }
  });

  it("show the name, the dollar price as a one-time payment, how it reads, what it holds, the sample reading and the disclaimer", async () => {
    for (const [id, Landing, name, price] of LANDINGS) {
      flags({ sales: "1" });
      const { container } = render(await Landing());
      expect(screen.getByRole("heading", { level: 1 }).textContent, id).toBe(name);
      expect(container.textContent).toContain(price);
      expect(container.textContent).toContain("One-time payment. Not a subscription.");
      expect(within(screen.getByRole("region", { name: "How it reads" })).getAllByRole("listitem")).toHaveLength(premium.products[id].steps.length);
      expect(within(screen.getByRole("list", { name: lock.contentsTitle })).getAllByRole("listitem").map((li) => li.textContent)).toEqual(lock.contents[id]);
      const sample = sampleEn(id)!;
      const figure = screen.getByRole("figure");
      expect(within(figure).getByText("Sample reading")).toBeTruthy();
      expect(within(figure).getByText(sample.paragraphs[0]!)).toBeTruthy();
      expect(screen.getByText("For entertainment and self-reflection.")).toBeTruthy();
      expect(outsideKorean(container)).not.toMatch(HANGUL);
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("have one way on in every commerce build, Start (an owner's or reviewer's purchase opens with sales off); with sales off they say so", async () => {
    for (const [id, Landing] of LANDINGS) {
      for (const [sales, notifyOn] of [["1", "1"], ["", "1"], ["", ""]] as const) {
        flags({ sales, notify: notifyOn });
        render(await Landing());
        expect(screen.queryAllByRole("button", { name: "Start" }), `${id} ${sales}`).toHaveLength(1);
        // The notify form waits for the buy state (BuyPanel), it is not a second way on beside Start.
        expect(screen.queryByRole("textbox", { name: /email/i }), `${id} ${sales}`).toBeNull();
        if (sales) expect(screen.queryByText("Not on sale yet."), id).toBeNull();
        else expect(screen.getByText("Not on sale yet."), id).toBeTruthy();
        cleanup();
      }
    }
  });

  it("the 2027 landing offers the set beside its own checkout where a purchase is needed (design D1, 3.1), at its real saving", async () => {
    flags({ sales: "1" });
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    server(member(), []);
    const { container } = render(await NewYearLanding());
    const set = await screen.findByRole("link", { name: "Or get both together: 2027 + Compatibility set, $19.99 (save $2.99)" });
    expect(set.getAttribute("href")).toBe("/en/pay/checkout?product=set-2027&returnTo=%2Fen%2Fpremium%2Fnewyear-2027");
    expect(screen.getByRole("link", { name: "Go to checkout" }).getAttribute("href")).toBe("/en/pay/checkout?product=newyear-2027&returnTo=%2Fen%2Fpremium%2Fnewyear-2027");
    expectScopedLinks(container);
  });
});

const BIRTH = { calendar: "solar", year: 1990, month: 5, day: 4, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "sg-singapore" };

const startProps = (id: PremiumStartId, navigate = vi.fn(), over: Partial<EnPremiumStartProps> = {}): EnPremiumStartProps => ({
  id,
  copy: { ...premium.form, start: premium.start },
  forms: { me: { ...sajuForm, submit: premium.form.submit }, partner: { ...sajuForm, submit: premium.form.match.next } },
  errors: api,
  links: { checkout: `/en/pay/checkout?product=${id}&returnTo=%2Fen%2Fpremium%2F${id}`, signIn: `/en/login?next=%2Fen%2Fpremium%2F${id}` },
  deep: { question: { new: tarot.new, who: tarot.who }, draw: deepDraw },
  sale: SALE,
  shown: {
    copy: chapterCopy,
    names: { saju: "Saju", tarot: "Tarot", "newyear-2027": "Your 2027: themes to watch", match: "Compatibility: how you two work together", "tarot-deep": "Deep tarot" },
    offers: { match: "/en/premium/match", "newyear-2027": "/en/premium/newyear-2027", "tarot-deep": "/en/premium/deep-tarot" },
  },
  navigate,
  ...over,
});

const SALE = { sales: true, notOnSale: pay.notOnSale, held: pay.orders.held, oneTime: pay.oneTime, notify: null };

type Answer = { status: number; body: unknown };
/** /api/me and the reading route as the server answers them, recording the reading requests' bodies. */
function server(me: unknown, readings: Answer[]) {
  const bodies: Array<Record<string, unknown>> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).startsWith("/api/me")) return Response.json(me);
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const next = readings.shift() ?? { status: 500, body: {} };
      return Response.json(next.body, { status: next.status });
    }),
  );
  return bodies;
}

const member = (unused: Array<{ orderId: string; productId: string; held?: true }> = [], owner = false) => ({
  payments: true, login: true, owner, user: { nickname: "Ann", gift: null, unused, opening: [] },
});

describe("the premium start (plan 2026-12-07 task 8.5)", () => {
  it("offers the relations the server takes, in its order", () => {
    expect(RELATIONS).toEqual(MATCH_RELATIONS);
  });

  it("Start opens the English birth form in place (the 2027 reading) and the first of the three steps (compatibility)", async () => {
    server(member(), []);
    render(<EnPremiumStart {...startProps("newyear-2027")} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.getByRole("group", { name: "Date of birth" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Write my reading" })).toBeTruthy();
    cleanup();

    render(<EnPremiumStart {...startProps("match")} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.getByRole("heading", { name: "Your birth details" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
  });

  it("with details kept and no purchase, sends to checkout for this reading and back, keeping the details; nothing is written", async () => {
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    const bodies = server(member([{ orderId: "o1", productId: "match" }]), []);
    const { container } = render(<EnPremiumStart {...startProps("newyear-2027")} />);
    const link = await screen.findByRole("link", { name: "Go to checkout" });
    expect(link.getAttribute("href")).toBe("/en/pay/checkout?product=newyear-2027&returnTo=%2Fen%2Fpremium%2Fnewyear-2027");
    expect(bodies).toEqual([]);
    expect(sessionStorage.getItem(storageKey("newyear-2027"))).not.toBeNull();
    expect(container.textContent).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("a purchase held for the operator says so: no checkout (it must not be paid twice) and nothing written", async () => {
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    const bodies = server(member([{ orderId: "o2", productId: "newyear-2027", held: true }]), []);
    render(<EnPremiumStart {...startProps("newyear-2027")} />);
    expect(await screen.findByText(pay.orders.held)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Go to checkout" })).toBeNull();
    expect(bodies).toEqual([]);
  });

  it("with sales off, a purchase needed shows the not-on-sale line and the notify form, never the checkout", async () => {
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    server(member(), []);
    const sale = { ...SALE, sales: false, notify: { copy: notify, sourcePath: "/en/premium/newyear-2027" } };
    render(<EnPremiumStart {...startProps("newyear-2027", vi.fn(), { sale, also: { label: "Set", href: "/en/pay/checkout?product=set-2027" } })} />);
    expect(await screen.findByText(pay.notOnSale)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /email/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Go to checkout" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Set" })).toBeNull();
  });

  it("with sales off, the owner pass still writes (design 10 steps 3-4)", async () => {
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    const navigate = vi.fn();
    const bodies = server(member([], true), [{ status: 200, body: { status: "done", reading: {}, chapterToken: "t", readingId: "abcdefghij0123456789" } }]);
    render(<EnPremiumStart {...startProps("newyear-2027", navigate, { sale: { ...SALE, sales: false } })} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/chapter/abcdefghij0123456789"));
    expect(bodies).toEqual([{ birth: BIRTH, locale: "en", unlock: { method: "owner" } }]);
  });

  it("a reading written without an account id is shown here, not thrown away", async () => {
    const MATCH_READING = {
      dayMasters: { heading: "Your two Day Masters", body: "Both lean steady." },
      elements: { heading: "Elements", body: "Wood meets Water." },
      pillars: { heading: "Day Branches", body: "Close." },
      luck: { heading: "Years ahead", body: "Slow." },
      themes: [{ heading: "Plans", clash: "Different speeds.", care: "Agree first." }],
      together: { heading: "Together", body: "Talk on Sundays." },
      avoid: { heading: "Avoid", body: "Late replies." },
      action: { heading: "Try", body: "One shared list." },
      observation: { heading: "Notice", body: "Who starts the talk." },
      followUps: [],
    };
    sessionStorage.setItem(storageKey("match"), JSON.stringify({ me: { birth: BIRTH }, partner: { birth: BIRTH, label: "Sam" }, relation: "friend", ack: true }));
    const navigate = vi.fn();
    server(member([{ orderId: "o1", productId: "match" }]), [{ status: 200, body: { status: "done", reading: MATCH_READING, chapterToken: "t" } }]);
    render(<EnPremiumStart {...startProps("match", navigate)} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Compatibility: how you two work together" })).toBeTruthy();
    expect(screen.getByText("With Sam")).toBeTruthy();
    expect(screen.getByRole("region", { name: "At a glance" })).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("asks a visitor without a session to sign in first", async () => {
    sessionStorage.setItem(storageKey("match"), JSON.stringify({ me: { birth: BIRTH }, partner: { birth: BIRTH }, relation: "friend", ack: true }));
    server({ payments: true, login: true, owner: false, user: null }, []);
    render(<EnPremiumStart {...startProps("match")} />);
    expect((await screen.findByRole("link", { name: "Sign in" })).getAttribute("href")).toBe("/en/login?next=%2Fen%2Fpremium%2Fmatch");
  });

  it("with a purchase, writes the reading part by part in English and opens it in the English chapter", async () => {
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    const navigate = vi.fn();
    const bodies = server(member([{ orderId: "o1", productId: "newyear-2027", set: true } as never]), [
      { status: 200, body: { status: "continue", resume: "r1", done: 1, of: 3 } },
      { status: 200, body: { status: "continue", resume: "r2", done: 2, of: 3 } },
      { status: 200, body: { status: "done", reading: { title: "2027" }, chapterToken: "t", readingId: "abcdefghij0123456789" } },
    ]);
    render(<EnPremiumStart {...startProps("newyear-2027", navigate)} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/chapter/abcdefghij0123456789"));
    expect(bodies).toEqual([
      { birth: BIRTH, locale: "en", unlock: { method: "paid" } },
      { birth: BIRTH, locale: "en", unlock: { method: "paid" }, resume: "r1" },
      { birth: BIRTH, locale: "en", unlock: { method: "paid" }, resume: "r2" },
    ]);
    expect(sessionStorage.getItem(storageKey("newyear-2027"))).toBeNull();
  });

  it("the owner pass without a purchase writes as the owner; a refusal is said in English by its code, and Try again goes on from the last part", async () => {
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    const navigate = vi.fn();
    const bodies = server(member([], true), [
      { status: 200, body: { status: "continue", resume: "r1", done: 1, of: 3 } },
      { status: 502, body: { code: "QUALITY", message: "풀이를 제대로 만들지 못했어요." } },
      { status: 200, body: { status: "continue", resume: "r2", done: 2, of: 3 } },
      { status: 200, body: { status: "done", reading: {}, chapterToken: "t", readingId: "abcdefghij0123456789" } },
    ]);
    const { container } = render(<EnPremiumStart {...startProps("newyear-2027", navigate)} />);
    await screen.findByText(api.QUALITY);
    expect(container.textContent).not.toMatch(HANGUL);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/chapter/abcdefghij0123456789"));
    expect(bodies.map((b) => [(b.unlock as { method: string }).method, b.resume])).toEqual([["owner", undefined], ["owner", "r1"], ["owner", "r1"], ["owner", "r2"]]);
  });

  it("a reading already opened with this purchase opens in the chapter rather than being written again", async () => {
    sessionStorage.setItem(storageKey("newyear-2027"), JSON.stringify({ birth: BIRTH }));
    const navigate = vi.fn();
    server(member([{ orderId: "o1", productId: "newyear-2027" }]), [{ status: 409, body: { code: "NOT_AVAILABLE", reason: "opened", readingId: "zzzzzzzzzz0000000000" } }]);
    render(<EnPremiumStart {...startProps("newyear-2027", navigate)} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/chapter/zzzzzzzzzz0000000000"));
  });
});

describe("the deep tarot start (plan 2026-12-07, design D1)", () => {
  const DEAL_INPUT = { topicId: "x", whoId: "me", whenId: "month", question: "Q?", conditions: [] };

  it("Start asks the question from the catalog, then deals; the deal and the question are kept in this tab before checkout", async () => {
    server(member(), []);
    render(<EnPremiumStart {...startProps("tarot-deep")} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    const draw = screen.getByRole("button", { name: "Draw the cards" });
    expect(draw.hasAttribute("disabled")).toBe(true);
    const topic = deepTopicsFor("me")[0]!;
    expect(topic.template).not.toBe("daily");
    fireEvent.click(screen.getByRole("button", { name: "Me" }));
    fireEvent.click(screen.getByRole("button", { name: topicLabel("en", "me", topic) }));
    const when = (topic.whens ?? ["today", "week", "month", "year"])[0]!;
    const label = whenLabel("en", when);
    fireEvent.click(screen.getByRole("button", { name: label.charAt(0).toUpperCase() + label.slice(1) }));
    fireEvent.click(screen.getByRole("button", { name: "Draw the cards" }));
    fireEvent.click(screen.getByRole("button", { name: "Deal ten cards" }));
    await screen.findByRole("link", { name: "Go to checkout" });
    const kept = JSON.parse(sessionStorage.getItem(storageKey("tarot-deep"))!) as { drawToken: string; input: Record<string, unknown> };
    expect(kept.drawToken).toBe("deal-1");
    expect(kept.input).toMatchObject({ topicId: topic.id, whoId: "me", whenId: when, conditions: [] });
    expect(typeof kept.input.question).toBe("string");
  });

  it("with a purchase, writes from the kept deal in English (the token and the question only) and opens the chapter", async () => {
    sessionStorage.setItem(storageKey("tarot-deep"), JSON.stringify({ drawToken: "deal-1", input: DEAL_INPUT }));
    const navigate = vi.fn();
    const bodies = server(member([{ orderId: "o1", productId: "tarot-deep" }]), [
      { status: 200, body: { status: "continue", resume: "r1", done: 1, of: 2 } },
      { status: 200, body: { status: "done", reading: {}, chapterToken: "t", readingId: "abcdefghij0123456789" } },
    ]);
    render(<EnPremiumStart {...startProps("tarot-deep", navigate)} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/chapter/abcdefghij0123456789"));
    expect(bodies).toEqual([
      { drawToken: "deal-1", input: DEAL_INPUT, locale: "en", unlock: { method: "paid" } },
      { drawToken: "deal-1", input: DEAL_INPUT, locale: "en", unlock: { method: "paid" }, resume: "r1" },
    ]);
  });

  it("a deal whose token has expired asks for a new draw (the question again), and nothing kept is sent twice", async () => {
    sessionStorage.setItem(storageKey("tarot-deep"), JSON.stringify({ drawToken: "old", input: DEAL_INPUT }));
    server(member([{ orderId: "o1", productId: "tarot-deep" }]), [{ status: 400, body: { code: "BAD_TOKEN", token: "draw", message: "카드가 만료됐어요" } }]);
    const { container } = render(<EnPremiumStart {...startProps("tarot-deep")} />);
    expect((await screen.findByRole("alert")).textContent).toBe(premium.form.redraw);
    fireEvent.click(screen.getByRole("button", { name: "Draw again" }));
    expect(screen.getByRole("button", { name: "Draw the cards" })).toBeTruthy();
    expect(sessionStorage.getItem(storageKey("tarot-deep"))).toBeNull();
    expect(container.textContent).not.toMatch(HANGUL);
  });
});

describe("a compatibility reading written here", () => {
  afterEach(() => localStorage.clear());

  it("keeps its chapter in this browser for its follow-up questions (the account copy has no token)", async () => {
    const BIRTH2 = { ...BIRTH, year: 1988 };
    sessionStorage.setItem(storageKey("match"), JSON.stringify({ me: { birth: BIRTH }, partner: { birth: BIRTH2 }, relation: "friend", ack: true }));
    const navigate = vi.fn();
    server(member([{ orderId: "o1", productId: "match" }]), [
      { status: 200, body: { status: "done", reading: { themes: [] }, chapterToken: "sealed-token", readingId: "abcdefghij0123456789" } },
    ]);
    render(<EnPremiumStart {...startProps("match", navigate)} />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/en/chapter/abcdefghij0123456789"));
    expect(readMatchChapter("abcdefghij0123456789")).toMatchObject({ chapterToken: "sealed-token", reading: { themes: [] }, turns: [] });
  });
});
