import { expect, test, type Page } from "@playwright/test";

/**
 * 무료 만세력: the birth fields, the chart and its 지장간 on one page, computed in the browser. The birth reaches no
 * address, request or storage until 이 생일로 사주 풀이 보기 (or, on sale, 이 생일로 2027년 무료 미리 보기) saves it on this
 * device and opens /saju/chart (or 2027 신년운세's form).
 */

const stored = (page: Page) => page.evaluate(() => localStorage.getItem("starlog.saju-profile"));

test("a birth shows its chart and 지장간 here, and is saved only when the reading is asked for", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(`${request.url()} ${request.postData() ?? ""}`));

  await page.goto("/manseryeok");
  const main = page.locator("main");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("무료 만세력");

  // 1990-05-15 14:30 in Seoul: 庚午 辛巳 庚辰 癸未.
  await main.getByLabel("태어난 연도").selectOption("1990");
  await main.getByLabel("태어난 월").selectOption("5");
  await main.getByLabel("태어난 일").selectOption("15");
  await main.getByRole("button", { name: "알아요" }).click();
  await main.getByRole("combobox", { name: "태어난 시" }).selectOption("14");
  await main.getByRole("combobox", { name: "태어난 분" }).selectOption("30");
  await main.getByRole("button", { name: "여성" }).click();
  await main.getByRole("checkbox").check();
  await main.getByRole("button", { name: "만세력 보기" }).click();

  const result = page.getByRole("group", { name: "만세력 결과" });
  await expect(result).toBeFocused();
  const hidden = result.getByRole("table", { name: /지장간/ });
  await expect(hidden).toBeVisible();
  for (const branch of ["未 미", "辰 진", "巳 사", "午 오"]) await expect(hidden).toContainText(branch);
  const chart = await result.innerText();
  expect(chart).toContain("庚辰");
  for (const letter of ["癸", "辛"]) expect(chart).toContain(letter);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // Nothing has left the page so far.
  expect(await stored(page)).toBeNull();
  expect(new URL(page.url()).search).toBe("");
  expect(requests.filter((line) => /1990|"year"/.test(line))).toEqual([]);

  // Another birth starts from empty fields.
  await result.getByRole("button", { name: "다른 생일로 보기" }).click();
  await expect(page.getByRole("group", { name: "생일 넣기" })).toBeFocused();
  await expect(main.getByLabel("태어난 연도")).toHaveValue("");

  // Without the hour: 시주 stays empty, and going on saves this birth.
  await main.getByLabel("태어난 연도").selectOption("2001");
  await main.getByLabel("태어난 월").selectOption("2");
  await main.getByLabel("태어난 일").selectOption("3");
  await main.getByRole("button", { name: "남성" }).click();
  await main.getByRole("checkbox").check();
  await main.getByRole("button", { name: "만세력 보기" }).click();
  await expect(hidden).toContainText("모름");
  await result.getByRole("button", { name: /이 생일로 사주 풀이 보기/ }).click();
  await page.waitForURL("**/saju/chart");
  expect(JSON.parse((await stored(page)) ?? "{}")).toMatchObject({ year: 2001, month: 2, day: 3, timeKnown: false });
});

test("where 2027 신년운세 is on sale, its free preview is the first way on, with this birth saved", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(`${request.url()} ${request.postData() ?? ""}`));
  await page.route("**/api/premium/status", (route) =>
    route.fulfill({ json: { products: [{ id: "newyear-2027", open: true, visible: true, opensAt: null }], set: { open: false } } }),
  );

  await page.goto("/manseryeok");
  const main = page.locator("main");
  await main.getByLabel("태어난 연도").selectOption("2001");
  await main.getByLabel("태어난 월").selectOption("2");
  await main.getByLabel("태어난 일").selectOption("3");
  await main.getByRole("button", { name: "남성" }).click();
  await main.getByRole("checkbox").check();
  await main.getByRole("button", { name: "만세력 보기" }).click();

  const result = page.getByRole("group", { name: "만세력 결과" });
  const year = result.getByRole("button", { name: /이 생일로 2027년 무료 미리 보기/ });
  await expect(result.getByRole("button", { name: /^이 생일로/ })).toHaveText([/2027년 무료 미리 보기/, /사주 풀이 보기/]);
  await expect(result).toContainText("제목과 한 해 요약은 로그인하면 무료");
  await expect(result).toContainText("출생 정보는 다음 화면에서 ‘2027년 미리 보기’를 누를 때 서버로 보내요");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await stored(page)).toBeNull();
  await year.click();
  await page.waitForURL("**/premium/newyear-2027/new");
  expect(JSON.parse((await stored(page)) ?? "{}")).toMatchObject({ year: 2001, month: 2, day: 3, timeKnown: false });
  // The birth is sent only once 2027년 미리 보기 is pressed on that form.
  expect(requests.filter((line) => /2001|"year"/.test(line))).toEqual([]);
});

test("the home page leads to it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /무료 만세력/ }).first().click();
  await page.waitForURL("**/manseryeok");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("무료 만세력");
});
