import { readFileSync } from "node:fs";
import { expect, test, type BrowserContext, type Locator, type Page, type Request, type TestInfo } from "@playwright/test";
import type accountCopy from "../lib/i18n/messages/en/account.json";
import type chapterCopy from "../lib/i18n/messages/en/chapter.json";
import type lockCopy from "../lib/i18n/messages/en/lock.json";
import type payCopy from "../lib/i18n/messages/en/pay.json";
import type premiumCopy from "../lib/i18n/messages/en/premium.json";
import type productsCopy from "../lib/i18n/messages/en/products.json";
import type sajuFormCopy from "../lib/i18n/messages/en/sajuForm.json";
import type tarotCopy from "../lib/i18n/messages/en/tarot.json";
import { mockLogin, ownerPass } from "./opening";

/**
 * English sales end to end (plan 2026-12-07 task 11.2, design 4, 5.3, 5.6, 5.8, 5.11, 12.3), on the build mode that only
 * scripts/ops/gate3-lite.sh EN_COMMERCE=1 LOCALES_PREVIEW=en runs: a `next dev` (playwright.config.ts webServer) with English
 * routed and its three commerce flags, English sales open to the owner pass (STARLOG_INTL_PAY=owner) through the in-memory Dodo
 * (STARLOG_PAY=mock), the Google sign-in mock, mock AI and premium for the owner pass; E2E_EN_COMMERCE=1 asks the config for
 * those settings. Anywhere else every test here skips itself; in that mode /en/pricing must answer 200 (a miss fails, never
 * hides as a skip), as e2e/en.spec.ts does with E2E_EXPECT_EN.
 * Run alone: E2E_EN_COMMERCE=1 STARLOG_AI=mock pnpm e2e e2e/en-commerce.spec.ts --workers=1
 *
 * Owner mode lets only an owner-pass browser sign up (lib/pay/mode.ts loginOpen), so every account here is made with the pass.
 * The premium landings open a reading free for the pass (app/(intl)/en/premium/openMethod.ts methodFor), so the tests that walk
 * a landing to its checkout take the pass cookie off after signing up, meet the closed checkout, and put the same cookie back
 * there. Readings are written by mock AI; the copy checks (BANS) read our own copy around them, never the generated reading,
 * which its validator holds (lib/ai/validateIntl.ts).
 */

const COMMERCE = process.env.E2E_EN_COMMERCE === "1";
test.skip(!COMMERCE, "runs only in the English commerce gate mode (gate3-lite.sh EN_COMMERCE=1 LOCALES_PREVIEW=en; E2E_EN_COMMERCE=1)");

const NAV = 60_000;
const GENERATION = 180_000;
/** The premium readings are written part by part. */
const PREMIUM_GENERATION = 300_000;

const json = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as T;
const account = json<typeof accountCopy>("../lib/i18n/messages/en/account.json");
const chapter = json<typeof chapterCopy>("../lib/i18n/messages/en/chapter.json");
const lock = json<typeof lockCopy>("../lib/i18n/messages/en/lock.json");
const pay = json<typeof payCopy>("../lib/i18n/messages/en/pay.json");
const premium = json<typeof premiumCopy>("../lib/i18n/messages/en/premium.json");
const products = json<typeof productsCopy>("../lib/i18n/messages/en/products.json");
const sajuForm = json<typeof sajuFormCopy>("../lib/i18n/messages/en/sajuForm.json");
const tarot = json<typeof tarotCopy>("../lib/i18n/messages/en/tarot.json");
/** content/i18n/en/samples.json's label: "the example is nobody's own reading" (design 4). */
const SAMPLE_LABEL = json<{ label: string }>("../../../content/i18n/en/samples.json").label;

type Product = keyof typeof productsCopy;
type Reading = Exclude<Product, "set-2027">;

/** Design 3.1's dollar prices, written out: the screens must show these, whatever the code's table says. */
const PRICE: Readonly<Record<Product, string>> = {
  tarot: "$3.99",
  saju: "$9.99",
  "tarot-deep": "$7.99",
  match: "$9.99",
  "newyear-2027": "$12.99",
  "set-2027": "$19.99",
};
/** Design 3.1: the set saves the real difference, 22.98 − 19.99. */
const SET_SAVING = "$2.99";
/** Design 3.3: the set with the 2027 reading opened refunds 1999 − 1299 cents. */
const SET_REFUND_AFTER_2027 = "$7.00";

/** The three premium landings (app/(intl)/en/premium/EnPremiumLanding.tsx LANDING_PATHS, with /en). */
const LANDING = { match: "/en/premium/match", "newyear-2027": "/en/premium/newyear-2027", "tarot-deep": "/en/premium/deep-tarot" } as const;

/**
 * The English copy bans of lib/i18n/messages/en/commerce.test.ts (BANS there; app/(intl)/en/premium/copyBans.en.test.tsx holds
 * the same rules without the payment vendors), written out because a test file's constants cannot be imported here. The banned
 * words are written with a bracketed letter, so this file's own text holds none of them (lib/i18n/enCopy.test.ts reads copy).
 */
