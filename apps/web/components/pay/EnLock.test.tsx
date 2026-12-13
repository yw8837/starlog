// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests, setAccountForTests, type AccountState, type AccountUser } from "@/lib/account/client";
import { chooseAnalytics } from "@/lib/analyticsConsent";
import lock from "@/lib/i18n/messages/en/lock.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import { bannedReach, rel, sources as sourcesUnder, WEB } from "@/lib/i18n/testing/importWalk";
import { sampleEn } from "@/lib/i18n/samples.en";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnLock, LOCK_SPOTS } from "./EnLock";

/**
 * Plan 2026-12-07 task 8.6, design 4: the one lock of an English entry point. The contents list, the sample paragraph and the
 * dollar price; then exactly one way on: the link to the English checkout in a build with sales on (NEXT_PUBLIC_EN_SALES, which
 * deploy.sh only sets with the commerce pages on), the launch-notify form while sales are off and the notify form is on, and
 * nothing at all in a build with neither (today's English pages, unchanged).
 */

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});

function flags({ pages = "", notify = "", sales = "" }: { pages?: string; notify?: string; sales?: string }) {
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", pages);
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", notify);
  vi.stubEnv("NEXT_PUBLIC_EN_SALES", sales);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  flags({});
  // no account answer unless a test sets one: the checkout link (and no request to /api/me from jsdom)
  setAccountForTests(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  resetAccountForTests();
});

/** A signed-in English account holding `unused` lots and `opening` ones (lib/account/client.ts AccountUser). */
const signedIn = (unused: AccountUser["unused"], opening: AccountUser["opening"] = [], owner = false): AccountState => ({
  payments: true,
  login: true,
  owner,
  user: { nickname: "Reader", gift: null, unused, opening },
});

const HANGUL = /\p{Script=Hangul}/u;
/** Each spot's page, without /en. */
const PATHS: Record<keyof typeof LOCK_SPOTS, string> = { chart: "/saju/chart", grade: "/saju/grade", now: "/now", birthCard: "/birth-card/hermit" };
const locks = (container: HTMLElement) => [...container.querySelectorAll("[data-en-lock]")] as HTMLElement[];
const checkoutLinks = (root: HTMLElement) => [...root.querySelectorAll("a[href]")].filter((a) => (a.getAttribute("href") ?? "").startsWith("/en/pay/checkout"));

