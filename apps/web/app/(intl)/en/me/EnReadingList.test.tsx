// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAccountForTests, setAccountForTests, type AccountState, type AccountUser } from "@/lib/account/client";
import myReadings from "@/lib/i18n/messages/en/myReadings.json";
import pay from "@/lib/i18n/messages/en/pay.json";
import products from "@/lib/i18n/messages/en/products.json";
import { bannedReach, WEB } from "@/lib/i18n/testing/importWalk";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnReadingList } from "./EnReadingList";

/**
 * "Your readings" on /en/me (plan 2026-12-07 review B2): no purchase is left without a way in. An unopened English lot shows
 * with Open to its reading's start page, or the on-hold line with no Open when its lots are all on hold, (the locks' table, lib/enStart.ts); every English reading saved shows, newest
 * first as the API answers, each opening /en/chapter/<id>.
 */

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href }, children) };
});

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", "1");
});
afterEach(() => {
  cleanup();
  resetAccountForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const HANGUL = /\p{Script=Hangul}/u;
const LIST = "/api/readings/en/list";
const T = Date.parse("2026-12-11T03:00:00Z");
const ID = (c: string) => c.repeat(20);

const signedIn = (unused: AccountUser["unused"] = []): AccountState => ({
  payments: true, login: true, owner: false, user: { nickname: "Guest", gift: null, unused, opening: [], google: true },
});

/** fetch answering the list path with `answer`; every path asked. */
function answering(answer: () => Response) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    if (url !== LIST) throw new TypeError(`unexpected fetch ${url}`);
    return answer();
  });
  return calls;
}

const view = () => render(<EnReadingList copy={myReadings} products={products} onHold={pay.orders.held} />);
const links = (root: HTMLElement) => within(root).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);

describe("EnReadingList (review B2)", () => {
  it("lists my English readings, each to its chapter, with the reading's English name and date", async () => {
    setAccountForTests(signedIn());
    const calls = answering(() => Response.json({ readings: [{ id: ID("a"), kind: "match", createdAt: T }, { id: ID("b"), kind: "tarot", createdAt: T - 86_400_000 }, { id: ID("c"), kind: "saju", createdAt: T - 2 * 86_400_000 }] }));
    const { container } = view();
    const list = await screen.findByRole("region", { name: myReadings.title });
    const date = (ms: number) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(ms);
    expect(links(list)).toEqual([
      [`${products.match.name} · ${date(T)}`, `/en/chapter/${ID("a")}`],
      [`${products.tarot.name} · ${date(T - 86_400_000)}`, `/en/chapter/${ID("b")}`],
      [`${products.saju.name} · ${date(T - 2 * 86_400_000)}`, `/en/chapter/${ID("c")}`],
    ]);
    expect(calls).toEqual([LIST]);
    expect(container.innerHTML).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("shows each unopened reading once: Open to its start page, or the on-hold line (no Open) when its lots are all on hold; the set id and an unknown product get no line", async () => {
    setAccountForTests(
      signedIn([
        { orderId: "o1", productId: "saju" },
        { orderId: "o2", productId: "saju" },
        { orderId: "o3", productId: "newyear-2027", set: true },
        { orderId: "o3", productId: "match", set: true },
        { orderId: "o4", productId: "tarot", held: true },
        { orderId: "o5", productId: "set-2027" },
        { orderId: "o6", productId: "nothing" },
        { orderId: "o7", productId: "tarot-deep", held: true },
        { orderId: "o8", productId: "tarot-deep" },
      ]),
    );
    answering(() => Response.json({ readings: [] }));
    const { container } = view();
    const ready = await screen.findByRole("region", { name: myReadings.readyTitle });
    expect(ready.textContent).toContain(myReadings.readyLead);
    expect(links(ready)).toEqual([
      ["Open", "/en/saju/reading"],
      ["Open", "/en/premium/newyear-2027"],
      ["Open", "/en/premium/match"],
      ["Open", "/en/premium/deep-tarot"],
    ]);
    expect(within(ready).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      `${products.saju.name} · Open`,
      `${products["newyear-2027"].name} · Open`,
      `${products.match.name} · Open`,
      `${products.tarot.name} · ${pay.orders.held}`,
      `${products["tarot-deep"].name} · Open`,
    ]);
    await waitFor(() => expect(screen.queryByRole("region", { name: myReadings.title })).toBeNull());
    expectScopedLinks(container);
  });

  it("says in English when the list cannot be loaded, and still shows what is ready to open", async () => {
    setAccountForTests(signedIn([{ orderId: "o1", productId: "tarot" }]));
    answering(() => new Response("nope", { status: 500 }));
    view();
    expect((await screen.findByRole("alert")).textContent).toBe(myReadings.loadError);
    expect(links(screen.getByRole("region", { name: myReadings.readyTitle }))).toEqual([["Open", "/en/tarot/new"]]);
  });

  it("shows nothing to a visitor, asks nothing, and nothing to an account with no reading and no lot", async () => {
    setAccountForTests({ payments: true, login: true, owner: false, user: null });
    const calls = answering(() => Response.json({ readings: [] }));
    const visitor = view();
    expect(visitor.container.innerHTML).toBe("");
    expect(calls).toEqual([]);
    cleanup();
    setAccountForTests(signedIn());
    const { container } = view();
    await waitFor(() => expect(calls).toEqual([LIST]));
    expect(container.innerHTML).toBe("");
  });

  it("reaches no payment, premium, Kakao or guide module, nor the reading-data modules the account view keeps out", () => {
    const found = bannedReach([join(WEB, "app/(intl)/en/me/EnReadingList.tsx")], {
      modules: /(?:^|\/)lib\/(?:pay(?:\/|$)|premium(?:\/|$)|kakaoShare(?:\.[jt]sx?)?$|guide|testing\/|reading\/validate|sajuTopics|sajuPrologue)/,
      texts: [["SITE.price", /\bSITE\.price\b/]],
    });
    expect(found).toEqual([]);
    expect(readFileSync(join(WEB, "app/(intl)/en/me/page.tsx"), "utf8")).toMatch(/<EnReadingList copy=\{myReadings\} products=\{products\} onHold=\{pay\.orders\.held\} \/>/);
  }, 60_000);
});
