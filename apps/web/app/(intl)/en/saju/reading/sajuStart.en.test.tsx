// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests } from "@/lib/account/client";
import api from "@/lib/i18n/messages/en/api.json";
import chapterCopy from "@/lib/i18n/messages/en/chapter.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import premium from "@/lib/i18n/messages/en/premium.json";
import sajuForm from "@/lib/i18n/messages/en/sajuForm.json";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { enSajuProfileStore } from "../new/enSajuProfile";
import { EnSajuStart, type EnSajuStartProps } from "./EnSajuStart";
import EnSajuReadingPage from "./page";

/**
 * /en/saju/reading (plan 2026-12-07 task 8.7): where the saju locks of /en/saju/chart and /en/saju/grade send a purchase back
 * to (components/pay/EnLock.tsx LOCK_RETURN_TO). It writes the English saju reading from the birth details those pages read
 * and opens it in the English chapter; with no purchase, the checkout back here; with no session, sign-in back here.
 */

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});
vi.mock("next/navigation", async (original) => ({ ...(await original<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }) }));

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const HANGUL = /\p{Script=Hangul}/u;
const ID = "abcdefghij0123456789";
const BIRTH = { calendar: "solar", year: 1990, month: 5, day: 4, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "seoul" };
const HERE = "%2Fen%2Fsaju%2Freading";
const PAGE = { searchParams: Promise.resolve({}) } as PageProps<"/en/saju/reading">;

const member = (unused: Array<{ orderId: string; productId: string; held?: true }> = [], owner = false) => ({
  payments: true, login: true, owner, user: { nickname: "Ann", gift: null, unused, opening: [] },
});
const guest = { payments: true, login: true, owner: false, user: null };

type Answer = { status: number; body: unknown };
function server(me: unknown, readings: Answer[]) {
  const bodies: Array<Record<string, unknown>> = [];
  const urls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).startsWith("/api/me")) return Response.json(me);
      urls.push(String(url));
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const next = readings.shift() ?? { status: 500, body: {} };
      return Response.json(next.body, { status: next.status });
    }),
  );
  return { bodies, urls };
}

const SALE = { sales: true, notOnSale: pay.notOnSale, held: pay.orders.held, oneTime: pay.oneTime, notify: null };
const props = (navigate = vi.fn(), over: Partial<EnSajuStartProps> = {}): EnSajuStartProps => ({
  copy: { ...premium.form, saju: premium.saju },
  form: sajuForm,
  errors: api,
  links: { checkout: `/en/pay/checkout?product=saju&returnTo=${HERE}`, signIn: `/en/login?next=${HERE}` },
  sale: SALE,
  shown: {
    copy: chapterCopy,
    names: { saju: "Four Pillars (Saju) reading", tarot: "Tarot", "newyear-2027": "Your 2027: themes to watch", match: "Compatibility", "tarot-deep": "Deep tarot" },
    offers: { match: "/en/premium/match", "newyear-2027": "/en/premium/newyear-2027", "tarot-deep": "/en/premium/deep-tarot" },
  },
  navigate,
  ...over,
});

/** The confirm step: the saved details as a summary, then "Write my reading" (nothing is spent before it). */
async function confirm() {
  fireEvent.click(await screen.findByRole("button", { name: premium.form.submit }));
}

const SAJU_READING = {
  sections: [{ heading: "Your Day Master", body: "Steady growth." }],
  observation: { heading: "Something to notice", body: "Mornings with a plan." },
  glance: { goesWell: "Starting things.", watchOut: "Too much at once.", remedy: "Three tasks a day.", thisYear: "Finishing.", thisYearAction: "Close one project a month." },
  followUps: [],
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "");
  document.documentElement.lang = "en";
  enSajuProfileStore.clear();
  localStorage.clear();
  resetAccountForTests();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  enSajuProfileStore.clear();
  localStorage.clear();
});