const MONTH = "January|February|March|April|May|June|July|August|September|October|November|December";
const BANS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Hangul", /\p{Script=Hangul}/u],
  ["b·eta", /\bb[e]ta\b/i],
  [
    "vendor or model name",
    /\b(?:Cl[a]ude|Anthr[o]pic|Op[u]s|Sonn[e]t|Haik[u]|G[P]T|ChatG[P]T|Open[A]I|Gem[i]ni|LL[M]|Llama|Mistral|Dodo|Toss|Stripe|Paddle|PayPal|Lemon ?Squeezy)\b|\blanguage m[o]del\b/i,
  ],
  [
    "prediction",
    new RegExp(
      [
        String.raw`\byou(?:'ll|’ll|\s+will)\b`,
        String.raw`\bwill\s+happen\b`,
        String.raw`\b(?:is|are|am)\s+going\s+to\b`,
        String.raw`\bguarant[e]e`,
        String.raw`\bdest[i]n(?:ed|y)\b`,
        String.raw`\bcertain\s+to\b`,
        String.raw`\bpredict`,
        String.raw`\bforecast`,
        String.raw`\bprophe(?:cy|sy|t)`,
        String.raw`\bfortune`,
        String.raw`\bin\s+(?:${MONTH})\b[^.]*\bwill\b`,
      ].join("|"),
      "i",
    ),
  ],
  ["score", /\bscores?\b|\brating\b|\b\d+\s?(?:\/|out of)\s?\d+\b|\d\s?%/i],
  ["fake urgency or discount", /\bonly\s+\d+\s+left\b|\bhurry\b|\blimited[- ]time\b|\bcountdown\b|\bends\s+(?:in|soon)\b|\boff\s+today\b|\bwas\s+\$/i],
  ["gender guess", /\b(?:he|she|him|his|her|hers)\b/i],
];

const bannedIn = (where: string, text: string): string[] =>
  BANS.flatMap(([name, ban]) => {
    const hit = text.match(ban);
    return hit ? [`${where}: ${name}: "${hit[0]}"`] : [];
  });

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

/** The English checkout of `product`, coming back to `returnTo` (components/pay/EnLock.tsx builds it the same way). */
const checkoutHref = (product: Product, returnTo: string) => `/en/pay/checkout?${new URLSearchParams({ product, returnTo })}`;

/** A fresh mock account name per test and project (lib/account/google.ts keeps [A-Za-z0-9_-], 40 at most). */
const accountName = (tag: string, info: TestInfo) => `en-${tag}-${info.project.name}-${Date.now().toString(36)}`;

let warmed = false;
test.beforeAll(async ({ playwright }, info) => {
  if (!COMMERCE || warmed) return;
  warmed = true;
  // `next dev` compiles a route on its first request (e2e/global-setup.ts warms the Korean ones): the English pages once each.
  info.setTimeout(900_000);
  const request = await playwright.request.newContext({ baseURL: info.project.use.baseURL });
  for (const path of [
    "/en/pricing",
    "/en/now",
    "/en/saju/new",
    "/en/saju/chart",
    "/en/saju/reading",
    "/en/birth-card/hermit",
    "/en/tarot/new",
    "/en/tarot/draw",
    "/en/tarot/result",
    checkoutHref("tarot", "/en"),
    "/en/pay/mock?session=cks_mock_0",
    "/en/pay/success",
    LANDING.match,
    LANDING["newyear-2027"],
    LANDING["tarot-deep"],
    "/en/me",
    "/en/chapter/aaaaaaaaaaaaaaaaaaaa",
  ]) {
    const response = await request.get(path, { timeout: 180_000 });
    expect(response.status(), `warm-up ${path}`).toBeLessThan(500);
  }
  await request.dispose();
});

