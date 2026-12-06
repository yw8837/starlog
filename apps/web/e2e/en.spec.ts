import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { enLinkAllowed } from "../lib/i18n/enLinkRule";
import { switchPath } from "../lib/i18n/paths";
import { EN_PATHS } from "../lib/i18n/scope";

/**
 * The English preview end to end (plan 2026-12-02 Stage 1.8), on a build that routes English (NEXT_PUBLIC_LOCALES_PREVIEW=en):
 * scripts/ops/gate3-lite.sh adds this file to the Workers preview run only when LOCALES_PREVIEW names en. Anywhere else (a
 * Korean-only build, `pnpm e2e` on a dev server without the flag) /en is the Korean 404, and every test here skips itself.
 *
 * The English pages are lib/i18n/scope.ts EN_PATHS (/en, /en/login, /en/me, /en/privacy, /en/terms, /en/birth-card,
 * /en/birth-card/:card, /en/now, /en/s/:id, /en/saju/new, /en/saju/chart and the three grade pages today, :card and :slug as
 * one example each), so a page joins these checks when it joins the scope; /en/s/:id only exists once a draw is shared, so
 * its own test below makes one on /en/now and runs the same checks on it. Hangul is allowed only inside what the English unit tests leave out of their check, an element marked
 * lang="ko" (outsideKorean in me.en.test.tsx, Footer.en.test.tsx and the others): the 한국어 link (hreflang="ko" lang="ko",
 * components/i18n/LangSwitch.tsx) and the footer's Korean business values (data-i18n-allow="ko").
 */

/**
 * One example value for each ":name" segment of EN_PATHS; a segment without one fails here rather than visit a literal ":name".
 * ":slug": a grade card, a year of lib/sajuGrade.ts GRADE_YEARS and a grade letter (parseGradeSlug).
 */
const EXAMPLE: Readonly<Record<string, string>> = { ":card": "hermit", ":slug": "2027-a" };
const example = (path: string) =>
  path.replace(/:\w+/g, (segment) => {
    const value = EXAMPLE[segment];
    if (!value) throw new Error(`en.spec.ts: no example for ${segment} in ${path}`);
    return value;
  });
/**
 * A shared 지금의 한 장 (plan 2026-12-02 6.2): an id exists only after POST /api/share/now with locale "en", so it is not in the
 * crawl below; "a draw shared on /en/now" makes one through the page's own Share and runs the same checks on it.
 */
const SHARED_PATH = "/s/:id";
/** Each English page by its /en path. */
const PAGES = EN_PATHS.filter((path) => path !== SHARED_PATH).map((path) => (path === "/" ? "/en" : `/en${example(path)}`));
/** Paths outside the English scope, each the English 404 (plan 1.8: hidden features are not reachable by URL either). */
const NOT_FOUND = ["/en/x", "/en/today", "/en/guide/tarot", "/en/pricing"];

let enStatus: Promise<number> | undefined;
test.beforeEach(async ({ request }) => {
  // Once per worker: a build that does not route English answers /en with the Korean 404.
  enStatus ??= request.get("/en").then((response) => response.status());
  // The English gate (gate3-lite.sh, LOCALES_PREVIEW naming en) sets E2E_EXPECT_EN=1: there a miss fails, never hides as a skip.
  if (process.env.E2E_EXPECT_EN === "1") expect(await enStatus, "/en must answer 200 on the English preview (E2E_EXPECT_EN=1)").toBe(200);
  else test.skip((await enStatus) !== 200, "/en does not answer 200: this build does not route English (NEXT_PUBLIC_LOCALES_PREVIEW=en)");
});

/**
 * Text a visitor meets outside the parts marked Korean: visible text nodes and the labels read out (aria-label, alt, title,
 * placeholder), plus the document title. Each piece holding Hangul is returned, and every lang="ko" element holding Hangul
 * that is neither the 한국어 link nor a footer business value (so a stray lang="ko" cannot hide Korean copy).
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
 * The crisis contacts' lists (components/ui/CrisisContacts.en.tsx: the helplines, labelled lib/i18n/crisis.ts
 * EN_HOTLINES_LABEL, and on an urgent care screen the emergency number, EN_EMERGENCY_LABEL), on /en/now's care screen and
 * /en/saju/grade/how: inside them, and only there, a phone number or the helpline directory may be linked (the unit tests
 * check the same hrefs, NowOracleEn.test.tsx and how.en.page.test.tsx). Written out: that module is not loaded here.
 */