describe("EnLock (plan 2026-12-07 task 8.6)", () => {
  it("renders nothing while sales and the notify form are both off, and nothing for sales on a build without the commerce pages", () => {
    for (const set of [{}, { pages: "1" }, { sales: "1" }, { notify: "", sales: "1", pages: "" }]) {
      flags(set);
      const { container } = render(<EnLock spot="chart" path="/saju/chart" />);
      expect(container.innerHTML, JSON.stringify(set)).toBe("");
      cleanup();
    }
  });

  it("with sales on: one lock, exactly one way on (the checkout link for its product, coming back to the spot) and no form", () => {
    for (const notify of ["", "1"]) {
      flags({ pages: "1", notify, sales: "1" });
      const { container } = render(<EnLock spot="chart" path="/saju/chart" />);
      expect(locks(container), notify).toHaveLength(1);
      const [section] = locks(container);
      const links = checkoutLinks(section!);
      expect(links.map((a) => [a.textContent, a.getAttribute("href")]), notify).toEqual([["Get the full reading", "/en/pay/checkout?product=saju&returnTo=%2Fen%2Fsaju%2Freading"]]);
      expect(within(section!).queryAllByRole("button"), notify).toEqual([]);
      expect(section!.querySelector("form"), notify).toBeNull();
      expectScopedLinks(container);
      cleanup();
    }
  });

  it("with sales on, a lock on screen sends lock_view for its product once the visitor allowed analytics, and nothing before (plan 9.2)", () => {
    flags({ pages: "1", notify: "", sales: "1" });
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    render(<EnLock spot="now" path="/now" />);
    expect(gtag).not.toHaveBeenCalled();
    cleanup();
    chooseAnalytics("granted", false);
    render(<EnLock spot="now" path="/now" />);
    expect(gtag).toHaveBeenCalledWith("event", "lock_view", { item_id: "tarot", locale: "en" });
    delete window.gtag;
    window.localStorage.clear();
  });

  it("with sales on, an account already holding the reading unopened sees Open to its start page instead of the checkout (review B2); another product's lot, a gift, a visitor or the owner pass keep the checkout", () => {
    flags({ pages: "1", sales: "1" });
    const open = (container: HTMLElement) => [...locks(container)[0]!.querySelectorAll("a[href]")].map((a) => [a.textContent, a.getAttribute("href")]);
    for (const account of [signedIn([{ orderId: "o1", productId: "saju" }]), signedIn([], [{ productId: "saju", currency: "paid", orderId: "o2" }])]) {
      setAccountForTests(account);
      const { container } = render(<EnLock spot="grade" path="/saju/grade" />);
      expect(open(container)).toEqual([["Open your reading", "/en/saju/reading?from=grade"]]);
      expect(locks(container)[0]!.textContent).toContain(lock.held);
      expect(checkoutLinks(locks(container)[0]!)).toEqual([]);
      cleanup();
    }
    const checkout = [["Get the full reading", "/en/pay/checkout?product=saju&returnTo=%2Fen%2Fsaju%2Freading"]];
    for (const account of [
      signedIn([{ orderId: "o4", productId: "tarot" }]),
      signedIn([{ orderId: "o5", productId: "tarot", held: true }]),
      signedIn([], [{ productId: "saju", currency: "gift", orderId: null }]),
      signedIn([], [], true),
      { payments: true, login: true, owner: false, user: null },
      null,
    ] as const) {
      setAccountForTests(account);
      const { container } = render(<EnLock spot="chart" path="/saju/chart" />);
      expect(open(container), JSON.stringify(account)).toEqual(checkout);
      expect(locks(container)[0]!.textContent, JSON.stringify(account)).not.toContain(lock.held);
      cleanup();
    }
  });

  it("with sales on, a lot of this reading on hold (a payment under review) shows the on-hold line and no checkout link, so it is not paid twice; a free lot beside it still opens", () => {
    flags({ pages: "1", sales: "1" });
    setAccountForTests(signedIn([{ orderId: "o3", productId: "saju", held: true }]));
    const { container } = render(<EnLock spot="chart" path="/saju/chart" />);
    const section = locks(container)[0]!;
    expect(within(section).getByRole("status").textContent).toBe(pay.orders.held);
    expect(checkoutLinks(section)).toEqual([]);
    expect(section.querySelectorAll("a[href]")).toHaveLength(0);
    expect(section.textContent).not.toContain(lock.cta);
    cleanup();

    setAccountForTests(signedIn([{ orderId: "o3", productId: "saju", held: true }, { orderId: "o6", productId: "saju" }]));
    const both = render(<EnLock spot="chart" path="/saju/chart" />);
    expect([...locks(both.container)[0]!.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))).toEqual(["/en/saju/reading"]);
    expect(locks(both.container)[0]!.textContent).not.toContain(pay.orders.held);
  });

  it("with sales off and the notify form on: the form for its product, no checkout link and no other button than the form's", () => {
    flags({ pages: "1", notify: "1" });
    const { container } = render(<EnLock spot="now" path="/now" />);
    expect(locks(container)).toHaveLength(1);
    const section = locks(container)[0]!;
    expect(checkoutLinks(section)).toEqual([]);
    const form = within(section).getByRole("form", { name: "Get one email when English readings open" });
    // the spot names its reading, so the form asks no choice of one
    expect(within(form).queryByRole("combobox")).toBeNull();
    expect(within(section).getAllByRole("button").map((b) => b.textContent)).toEqual(["Notify me"]);
    expect(section.textContent).toContain(lock.notSoldYet);
    expectScopedLinks(container);
  });

  it("shows the contents list, the sample with its label, the dollar price, the one-time line and the disclaimer, for each spot's reading", () => {
    flags({ pages: "1", notify: "1" });
    const prices: Record<string, string> = { tarot: "$3.99", saju: "$9.99", match: "$9.99", "newyear-2027": "$12.99" };
    for (const [spot, product] of Object.entries(LOCK_SPOTS)) {
      const { container } = render(<EnLock spot={spot as keyof typeof LOCK_SPOTS} path={PATHS[spot as keyof typeof LOCK_SPOTS]} />);
      const section = locks(container)[0]!;
      expect(section.getAttribute("data-en-lock"), spot).toBe(product);
      expect(within(section).getByRole("heading", { level: 2 }).textContent, spot).toBe(lock.spots[spot as keyof typeof lock.spots]);
      const contents = within(section).getByRole("list", { name: lock.contentsTitle });
      expect(within(contents).getAllByRole("listitem").map((li) => li.textContent), spot).toEqual(lock.contents[product as keyof typeof lock.contents]);
      const sample = sampleEn(product)!;
      const figure = within(section).getByRole("figure");
      expect(within(figure).getByText(sample.label), spot).toBeTruthy();
      for (const paragraph of sample.paragraphs) expect(figure.textContent, spot).toContain(paragraph);
      expect(section.textContent, spot).toContain(prices[product]);
      expect(section.textContent, spot).toContain(lock.oneTime);
      expect(section.textContent, spot).toContain(lock.disclaimer);
      cleanup();
    }
  });

  it("is placed per design 4: the chart and the grade card lead to the Four Pillars reading, the one-card page to tarot, the birth card to 2027; the home has no lock", () => {
    expect(LOCK_SPOTS).toEqual({ chart: "saju", grade: "saju", now: "tarot", birthCard: "newyear-2027" });
  });

  it("is mounted once on each of the four entry pages, from the page itself (a server file), and on no other English page: not the home (design 4: a product row only)", () => {
    const pages: Record<keyof typeof LOCK_SPOTS, string> = {
      chart: "app/(intl)/en/saju/chart/page.tsx",
      grade: "app/(intl)/en/saju/grade/page.tsx",
      now: "app/(intl)/en/now/page.tsx",
      birthCard: "app/(intl)/en/birth-card/[card]/page.tsx",
    };
    for (const [spot, file] of Object.entries(pages)) {
      const text = readFileSync(join(WEB, file), "utf8");
      // The chart page loads it through next/dynamic (its CSS would otherwise reshuffle a chunk the Korean pages load); the
      // other three import it plainly.
      expect(text, file).toMatch(
        spot === "chart"
          ? /^const EnLock = dynamic\(\(\) => import\("@\/components\/pay\/EnLock"\)\.then\(\(m\) => m\.EnLock\)\);\r?$/m
          : /^import \{ EnLock \} from "@\/components\/pay\/EnLock";\r?$/m,
      );
      expect(text.match(/<EnLock\b/g) ?? [], file).toHaveLength(1);
      expect(text, file).toMatch(new RegExp(`<EnLock spot="${spot}" path=`));
      expect(text, file).not.toMatch(/^\s*["']use client["']/);
    }
    const mounted = sourcesUnder(join(WEB, "app/(intl)/en")).filter((file) => /<EnLock\b/.test(readFileSync(file, "utf8")));
    expect(mounted.map(rel).sort()).toEqual(Object.values(pages).sort());
    expect(readFileSync(join(WEB, "app/(intl)/en/page.tsx"), "utf8")).not.toMatch(/EnLock/);
  });

  it("has no Hangul, no countdown, scarcity, discount, score or prediction, in either build", () => {
    for (const set of [{ pages: "1", notify: "1" }, { pages: "1", sales: "1" }]) {
      flags(set);
      for (const spot of Object.keys(LOCK_SPOTS) as Array<keyof typeof LOCK_SPOTS>) {
        const { container } = render(<EnLock spot={spot} path={PATHS[spot]} />);
        const text = container.textContent ?? "";
        expect(container.innerHTML, spot).not.toMatch(HANGUL);
        expect(text, spot).not.toMatch(/\b(?:countdown|timer|hurry|limited|discount|deal|score|rating|guarantee\w*|destin\w*|predict\w*|forecast\w*)\b|%|\byou(?:'ll|\s+will)\b|\bwas\s+\$/i);
        cleanup();
      }
    }
  });

  it("reaches no price table, payment, premium, Kakao, guide or test module, itself or through its imports, and reads no won() or SITE.price", () => {
    const file = join(WEB, "components/pay/EnLock.tsx");
    const source = readFileSync(file, "utf8");
    expect(source).toMatch(/\bINTL_USD_CENTS\b/);
    expect(source).toMatch(/\bformatMoney\(/);
    expect(source).not.toMatch(/\$\d|\b(?:399|999|799|1299|1999)\b/);
    const found = bannedReach([file], {
      modules: /(?:^|\/)lib\/(?:pay(?:\/|$)|premium(?:\/|$)|kakaoShare(?:\.[jt]sx?)?$|guide|testing\/)/,
      texts: [
        ["won", /\bimport\s*(?:type\s+)?\{[^}]*\bwon\b[^}]*\}|\bwon\s*\(/],
        ["SITE.price", /\bSITE\.price\b/],
      ],
    });
    expect(found).toEqual([]);
  }, 60_000);

  it("is a server component (its copy comes from the English JSON, which no client file may import)", () => {
    expect(readFileSync(join(WEB, "components/pay/EnLock.tsx"), "utf8")).not.toMatch(/^\s*["']use client["']/);
  });
});