test.beforeEach(async ({ page, request }, info) => {
  expect(
    (await request.get("/en/pricing")).status(),
    "/en/pricing must answer 200 in the commerce mode: the dev server needs E2E_EN_COMMERCE=1's settings (playwright.config.ts)",
  ).toBe(200);
  // An address of its own per test, as e2e/pay-flow.spec.ts does, so the rate limits of one test never meet another's.
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.12.${info.workerIndex}.${Math.floor(Math.random() * 250)}` });
});

// ---- checks ----

/**
 * Text a visitor meets outside the parts marked Korean, as e2e/en.spec.ts koreanOutsideAllowed reads it (that spec is not
 * imported: importing it would declare its tests here): visible text, the labels read out, the title, and any lang="ko"
 * element holding Hangul that is neither the 한국어 link nor a footer business value.
 */
async function koreanOutsideAllowed(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
    const found: string[] = [];
    if (HANGUL.test(document.title)) found.push(`title: ${document.title}`);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      const text = node.textContent ?? "";
      if (!parent || !HANGUL.test(text) || parent.closest('script, style, noscript, template, [lang="ko"]') || !parent.checkVisibility()) continue;
      found.push(`text: ${text.trim().slice(0, 60)}`);
    }
    for (const el of document.body.querySelectorAll("[aria-label], [alt], [title], [placeholder]")) {
      if (el.closest('[lang="ko"]') || !el.checkVisibility()) continue;
      for (const name of ["aria-label", "alt", "title", "placeholder"]) {
        const value = el.getAttribute(name) ?? "";
        if (HANGUL.test(value)) found.push(`${name}: ${value.slice(0, 60)}`);
      }
    }
    for (const el of document.body.querySelectorAll('[lang="ko"]')) {
      if (HANGUL.test(el.textContent ?? "") && !el.matches('a[hreflang="ko"], [data-i18n-allow="ko"]')) found.push(`lang="ko": ${el.outerHTML.slice(0, 80)}`);
    }
    return found;
  });
}

/**
 * Every English page these tests visit: lang="en", no Hangul outside the parts marked Korean (design 2.3, 7.3), and, inside
 * `copy` (our own copy on that page: a lock, a checkout, an account page, a next offer), none of the banned phrases.
 */
async function expectEnglish(page: Page, where: string, copy?: Locator): Promise<void> {
  await expect(page.locator("html"), `${where}: lang`).toHaveAttribute("lang", "en");
  expect(await koreanOutsideAllowed(page), `${where}: Hangul outside the parts marked Korean`).toEqual([]);
  if (copy) expect(bannedIn(where, (await copy.allInnerTexts()).join("\n")), `${where}: banned phrases`).toEqual([]);
}

// ---- accounts and the owner pass ----

/** A POST from this page's origin (the account routes refuse others). */
async function post(page: Page, info: TestInfo, path: string, data: unknown) {
  return page.request.post(path, { data, headers: { origin: new URL(info.project.use.baseURL!).origin } });
}

/**
 * A new Google account `name` on this browser (the mock: STARLOG_GOOGLE=mock), signed in on /en/me. Owner mode lets only an
 * owner-pass browser sign up, so the pass is taken first (e2e/opening.ts ownerPass waits out its five-a-minute limit).
 */
async function signUp(page: Page, info: TestInfo, name: string): Promise<void> {
  await ownerPass(page, info);
  const res = await post(page, info, "/api/auth/age", { ageConfirmed: true, returnTo: "/en/me", provider: "google" });
  expect(res.ok(), "age check").toBe(true);
  const { url } = (await res.json()) as { url: string };
  await page.goto(`${url}&mockUser=${encodeURIComponent(name)}`);
  await page.waitForURL((u) => u.pathname === "/en/me", { timeout: NAV });
  expect(new URL(page.url()).searchParams.get("login") ?? "ok", "mock Google sign-in").toBe("ok");
  await expect(page.getByText(account.provider.google, { exact: true })).toBeVisible({ timeout: NAV });
}

/** The same mock Google account for the next sign-in or deletion re-check this page starts (both answer {url}). */
async function pinGoogleUser(page: Page, name: string): Promise<void> {
  for (const path of ["/api/auth/age", "/api/account/delete-intent"]) {
    await page.route(
      (url) => url.pathname === path,
      async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as { url?: string };
        await route.fulfill({ response, json: body.url ? { ...body, url: `${body.url}&mockUser=${encodeURIComponent(name)}` } : body });
      },
    );
  }
}

type Cookie = Awaited<ReturnType<BrowserContext["cookies"]>>[number];

/** Takes the owner pass (lib/security/owner.ts sl_owner) off this browser and returns it; the session stays. */
async function dropPass(page: Page): Promise<Cookie> {
  const pass = (await page.context().cookies()).find((cookie) => cookie.name === "sl_owner");
  expect(pass, "the owner pass cookie").toBeDefined();
  await page.context().clearCookies({ name: "sl_owner" });
  return pass!;
}

/** Puts the same pass back (a new one would meet OWNER_LOGIN_LIMITER). */
async function restorePass(page: Page, pass: Cookie): Promise<void> {
  await page.context().addCookies([pass]);
}

// ---- buying ----

/** A lock (components/pay/EnLock.tsx), the one on its page: its title, the sample, the price and the checkout link. */
async function expectLock(page: Page, spot: keyof typeof lock.spots, product: Reading, returnTo: string): Promise<Locator> {
  const section = page.locator(`section[data-en-lock="${product}"]`);
  await expect(section).toBeVisible({ timeout: NAV });
  await expect(page.locator("section[data-en-lock]"), "one lock per screen (design 4)").toHaveCount(1);
  await expect(section.getByRole("heading", { level: 2 })).toHaveText(lock.spots[spot]);
  await expect(section.locator("figure figcaption")).toHaveText(SAMPLE_LABEL);
  await expect(section).toContainText(PRICE[product]);
  const cta = section.getByRole("link", { name: lock.cta, exact: true });
  await expect(cta).toHaveAttribute("href", checkoutHref(product, returnTo));
  return cta;
}

/** The English checkout of `product`: its name, price and the lines design 4 requires on it. */
async function expectCheckout(page: Page, product: Product): Promise<Locator> {
  await page.waitForURL((u) => u.pathname === "/en/pay/checkout" && u.searchParams.get("product") === product, { timeout: NAV });
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: pay.checkout.title })).toBeVisible({ timeout: NAV });
  await expect(main.getByRole("heading", { level: 2, name: products[product].name })).toBeVisible();
  await expect(main.getByText(PRICE[product], { exact: true })).toBeVisible();
  await expect(main.getByText(pay.oneTime, { exact: true })).toBeVisible();
  await expect(main.getByText(pay.disclaimer, { exact: true })).toBeVisible();
  await expect(main.getByRole("link", { name: pay.terms, exact: true })).toHaveAttribute("href", "/en/terms");
  await expect(main.getByRole("link", { name: pay.refundPolicy, exact: true })).toHaveAttribute("href", "/en/refund");
  return main;
}

/** The checkout as a browser without the pass sees it: not on sale, no pay button. */
async function expectCheckoutClosed(page: Page, where: string): Promise<void> {
  const main = page.getByRole("main");
  await expect(main.getByRole("status").filter({ hasText: pay.notOnSale })).toBeVisible({ timeout: NAV });
  await expect(main.getByRole("button", { name: pay.checkout.pay })).toHaveCount(0);
  await expectEnglish(page, where, main);
}

/**
 * On an open checkout: the consent box, Continue to the mock payment page (/en/pay/mock, plan task 7.3), Pay, and back to
 * `returnTo` through /en/pay/success. `holdSuccess`: the success page is held (its confirm call waits) while it is checked.
 */
async function payAtCheckout(page: Page, returnTo: string, { holdSuccess = false } = {}): Promise<void> {
  const main = page.getByRole("main");
  const button = main.getByRole("button", { name: pay.checkout.pay });
  await expect(button).toBeVisible({ timeout: NAV });
  await expect(button).toBeDisabled();
  await main.getByRole("checkbox", { name: pay.checkout.consent }).check();
  await expect(button).toBeEnabled();
  await expectEnglish(page, "checkout", main);
  await button.click();
  await page.waitForURL((u) => u.pathname === "/en/pay/mock", { timeout: NAV });
  await expect(page.getByRole("heading", { level: 1, name: pay.mock.title })).toBeVisible({ timeout: NAV });
  await expectEnglish(page, "/en/pay/mock", page.getByRole("main"));
  let release = () => {};
  if (holdSuccess) {
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/pay/dodo/confirm", async (route) => {
      await held;
      await route.continue();
    });
  }
  await page.getByRole("button", { name: pay.mock.pay, exact: true }).click();
  if (holdSuccess) {
    await page.waitForURL((u) => u.pathname === "/en/pay/success", { timeout: NAV });
    await expect(page.getByRole("heading", { level: 1, name: pay.success.title })).toBeVisible({ timeout: NAV });
    await expectEnglish(page, "/en/pay/success", page.getByRole("main"));
    release();
  }
  await page.waitForURL((u) => `${u.pathname}${u.search}` === returnTo || u.pathname === returnTo, { timeout: GENERATION });
}

/** Buys `product` from its checkout, coming back to `returnTo`. */
async function buy(page: Page, product: Product, returnTo: string): Promise<void> {
  await page.goto(checkoutHref(product, returnTo));
  await expectCheckout(page, product);
  await payAtCheckout(page, returnTo);
}

// ---- forms and readings ----

/** Born in Singapore (design 7.1), on the English birth form inside `form`; returns the place id the form picked. */
async function fillSingaporeBirth(form: Locator, birth: { year: number; month: number; day: number; gender: "female" | "male" }, consent: string, submit: string): Promise<string> {
  await form.getByLabel(sajuForm.date.year.label, { exact: true }).selectOption(String(birth.year));
  await form.getByLabel(sajuForm.date.month.label, { exact: true }).selectOption(String(birth.month));
  await form.getByLabel(sajuForm.date.day.label, { exact: true }).selectOption(String(birth.day));
  await form.getByRole("button", { name: sajuForm.gender[birth.gender], exact: true }).click();
  await form.getByLabel(sajuForm.place.country.label, { exact: true }).selectOption("SG");
  // A country with one place has it picked (EnSajuForm pickCountry).
  const city = form.getByLabel(sajuForm.place.city.label, { exact: true });
  await expect(city.locator("option:checked")).toHaveText("Singapore");
  const placeId = await city.inputValue();
  expect(placeId).not.toBe("");
  await form.getByText(consent, { exact: true }).click();
  await form.getByRole("button", { name: submit, exact: true }).click();
  return placeId;
}

/** The first POST to `path`'s body (a reading request), as sent. */
const firstPost = (page: Page, path: string, timeout = GENERATION): Promise<Request> =>
  page.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname === path, { timeout });

/** The reading is open in the English chapter (/en/chapter/<id>, plan tasks 8.3, 8.4). */
async function expectChapter(page: Page, timeout: number): Promise<void> {
  await page.waitForURL((u) => /^\/en\/chapter\/[a-z0-9]{20}$/.test(u.pathname), { timeout });
  await expect(page.getByRole("main").getByText(chapter.disclaimer, { exact: true }).first()).toBeVisible({ timeout: NAV });
  await expectEnglish(page, "chapter");
}

/**
 * The one next offer at the foot of a reading (design 4; app/(intl)/en/chapter/[id]/parts.tsx NextOffer), its copy clean, and
 * its link reaching the product's English landing; none for `null`.
 */
async function expectNextOffer(page: Page, product: keyof typeof LANDING | null): Promise<void> {
  const offers = page.locator("[data-next-offer]");
  if (product === null) return expect(offers).toHaveCount(0);
  await expect(offers).toHaveCount(1);
  await expect(offers).toHaveAttribute("data-next-offer", product);
  await expect(offers.getByRole("heading", { level: 2, name: chapter.next.title })).toBeVisible();
  await expectEnglish(page, "next offer", offers);
  const link = offers.getByRole("link", { name: chapter.next.action, exact: true });
  await expect(link).toHaveAttribute("href", LANDING[product]);
  await link.click();
  await page.waitForURL((u) => u.pathname === LANDING[product], { timeout: NAV });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(products[product].name, { timeout: NAV });
}

/** A premium landing (plan task 8.5): its name, price, contents and the sample, our copy clean. */
async function expectLanding(page: Page, product: keyof typeof LANDING): Promise<Locator> {
  await page.goto(LANDING[product]);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(products[product].name, { timeout: NAV });
  await expect(main).toContainText(PRICE[product]);
  await expect(main.getByRole("list", { name: lock.contentsTitle })).toBeVisible();
  await expect(main.locator("figure figcaption")).toHaveText(SAMPLE_LABEL);
  await expectEnglish(page, LANDING[product], main);
  return main;
}

/** Who, the first topic and the first period, in the English question builder's sections (`group`: the deep tarot's groups). */
async function buildWorkQuestion(scope: Locator, role: "region" | "group"): Promise<void> {
  await scope.getByRole(role, { name: tarot.new.whoLabel, exact: true }).getByRole("button", { name: tarot.who.work, exact: true }).click();
  await scope.getByRole(role, { name: tarot.new.whatLabel, exact: true }).getByRole("button").first().click();
  await scope.getByRole(role, { name: tarot.new.whenLabel, exact: true }).getByRole("button").first().click();
}

/** Taps `count` face-down cards of the table (Card 1, Card 2, …). */
async function pickCards(page: Page, count: number): Promise<void> {
  const table = page.getByRole("group", { name: tarot.draw.table });
  for (let n = 1; n <= count; n++) await table.getByRole("button", { name: fill(tarot.draw.card, { n: String(n) }), exact: true }).click();
}

/** The English account page's purchases (app/(intl)/en/me/EnOrderHistory.tsx). */
const purchases = (page: Page) => page.getByRole("region", { name: pay.orders.title });

// ---- the five readings ----

test("tarot: the /en/now lock shows a sample and goes to checkout; paid with the mock, the three-card reading opens as paid and offers Deep tarot", async ({ page }, info) => {
  test.setTimeout(600_000);
  await signUp(page, info, accountName("tarot", info));

  // 1. /en/now: a card drawn, then the one lock under it, with its sample.
  await page.goto("/en/now");
  await page.getByLabel("Your question").fill("Should I take the evening course?");
  await expect(page.getByRole("group", { name: "Pick 1 of 21 cards" }).getByRole("button", { name: /^Card \d+$/ })).toHaveCount(21, { timeout: NAV });
  // The cards overlap: tap the middle of one that is on top there (as e2e/en.spec.ts does).
  const point = await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>("button[data-card]")) {
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue;
      if (document.elementFromPoint(x, y)?.closest("button") === el) return { x, y };
    }
    return null;
  });
  expect(point, "a card on the table shows its middle").not.toBeNull();
  await page.mouse.click(point!.x, point!.y);
  await expect(page.getByRole("region", { name: "Your card for right now" })).toBeVisible({ timeout: NAV });
  const cta = await expectLock(page, "now", "tarot", "/en/tarot/new");
  await expectEnglish(page, "/en/now", page.locator("section[data-en-lock]"));

  // 2. The checkout, the mock payment page and the success page (held while it is checked), back to the tarot builder.
  await cta.click();
  await expectCheckout(page, "tarot");
  await payAtCheckout(page, "/en/tarot/new", { holdSuccess: true });

  // 3. Question, three cards, and the result's lock opens the purchase (not the owner pass: the purchase comes first).
  await expect(page.getByRole("heading", { level: 1, name: tarot.new.title })).toBeVisible({ timeout: NAV });
  await buildWorkQuestion(page.getByRole("main"), "region");
  await expectEnglish(page, "/en/tarot/new");
  await page.getByRole("link", { name: tarot.new.next, exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/en/tarot/draw", { timeout: NAV });
  await expectEnglish(page, "/en/tarot/draw");
  await pickCards(page, 3);
  await page.waitForURL((u) => u.pathname === "/en/tarot/result", { timeout: NAV });
  const locked = page.getByRole("region", { name: tarot.result.lockTitle });
  await expect(locked).toBeVisible({ timeout: NAV });
  await expectEnglish(page, "/en/tarot/result (locked)", locked);
  const sent = firstPost(page, "/api/tarot/reading");
  await locked.getByRole("button", { name: tarot.result.open, exact: true }).click();
  expect((await sent).postDataJSON()).toMatchObject({ locale: "en", unlock: { method: "paid" } });

  // 4. The reading, then its one next offer: Deep tarot (design 4).
  await expect(page.getByRole("region", { name: tarot.result.glance })).toBeVisible({ timeout: GENERATION });
  await expectEnglish(page, "/en/tarot/result (open)");
  const offer = page.getByRole("region", { name: products["tarot-deep"].name });
  await expectEnglish(page, "tarot next offer", offer);
  const deep = offer.getByRole("link", { name: tarot.result.offerCta, exact: true });
  await expect(deep).toHaveAttribute("href", LANDING["tarot-deep"]);
  await deep.click();
  await page.waitForURL((u) => u.pathname === LANDING["tarot-deep"], { timeout: NAV });

  // 5. Seen again later: the account lists it, paid and opened.
  await page.goto("/en/me");
  await expect(purchases(page).getByRole("listitem")).toHaveCount(1, { timeout: NAV });
  await expect(purchases(page)).toContainText(`${products.tarot.name} · ${PRICE.tarot} · ${pay.orders.status.paid} · ${pay.orders.opened}`);
});

test("saju: a Singapore birth on /en/saju/new, the chart's lock and sample, checkout, mock payment, the reading written for Singapore, and Compatibility offered next", async ({ page }, info) => {
  test.setTimeout(600_000);
  await signUp(page, info, accountName("saju", info));

  // 1. The birth form, born in Singapore; the chart, and its one lock.
  await page.goto("/en/saju/new");
  await expectEnglish(page, "/en/saju/new");
  const placeId = await fillSingaporeBirth(page.getByRole("main"), { year: 1990, month: 5, day: 17, gender: "female" }, sajuForm.consent, sajuForm.submit);
  await page.waitForURL((u) => u.pathname === "/en/saju/chart", { timeout: NAV });
  const cta = await expectLock(page, "chart", "saju", "/en/saju/reading");
  await expectEnglish(page, "/en/saju/chart", page.locator("section[data-en-lock]"));

  // 2. Checkout and the mock payment, back to the reading's start.
  await cta.click();
  await expectCheckout(page, "saju");
  await payAtCheckout(page, "/en/saju/reading");

  // 3. The saved Singapore birth, confirmed, is written with the purchase.
  const start = page.getByRole("main");
  await expect(start.getByText(premium.saju.confirm, { exact: true })).toBeVisible({ timeout: NAV });
  await expect(start.locator("[data-birth-summary]")).toContainText("Singapore");
  await expectEnglish(page, "/en/saju/reading", start);
  const sent = firstPost(page, "/api/saju/reading");
  await start.getByRole("button", { name: premium.form.submit, exact: true }).click();
  expect((await sent).postDataJSON()).toMatchObject({ locale: "en", unlock: { method: "paid" }, birth: { placeId } });

  // 4. The reading, and Compatibility next (design 4: saju from the chart).
  await expectChapter(page, GENERATION);
  await expectNextOffer(page, "match");
});

test("2027: the birth card's lock and sample, checkout, mock payment, a Singapore birth on the 2027 landing, the reading, and Compatibility offered next", async ({ page }, info) => {
  test.setTimeout(900_000);
  await signUp(page, info, accountName("2027", info));

  // 1. The birth card page and its one lock, to the 2027 checkout.
  await page.goto("/en/birth-card/hermit");
  const cta = await expectLock(page, "birthCard", "newyear-2027", LANDING["newyear-2027"]);
  await expectEnglish(page, "/en/birth-card/hermit", page.locator("section[data-en-lock]"));
  await cta.click();
  await expectCheckout(page, "newyear-2027");
  await payAtCheckout(page, LANDING["newyear-2027"]);

  // 2. Back on the landing: Start, born in Singapore, written with the purchase.
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(products["newyear-2027"].name, { timeout: NAV });
  await main.getByRole("button", { name: premium.start, exact: true }).click();
  await expect(main.getByRole("heading", { level: 2, name: premium.form["newyear-2027"].title })).toBeVisible();
  const sent = firstPost(page, "/api/premium/newyear-2027/reading");
  const placeId = await fillSingaporeBirth(main, { year: 1988, month: 11, day: 2, gender: "male" }, sajuForm.consent, premium.form.submit);
  expect((await sent).postDataJSON()).toMatchObject({ locale: "en", unlock: { method: "paid" }, birth: { placeId } });

  // 3. The reading, and Compatibility next (the 2027 reading is bought: chapterView nextOfferFor).
  await expectChapter(page, PREMIUM_GENERATION);
  await expectNextOffer(page, "match");
});

test("compatibility: the landing's sample, two Singapore births, a checkout closed without the owner pass and open with it, mock payment, the reading, and 2027 offered next", async ({ page }, info) => {
  test.setTimeout(900_000);
  await signUp(page, info, accountName("match", info));
  const pass = await dropPass(page);

  // 1. The landing (price, contents, sample), then both birth forms and who the other person is.
  const main = await expectLanding(page, "match");
  await main.getByRole("button", { name: premium.start, exact: true }).click();
  await expect(main.getByRole("heading", { level: 2, name: premium.form.match.me })).toBeVisible();
  const mine = await fillSingaporeBirth(main, { year: 1991, month: 3, day: 9, gender: "female" }, sajuForm.consent, premium.form.match.next);
  await expect(main.getByRole("heading", { level: 2, name: premium.form.match.partner })).toBeVisible();
  const theirs = await fillSingaporeBirth(main, { year: 1989, month: 7, day: 23, gender: "male" }, premium.form.match.partnerCopy.consent, premium.form.match.next);
  await main.getByRole("radio", { name: premium.form.match.relation.friend, exact: true }).check();
  await main.getByLabel(premium.form.match.label.label).fill("Sam");
  await main.getByRole("button", { name: premium.form.submit, exact: true }).click();

  // 2. No purchase yet: the buy state, its checkout closed for a browser without the pass.
  await expect(main.getByText(premium.form.buyFirst, { exact: true })).toBeVisible({ timeout: NAV });
  await expectEnglish(page, `${LANDING.match} (buy)`, main);
  await main.getByRole("link", { name: premium.form.buy, exact: true }).click();
  await expectCheckout(page, "match");
  await expectCheckoutClosed(page, "checkout without the owner pass");

  // 3. The pass back: open; paid with the mock, back on the landing, where the kept details are written with the purchase.
  await restorePass(page, pass);
  await page.reload();
  const sent = firstPost(page, "/api/premium/match/reading", PREMIUM_GENERATION);
  await payAtCheckout(page, LANDING.match);
  expect((await sent).postDataJSON()).toMatchObject({ locale: "en", unlock: { method: "paid" }, relation: "friend", me: { birth: { placeId: mine } }, partner: { birth: { placeId: theirs } } });

  // 4. The reading, and the 2027 reading next.
  await expectChapter(page, PREMIUM_GENERATION);
  await expectNextOffer(page, "newyear-2027");
});

test("deep tarot: the landing's sample, the question and ten cards, checkout, mock payment, the reading, and no next offer (chapterView: deep tarot offers nothing)", async ({ page }, info) => {
  test.setTimeout(900_000);
  await signUp(page, info, accountName("deep", info));
  const pass = await dropPass(page);

  // 1. The landing, the question and the ten-card draw.
  const main = await expectLanding(page, "tarot-deep");
  await main.getByRole("button", { name: premium.start, exact: true }).click();
  await buildWorkQuestion(main, "group");
  await main.getByRole("button", { name: tarot.new.next, exact: true }).click();
  await pickCards(page, 10);

  // 2. The buy state, to the checkout (closed without the pass), then open with it.
  await expect(main.getByText(premium.form.buyFirst, { exact: true })).toBeVisible({ timeout: NAV });
  await expectEnglish(page, `${LANDING["tarot-deep"]} (buy)`, main);
  await main.getByRole("link", { name: premium.form.buy, exact: true }).click();
  await expectCheckout(page, "tarot-deep");
  await expectCheckoutClosed(page, "checkout without the owner pass");
  await restorePass(page, pass);
  await page.reload();
  const sent = firstPost(page, "/api/premium/tarot-deep/reading", PREMIUM_GENERATION);
  await payAtCheckout(page, LANDING["tarot-deep"]);
  expect((await sent).postDataJSON()).toMatchObject({ locale: "en", unlock: { method: "paid" } });

  // 3. The reading; design 4 names no offer after deep tarot, and the chapter shows none.
  await expectChapter(page, PREMIUM_GENERATION);
  await expectNextOffer(page, null);
});

// ---- the set, refunds, deletion ----

test("the set: offered on the 2027 landing at $19.99 (save $2.99), its checkout lists both readings; paid, 2027 opens from it, and /en/me refunds the unopened part, $7.00", async ({ page }, info) => {
  test.setTimeout(900_000);
  await signUp(page, info, accountName("set", info));
  const pass = await dropPass(page);

  // 1. The 2027 landing, a Singapore birth, the buy state offering the set as its second way.
  const main = await expectLanding(page, "newyear-2027");
  await main.getByRole("button", { name: premium.start, exact: true }).click();
  const placeId = await fillSingaporeBirth(main, { year: 1993, month: 1, day: 30, gender: "female" }, sajuForm.consent, premium.form.submit);
  await expect(main.getByText(premium.form.buyFirst, { exact: true })).toBeVisible({ timeout: NAV });
  const set = main.getByRole("link", { name: fill(premium.form.set, { name: products["set-2027"].name, price: PRICE["set-2027"], saving: SET_SAVING }), exact: true });
  await expect(set).toHaveAttribute("href", checkoutHref("set-2027", LANDING["newyear-2027"]));
  await set.click();

  // 2. The set's checkout: both readings named, closed without the pass, open with it.
  const checkout = await expectCheckout(page, "set-2027");
  await expect(checkout.getByRole("list", { name: pay.checkout.setIncludes }).getByRole("listitem")).toHaveText([products["newyear-2027"].name, products.match.name]);
  await expectCheckoutClosed(page, "set checkout without the owner pass");
  await restorePass(page, pass);
  await page.reload();
  const sent = firstPost(page, "/api/premium/newyear-2027/reading", PREMIUM_GENERATION);
  await payAtCheckout(page, LANDING["newyear-2027"]);
  expect((await sent).postDataJSON()).toMatchObject({ locale: "en", unlock: { method: "paid" }, birth: { placeId } });
  await expectChapter(page, PREMIUM_GENERATION);

  // 3. /en/me: the set, one reading opened; its refund is the compatibility part only (design 3.3).
  await page.goto("/en/me");
  const orders = purchases(page);
  await expect(orders.getByRole("listitem")).toHaveCount(1, { timeout: NAV });
  await expect(orders).toContainText(`${products["set-2027"].name} · ${PRICE["set-2027"]} · ${pay.orders.status.paid}`);
  await expectEnglish(page, "/en/me (set)", orders);
  await orders.getByRole("button", { name: fill(pay.orders.refund, { amount: SET_REFUND_AFTER_2027 }), exact: true }).click();
  await expect(orders.getByText(fill(pay.orders.refundConfirm, { amount: SET_REFUND_AFTER_2027 }), { exact: true })).toBeVisible();
  await orders.getByRole("button", { name: pay.orders.refundYes, exact: true }).click();
  await expect(orders.getByRole("status")).toHaveText(fill(pay.orders.refunded, { amount: SET_REFUND_AFTER_2027 }), { timeout: NAV });
  await expect(orders.getByRole("button", { name: /^Refund / })).toHaveCount(0);

  // The buttons above also vanish through EnOrderHistory's own `done` state, so the saved order is read again: a fresh /en/me
  // says "Partly refunded", and the API holds 700 refunded with the 2027 reading opened.
  await page.goto("/en/me");
  await expect(purchases(page).getByText(fill(pay.orders.partRefunded, { amount: SET_REFUND_AFTER_2027 }), { exact: true })).toBeVisible({ timeout: NAV });
  const history = ((await (await page.request.get("/api/pay/orders?locale=en")).json()) as { orders: Array<{ productId: string; refunded: number; opened: boolean; openedProducts: string[] }> }).orders;
  const setOrder = history.find((order) => order.productId === "set-2027");
  expect(setOrder, "the set order in /api/pay/orders?locale=en").toBeDefined();
  expect(setOrder).toMatchObject({ refunded: 700, opened: true });
  expect(setOrder!.openedProducts).toContain("newyear-2027");
});

test("refund from /en/me: an unopened saju purchase shows its refund button and refunds $9.99 in full", async ({ page }, info) => {
  test.setTimeout(300_000);
  await signUp(page, info, accountName("refund", info));
  await buy(page, "saju", "/en/me");

  const orders = purchases(page);
  await expect(orders.getByRole("listitem")).toHaveCount(1, { timeout: NAV });
  await expect(orders).toContainText(`${products.saju.name} · ${PRICE.saju} · ${pay.orders.status.paid} · ${pay.orders.unopened}`);
  await expectEnglish(page, "/en/me", orders);
  await orders.getByRole("button", { name: fill(pay.orders.refund, { amount: PRICE.saju }), exact: true }).click();
  await expect(orders.getByText(fill(pay.orders.refundConfirm, { amount: PRICE.saju }), { exact: true })).toBeVisible();
  await orders.getByRole("button", { name: pay.orders.refundYes, exact: true }).click();
  await expect(orders.getByRole("status")).toHaveText(fill(pay.orders.refunded, { amount: PRICE.saju }), { timeout: NAV });
  await expect(orders).toContainText(`${products.saju.name} · ${PRICE.saju} · ${pay.orders.status.refunded}`, { timeout: NAV });
  await expectEnglish(page, "/en/me (refunded)", orders);
});

test("account deletion from /en/me with an unopened order: the notice names its refund, Google confirms, and the account is gone", async ({ page }, info) => {
  test.setTimeout(300_000);
  const name = accountName("delete", info);
  await signUp(page, info, name);
  await buy(page, "tarot", "/en/me");
  await expect(purchases(page)).toContainText(`${products.tarot.name} · ${PRICE.tarot} · ${pay.orders.status.paid} · ${pay.orders.unopened}`, { timeout: NAV });

  // The English delete sheet (plan task 7.6): the unopened English order and what deleting refunds for it.
  await page.getByRole("button", { name: account.delete.open, exact: true }).click();
  const sheet = page.getByRole("region", { name: account.delete.title });
  await expect(sheet).toContainText(pay.deleteNotice.refunds);
  await expect(sheet).toContainText(fill(pay.deleteNotice.refundLine, { product: products.tarot.name, amount: PRICE.tarot }));
  await expect(sheet).toContainText(pay.deleteNotice.records);
  await expectEnglish(page, "/en/me (delete)", sheet);

  // Google's re-check with the same mock account, then back on /en/me signed out.
  await pinGoogleUser(page, name);
  await sheet.getByRole("button", { name: account.delete.confirm, exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/en/me" && u.searchParams.get("account") === "deleted", { timeout: NAV });
  await expect(page.getByText(account.deleted, { exact: true })).toBeVisible({ timeout: NAV });
  await expectEnglish(page, "/en/me (deleted)", page.getByRole("main"));
  expect(((await (await page.request.get("/api/me?locale=en")).json()) as { user: unknown }).user).toBeNull();
});

// ---- who may order, and the two languages apart ----

test("a browser without the owner pass cannot order in owner mode: closed checkout and NOT_AVAILABLE, as a visitor and signed in; the same account with the pass may", async ({ page }, info) => {
  test.setTimeout(300_000);
  const status = async () => ((await (await page.request.get("/api/pay/intl/status")).json()) as { open: unknown }).open;

  // 1. A visitor.
  expect(await status()).toBe(false);
  await page.goto(checkoutHref("tarot", "/en"));
  await expectCheckout(page, "tarot");
  await expectCheckoutClosed(page, "checkout, visitor");

  // 2. Signed in (owner mode signs up only with the pass), then the pass taken off: still closed, and the API refuses.
  await signUp(page, info, accountName("nopass", info));
  const pass = await dropPass(page);
  expect(await status()).toBe(false);
  await page.goto(checkoutHref("tarot", "/en"));
  await expectCheckout(page, "tarot");
  await expectCheckoutClosed(page, "checkout, signed in without the pass");
  const refused = await post(page, info, "/api/pay/orders", { productId: "tarot", returnTo: "/en", ack: true, locale: "en" });
  expect(refused.status()).toBe(409);
  expect(((await refused.json()) as { code: unknown }).code).toBe("NOT_AVAILABLE");
  expect(((await (await page.request.get("/api/pay/orders?locale=en")).json()) as { orders: unknown[] }).orders).toEqual([]);

  // 3. The pass is what opens it: the same account with it sees the pay button.
  await restorePass(page, pass);
  expect(await status()).toBe(true);
  await page.reload();
  await expect(page.getByRole("main").getByRole("button", { name: pay.checkout.pay })).toBeVisible({ timeout: NAV });
});

test("a Korean account's /me shows its Korean order and no English one; /en/me shows the English order and no Korean one", async ({ page }, info) => {
  test.setTimeout(300_000);
  // A Korean account: the mock Kakao sign-in (owner mode: with the pass), a Korean purchase through the mock Toss.
  await ownerPass(page, info);
  await mockLogin(page, info, accountName("ko", info));
  await page.goto("/pay/checkout?product=saju&returnTo=%2Fme");
  await page.getByRole("checkbox", { name: "위 내용을 확인했어요" }).check();
  await page.getByRole("button", { name: "4,900원 결제하기" }).click();
  await page.waitForURL((u) => u.pathname === "/me", { timeout: NAV });

  // The same account buys an English tarot reading on the English pages.
  await buy(page, "tarot", "/en/me");

  // /me (Korean): one order, the Korean one; nothing of the English order, in dollars or as 원 (design 5.11, B10).
  await page.goto("/me");
  const korean = page.locator("#orders");
  await expect(korean.getByRole("listitem")).toHaveCount(1, { timeout: NAV });
  await expect(korean).toContainText("4,900원");
  await expect(page.getByRole("main")).not.toContainText("399원");
  await expect(page.getByRole("main")).not.toContainText(PRICE.tarot);
  // Korean OrderHistory draws Korean names, so this absence is weak: the real guards are the listitem count and the API productId check below.
  await expect(page.getByRole("main")).not.toContainText(products.tarot.name);
  const ko = ((await (await page.request.get("/api/pay/orders")).json()) as { orders: Array<{ productId: string }> }).orders;
  expect(ko.map((order) => order.productId)).toEqual(["saju"]);

  // /en/me: the English order only.
  await page.goto("/en/me");
  await expect(purchases(page).getByRole("listitem")).toHaveCount(1, { timeout: NAV });
  await expect(purchases(page)).toContainText(`${products.tarot.name} · ${PRICE.tarot}`);
  await expect(page.getByRole("main")).not.toContainText(products.saju.name);
  await expect(page.getByRole("main")).not.toContainText("4,900");
  await expectEnglish(page, "/en/me (Korean account)", purchases(page));
  const en = ((await (await page.request.get("/api/pay/orders?locale=en")).json()) as { orders: Array<{ productId: string }> }).orders;
  expect(en.map((order) => order.productId)).toEqual(["tarot"]);
});