const CRISIS_LISTS = ["Helplines", "Emergency numbers"].map((label) => `[role="list"][aria-label="${label}"]`).join(", ");
const HELPLINE_HREF = /^tel:\+?[\d-]+$|^https:\/\/findahelpline\.com\/$/;

/**
 * Each link's attributes for lib/i18n/enLinkRule.ts enLinkAllowed, the rule lib/testing/enLinks.ts applies in the unit tests,
 * and whether it sits in the crisis contacts' lists.
 */
async function linksOf(page: Page) {
  return page.locator("a[href]").evaluateAll(
    (links, lists) =>
      links.map((link) => ({
        href: link.getAttribute("href") ?? "",
        hreflang: link.getAttribute("hreflang"),
        lang: link.getAttribute("lang"),
        exit: link.hasAttribute("data-locale-exit"),
        helpline: link.closest(lists) !== null,
      })),
    CRISIS_LISTS,
  );
}

/** enLinkAllowed, and a phone number or the helpline directory inside the crisis contacts' lists (nothing else there, nothing like it elsewhere). */
const linkAllowed = (link: Awaited<ReturnType<typeof linksOf>>[number]) => enLinkAllowed(link) || (link.helpline && HELPLINE_HREF.test(link.href));

/** `path` is an English page: 200, lang="en", noindex (meta and X-Robots-Tag), no font preload, no Hangul outside the parts marked Korean. */
async function expectEnglishPage(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  const headers = (await response?.allHeaders()) ?? {};
  expect(headers["x-robots-tag"], "X-Robots-Tag").toMatch(/noindex/);
  expect(headers.link ?? "", "Link header").not.toMatch(/as="?font/);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const robots = await page.locator('meta[name="robots"]').evaluateAll((metas) => metas.map((meta) => meta.getAttribute("content") ?? ""));
  expect(robots.length, "robots meta").toBeGreaterThan(0);
  for (const content of robots) expect(content).toMatch(/noindex/);
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(0);
  expect(await koreanOutsideAllowed(page)).toEqual([]);
}

/** `path` links only English pages in the scope, the 한국어 link, the Korean policy exits and the helplines' own, each page answering 200. */
async function expectEnglishLinks(page: Page, request: APIRequestContext, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const links = await linksOf(page);
  expect(links.filter((link) => !linkAllowed(link)).map((link) => link.href)).toEqual([]);
  for (const href of new Set(links.map((link) => link.href).filter((href) => href.startsWith("/") && !href.startsWith("//")))) {
    expect((await request.get(href)).status(), href).toBe(200);
  }
}

for (const path of PAGES) {
  test(`${path} is an English page: 200, lang="en", noindex (meta and X-Robots-Tag), no font preload, no Hangul outside the parts marked Korean`, async ({ page }) => {
    await expectEnglishPage(page, path);
  });

  test(`${path} links only English pages in the scope, the 한국어 link, the Korean policy exits and the helplines' own, each answering 200`, async ({ page, request }) => {
    await expectEnglishLinks(page, request, path);
  });
}

test("a draw shared on /en/now: Share makes /en/s/<id>, which is an English page with the line and not the question, scoped links, and fits a phone", async ({ page, request }, info) => {
  // The system share sheet, recorded instead of opened (e2e/share.spec.ts does the same for the Korean sheet).
  await page.addInitScript(() => {
    const shared: Array<{ title?: string; text?: string; url?: string }> = [];
    Object.assign(window, { __shared: shared });
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => void shared.push({ title: data.title, text: data.text, url: data.url }) });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
  });
  await page.goto("/en/now");
  await page.getByLabel("Your question").fill("Should I text him first?");
  const table = page.getByRole("group", { name: "Pick 1 of 21 cards" });
  await expect(table.getByRole("button", { name: /^Card \d+$/ })).toHaveCount(21);
  await table.scrollIntoViewIfNeeded();
  // The cards overlap: tap the middle of one that is on top there (e2e/cards.ts pickCard, with the English table's names).
  const point = await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>("button[data-card]")) {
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
  const answer = page.getByRole("region", { name: "Your card for right now" }).getByRole("heading", { level: 2 });
  await expect(answer).toBeVisible({ timeout: 10_000 });
  const line = (await answer.innerText()).trim();

  await page.getByRole("button", { name: "Share this card" }).click();
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)).length, { timeout: 30_000 }).toBe(1);
  const sent = (await page.evaluate(() => (window as unknown as { __shared: Array<{ title?: string; text?: string; url?: string }> }).__shared))[0]!;
  expect(sent.title).toBe("Starlog");
  expect(sent.text ?? "").not.toMatch(/text him/);
  const path = new URL(sent.url ?? "").pathname;
  expect(path).toMatch(/^\/en\/s\/[a-z0-9]{12}$/);

  await expectEnglishPage(page, path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(line);
  // The 한국어 link goes to Korean 지금의 한 장, not the Korean /s/<id> (which would show a Korean page around English sentences).
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "한국어", exact: true })).toHaveAttribute("href", "/now");
  await expect(page.locator("main")).not.toContainText("text him");
  await expectEnglishLinks(page, request, path);

  if (info.project.name !== "mobile") return;
  for (const width of [360, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    const { scrollWidth, outside } = await measure(page);
    expect(scrollWidth, `document scroll width at ${width}px`).toBeLessThanOrEqual(width);
    expect(outside, `text past the screen edge at ${width}px`).toEqual([]);
  }
});