describe("/en/saju/reading", () => {
  it("is the English 404 while the commerce pages are off, and in a build that does not route English", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "");
    await expect(EnSajuReadingPage(PAGE)).rejects.toHaveProperty("digest", NOT_FOUND);
    vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    await expect(EnSajuReadingPage(PAGE)).rejects.toHaveProperty("digest", NOT_FOUND);
  });

  it("with the commerce pages on, is English, its links in the scope, and its language switch goes to the Korean chart", async () => {
    server(guest, []);
    const { container } = render(await EnSajuReadingPage(PAGE));
    expect(container.querySelector("main")?.textContent).not.toMatch(HANGUL);
    expect(container.querySelector('a[hreflang="ko"]')?.getAttribute("href")).toMatch(/\/saju\/chart$/);
    expectScopedLinks(container);
  });
});

describe("the English saju start", () => {
  it("with a purchase, writes the reading from the saved birth details in English and opens it in the English chapter", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    const navigate = vi.fn();
    const { bodies, urls } = server(member([{ orderId: "o1", productId: "saju" }]), [{ status: 200, body: { reading: { sections: [] }, chapterToken: "t", readingId: ID } }]);
    render(<EnSajuStart {...props(navigate)} />);
    await confirm();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/en/chapter/${ID}`));
    expect(urls).toEqual(["/api/saju/reading"]);
    expect(bodies).toEqual([{ birth: BIRTH, locale: "en", unlock: { method: "paid" } }]);
  });

  it("the owner pass writes it too; a purchase of another reading does not count", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    const navigate = vi.fn();
    const { bodies } = server(member([{ orderId: "o1", productId: "match" }], true), [{ status: 200, body: { reading: {}, chapterToken: "t", readingId: ID } }]);
    render(<EnSajuStart {...props(navigate)} />);
    await confirm();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(bodies).toEqual([{ birth: BIRTH, locale: "en", unlock: { method: "owner" } }]);
  });

  it("without a purchase, the checkout for the saju reading back here, and nothing is sent", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    const { bodies } = server(member([]), []);
    render(<EnSajuStart {...props()} />);
    await confirm();
    const buy = await screen.findByRole("link", { name: premium.form.buy });
    expect(buy.getAttribute("href")).toBe(`/en/pay/checkout?product=saju&returnTo=${HERE}`);
    expect(bodies).toEqual([]);
  });

  it("without a session, sign-in back here", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    server(guest, []);
    render(<EnSajuStart {...props()} />);
    await confirm();
    expect((await screen.findByRole("link", { name: premium.form.signInAction })).getAttribute("href")).toBe(`/en/login?next=${HERE}`);
  });

  it("with no birth details saved, asks for them first, saves them as /en/saju/new does, then writes", async () => {
    const navigate = vi.fn();
    const { bodies } = server(member([{ orderId: "o1", productId: "saju" }]), [{ status: 200, body: { reading: {}, chapterToken: "t", readingId: ID } }]);
    render(<EnSajuStart {...props(navigate)} />);
    expect(await screen.findByText(premium.saju.needBirth)).toBeTruthy();
    expect(screen.getByRole("group", { name: "Date of birth" })).toBeTruthy();
    expect(bodies).toEqual([]);
  });

  it("an error is said by its code in English, never the server's message, and Try again sends once more", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    const navigate = vi.fn();
    const { bodies } = server(member([{ orderId: "o1", productId: "saju" }]), [
      { status: 502, body: { code: "UPSTREAM", message: "풀이를 만들지 못했어요." } },
      { status: 200, body: { reading: {}, chapterToken: "t", readingId: ID } },
    ]);
    const { container } = render(<EnSajuStart {...props(navigate)} />);
    await confirm();
    expect((await screen.findByRole("alert")).textContent).toBe(api.UPSTREAM);
    expect(container.textContent).not.toMatch(HANGUL);
    fireEvent.click(screen.getByRole("button", { name: premium.form.retry }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/en/chapter/${ID}`));
    expect(bodies).toHaveLength(2);
  });

  it("spends nothing before the saved details are confirmed: a summary in English, a way to change them, then Write my reading", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify({ ...BIRTH, timeKnown: true, hour: 8, minute: 30 }));
    const { bodies } = server(member([{ orderId: "o1", productId: "saju" }]), []);
    const { container } = render(<EnSajuStart {...props()} />);
    expect((await screen.findByText(/May 4, 1990/)).textContent).toBe("May 4, 1990 · 08:30 · Female · Seoul");
    expect(screen.getByText(premium.saju.opened)).toBeTruthy();
    expect(bodies).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: premium.saju.change }));
    expect(screen.getByRole("group", { name: "Date of birth" })).toBeTruthy();
    expect(bodies).toEqual([]);
    expect(container.textContent).not.toMatch(HANGUL);
  });

  it("the confirm step repeats the borrowed clock note for a saved Houston 1960 birth with a time, and shows none for Seoul (review 2026-12-17)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify({ ...BIRTH, year: 1960, month: 7, day: 15, timeKnown: true, hour: 11, minute: 30, placeId: "us-houston" }));
    server(member([{ orderId: "o1", productId: "saju" }]), []);
    render(<EnSajuStart {...props()} />);
    await screen.findByText(/July 15, 1960/);
    expect(screen.getByRole("note").textContent).toBe("This chart reads Houston births by Chicago's clock rules. Before 1967, Houston's clocks may not always have followed Chicago's, so a summer birth can come out an hour off and change the hour pillar.");
    cleanup();
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify({ ...BIRTH, timeKnown: true, hour: 8, minute: 30 }));
    render(<EnSajuStart {...props()} />);
    await screen.findByText(/May 4, 1990/);
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("a purchase held for the operator says so: no checkout, nothing written", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    const { bodies } = server(member([{ orderId: "o1", productId: "saju", held: true }]), []);
    render(<EnSajuStart {...props()} />);
    await confirm();
    expect(await screen.findByText(pay.orders.held)).toBeTruthy();
    expect(screen.queryByRole("link", { name: premium.form.buy })).toBeNull();
    expect(bodies).toEqual([]);
  });

  it("with sales off, a purchase needed shows the not-on-sale line and the notify form, never the checkout; the owner pass still writes", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    server(member(), []);
    const sale = { ...SALE, sales: false, notify: { copy: notify, sourcePath: "/en/saju/reading" } };
    render(<EnSajuStart {...props(vi.fn(), { sale })} />);
    await confirm();
    expect(await screen.findByText(pay.notOnSale)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /email/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: premium.form.buy })).toBeNull();
    cleanup();
    resetAccountForTests();

    const navigate = vi.fn();
    const { bodies } = server(member([], true), [{ status: 200, body: { reading: SAJU_READING, chapterToken: "t", readingId: ID } }]);
    render(<EnSajuStart {...props(navigate, { sale: { ...SALE, sales: false } })} />);
    await confirm();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/en/chapter/${ID}`));
    expect(bodies).toEqual([{ birth: BIRTH, locale: "en", unlock: { method: "owner" } }]);
  });

  it("carries the entry on to the chapter (?from=grade: the 2027 reading is offered there)", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    const navigate = vi.fn();
    server(member([{ orderId: "o1", productId: "saju" }]), [{ status: 200, body: { reading: SAJU_READING, chapterToken: "t", readingId: ID } }]);
    render(<EnSajuStart {...props(navigate, { from: "grade" })} />);
    await confirm();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/en/chapter/${ID}?from=grade`));
  });

  it("a reading written without an account id is shown here, with the offer for its entry, not thrown away", async () => {
    localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(BIRTH));
    const navigate = vi.fn();
    server(member([{ orderId: "o1", productId: "saju" }]), [{ status: 200, body: { reading: SAJU_READING, chapterToken: "t" } }]);
    const { container } = render(<EnSajuStart {...props(navigate, { from: "grade" })} />);
    await confirm();
    expect(await screen.findByRole("region", { name: "At a glance" })).toBeTruthy();
    expect(screen.getByText("Close one project a month.")).toBeTruthy();
    expect(container.querySelector("[data-next-offer]")?.getAttribute("data-next-offer")).toBe("newyear-2027");
    expect(navigate).not.toHaveBeenCalled();
  });
});
