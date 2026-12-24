import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 내 카드로 보기: cards drawn from the visitor's own deck. The recogniser runs here for real, on the built worker and card
 * index, with a photo (the tests' browsers have no camera). No picture, whole or in part, may leave the page.
 */

const card = (id: string) => join(process.cwd(), "public", "cards", `${id}.webp`);

/** Every request that is not a page's own file, with what it carries. */
function watch(page: Page) {
  const sent: Array<{ url: string; size: number; body: string }> = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push({ url: new URL(request.url()).pathname, size: request.postDataBuffer()?.length ?? 0, body: request.postData() ?? "" });
  });
  return sent;
}

test("a photo of a card is read on the device, and only the card's name leaves it", async ({ page }) => {
  expect(readFileSync(card("major-17-star")).length).toBeGreaterThan(0);
  const sent = watch(page);
  await page.goto("/my-cards");
  await page.getByRole("button", { name: "카드 한 장 비춰 보기" }).click();
  const scanner = page.getByRole("dialog", { name: "내 카드 비추기" });
  await expect(scanner.getByText("내 카드를 비춰 볼까요?").first()).toBeVisible();
  await scanner.locator('input[type="file"]').setInputFiles(card("major-17-star"));
  await expect(scanner.getByRole("status")).toHaveText("별, 정방향으로 보여요", { timeout: 20_000 });
  await expect(scanner.getByText(/The Pictorial Key to the Tarot/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(sent.filter((r) => r.size > 4000 || /image|base64/.test(r.body))).toEqual([]);
});

test("three cards named by hand go to their places and are the ones read", async ({ page }) => {
  const sent = watch(page);
  await page.goto("/tarot/new?new=1&own=1");
  const ask = async () => {
    await expect(page.getByText("내 카드로 볼 질문")).toBeVisible();
    await page.getByRole("button", { name: "나의 일", exact: true }).click();
    await page.getByRole("button", { name: "직업·이직", exact: true }).click();
    await page.getByRole("button", { name: "이번 달", exact: true }).click();
    await page.getByRole("button", { name: /^다음/ }).click();
    await page.waitForURL("**/tarot/new/situation?own=1");
  };
  await ask();
  // A refresh starts the question over, still for the visitor's own cards.
  await page.reload();
  await page.waitForURL("**/tarot/new?own=1");
  await ask();
  await page.getByRole("button", { name: /내 카드 놓기/ }).click();
  await page.waitForURL("**/tarot/own");
  await page.getByRole("button", { name: "이름으로 고르기" }).click();
  for (const [typed, name, turn, next] of [
    ["마법사", /^마법사/, true, "다음 카드"],
    ["컵3", /^컵 3/, false, "다음 카드"],
    ["star", /^별/, false, "확인"],
  ] as const) {
    await page.getByRole("searchbox").fill(typed);
    await page.getByRole("dialog").getByRole("button", { name }).click();
    if (turn) await page.getByRole("button", { name: "역방향", exact: true }).click();
    await page.getByRole("button", { name: next, exact: true }).click();
  }
  await page.getByRole("button", { name: /이 카드로 풀이 보기/ }).click();
  await page.waitForURL("**/tarot/result");
  await expect(page.getByText("내 덱에서 직접 뽑음")).toBeVisible();
  const draw = sent.find((r) => r.url === "/api/tarot/draw")!;
  expect(JSON.parse(draw.body).own).toEqual([
    { cardId: "major-01-magician", orientation: "reversed" },
    { cardId: "cups-03", orientation: "upright" },
    { cardId: "major-17-star", orientation: "upright" },
  ]);
});