for (const path of NOT_FOUND) {
  test(`${path} is the English 404: status 404, lang="en", noindex (meta and X-Robots-Tag), in English`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    expect((await response?.allHeaders())?.["x-robots-tag"], "X-Robots-Tag").toMatch(/noindex/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1, name: "We couldn't find that page" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go home" })).toHaveAttribute("href", "/en");
    const robots = await page.locator('meta[name="robots"]').evaluateAll((metas) => metas.map((meta) => meta.getAttribute("content") ?? ""));
    expect(robots.length, "robots meta").toBeGreaterThan(0);
    for (const content of robots) expect(content).toMatch(/noindex/);
    expect(await koreanOutsideAllowed(page)).toEqual([]);
  });
}

test("the footer's Account link reaches /en/me, the account page", async ({ page }) => {
  await page.goto("/en");
  const account = page.getByRole("contentinfo").getByRole("link", { name: "Account", exact: true });
  await expect(account).toHaveAttribute("href", "/en/me");
  await account.click();
  await expect(page).toHaveURL(/\/en\/me$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your account" })).toBeVisible();
});

for (const path of ["/en", "/en/me", "/en/privacy", "/en/terms"]) {
  test(`${path}: the footer's 한국어 link is the same page in Korean, by a full page load (on a policy, its Korean-original link goes there too)`, async ({ page }) => {
    const korean = switchPath(path, "ko");
    await page.goto(path);
    if (path === "/en/privacy" || path === "/en/terms") {
      // PolicyShell's link to the Korean original: a plain <a>, marked as the way out (lib/i18n/enLinkRule.ts, review L3).
      const original = page.getByRole("main").locator('a[data-locale-exit][hreflang="ko"]');
      await expect(original).toHaveText("Read the Korean original");
      await expect(original).toHaveAttribute("href", korean);
    }
    const link = page.getByRole("contentinfo").getByRole("link", { name: "한국어", exact: true });
    await expect(link).toHaveAttribute("href", korean);
    await expect(link).toHaveAttribute("hreflang", "ko");
    await expect(link).toHaveAttribute("lang", "ko");
    await link.click();
    await page.waitForURL((url) => url.pathname === korean);
    await expect(page.locator("html")).toHaveAttribute("lang", "ko");
    // A client-side navigation would keep the English page's navigation entry; crossing root layouts loads the document.
    expect(await page.evaluate(() => new URL((performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).name).pathname)).toBe(korean);
  });
}

test("/en/login: Terms and Privacy Policy go to their English pages (Stage 1.7), which link the Korean originals", async ({ page }) => {
  await page.goto("/en/login");
  for (const [path, name] of [
    ["/terms", "Terms"],
    ["/privacy", "Privacy Policy"],
  ] as const) {
    await expect(page.getByRole("main").getByRole("link", { name, exact: true })).toHaveAttribute("href", `/en${path}`);
  }
});

test("/en/login?login=cancel says the sign-in was cancelled; tapping the rabbit shows no Korean bubble", async ({ page }) => {
  await page.goto("/en/login?login=cancel");
  await expect(page.locator("p:not([role=status])").filter({ hasText: "You cancelled signing in." })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const rabbit = page.getByRole("img", { name: "Sajuju, the white rabbit librarian" });
  await expect(rabbit).toBeVisible();
  await rabbit.click();
  // The Korean bubble of a tappable character stays up for 1400 ms (components/characters/CharacterFrame.tsx): look inside that.
  await page.waitForTimeout(300);
  expect(await rabbit.textContent()).not.toMatch(/[가-힣ᄀ-ᇿ㄰-㆏]/);
  expect(await koreanOutsideAllowed(page)).toEqual([]);
});

test("/en/me signed out shows the signed-out box: Sign in while signing in is open, else the line that it isn't", async ({ page, request }) => {
  const me = (await (await request.get("/api/me")).json()) as { login: boolean; user: unknown };
  expect(me.user).toBeNull();
  await page.goto("/en/me");
  await expect(page.getByRole("heading", { level: 2, name: "You're not signed in" })).toBeVisible();
  const signIn = page.getByRole("main").getByRole("link", { name: "Sign in", exact: true });
  if (me.login) {
    await expect(signIn).toHaveAttribute("href", "/en/login?next=%2Fen%2Fme");
  } else {
    await expect(page.getByText("Signing in isn't available right now. Please try again in a moment.", { exact: true })).toBeVisible();
    await expect(signIn).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete account" })).toHaveCount(0);
});

/**
 * Phone widths, as e2e/fit.spec.ts measures them: the page never scrolls sideways, and no text sits past the screen edge
 * (.page-shell clips horizontal overflow, so a too-wide row would not raise document.scrollWidth).
 */
async function measure(page: Page) {
  return page.evaluate(() => {
    const width = window.innerWidth;
    const outside: string[] = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest('[aria-hidden="true"], svg, script, style, nextjs-portal')) continue;
      const ownText = [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      if (!ownText) continue;
      // A strip meant to be swiped sideways (the chart's luck timeline, the grade card's years) holds text past the edge
      // by design: skipped when the strip itself is inside the screen.
      let strip = el.parentElement;
      while (strip && !/auto|scroll/.test(getComputedStyle(strip).overflowX)) strip = strip.parentElement;
      if (strip) {
        const box = strip.getBoundingClientRect();
        if (box.left >= -0.5 && box.right <= width + 0.5) continue;
      }
      const style = getComputedStyle(el);
      if (style.clipPath === "inset(50%)" || style.display === "none" || style.visibility === "hidden") continue;
      for (const rect of el.getClientRects()) {
        if (rect.width < 1 || rect.height < 1) continue;
        if (rect.right > width + 0.5 || rect.left < -0.5) {
          outside.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(rect.left)}–${Math.round(rect.right)}`);
          break;
        }
      }
    }
    return { scrollWidth: document.documentElement.scrollWidth, width, outside };
  });
}

for (const width of [360, 375]) {
  for (const path of [...PAGES, "/en/x"]) {
    test(`${path} fits a ${width}px screen`, async ({ page }, info) => {
      test.skip(info.project.name !== "mobile", "sets its own phone viewport; one run is enough");
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      const { scrollWidth, outside } = await measure(page);
      expect(scrollWidth, "document scroll width").toBeLessThanOrEqual(width);
      expect(outside, "text past the screen edge").toEqual([]);
    });
  }
}
