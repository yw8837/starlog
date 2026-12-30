import { expect, test } from "@playwright/test";

/**
 * 카드 번호로 뜻 보기 (/card): the page the QR on the Starlog cards' box and book opens. No login and nothing generated on the
 * way to a meaning; from there a question is read with the Starlog cards on the visitor's table, named by hand.
 */

test("a card is found by its number and opens at its own address, without a login or a reading call", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push(new URL(request.url()).pathname);
  });
  await page.goto("/card");
  await page.getByRole("searchbox", { name: "카드 이름이나 번호" }).fill("17");
  await expect(page.getByRole("main").getByRole("status")).toHaveText("카드 1장을 찾았어요");
  // By keyboard: the found card is the next stop after the search box.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/card\/major-17-star$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("별");
  await expect(page.getByRole("region", { name: "역방향" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(sent.filter((path) => /\/api\/(tarot|now|today|followup)/.test(path))).toEqual([]);
  await page.getByRole("link", { name: "카드 찾기로" }).click();
  await expect(page).toHaveURL(/\/card#major$/);
});

test("a question is read with Starlog cards laid by hand, their own pictures all the way", async ({ page }) => {
  await page.goto("/card/cups-03");
  await page.getByRole("link", { name: /뽑은 카드로 내 질문 읽기/ }).click();
  await expect(page.getByText("내 카드로 볼 질문")).toBeVisible();
  await page.getByRole("button", { name: "나의 일", exact: true }).click();
  await page.getByRole("button", { name: "직업·이직", exact: true }).click();
  await page.getByRole("button", { name: "이번 달", exact: true }).click();
  await page.getByRole("button", { name: /^다음/ }).click();
  await page.waitForURL("**/tarot/new/situation?own=starlog");
  await page.getByRole("button", { name: /내 카드 놓기/ }).click();
  await page.waitForURL("**/tarot/own");
  await expect(page.getByRole("button", { name: "카메라로 비추기" })).toHaveCount(0);
  await page.getByRole("button", { name: "이름으로 고르기" }).click();
  for (const [typed, name, next] of [["컵3", /^컵 3/, "다음 카드"], ["17", /^별/, "다음 카드"], ["마법사", /^마법사/, "확인"]] as const) {
    await page.getByRole("searchbox").fill(typed);
    await page.getByRole("dialog").getByRole("button", { name }).click();
    await page.getByRole("button", { name: next, exact: true }).click();
  }
  await page.getByRole("button", { name: /이 카드로 풀이 보기/ }).click();
  await page.waitForURL("**/tarot/result");
  await expect(page.getByText("내 덱에서 직접 뽑음")).toBeVisible();
  await expect(page.locator('main img[src^="/cards/starlog/cups-03"]').first()).toBeAttached();
  await expect(page.locator('main img[src^="/cards/cups-03"]')).toHaveCount(0);
});
