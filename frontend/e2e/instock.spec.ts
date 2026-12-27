import { agents, expect, test } from "./site";

const number = async (text: Promise<string>): Promise<number> => Number((await text).replace(/\D/g, ""));

test("a search on the hunt page lists everyone who has it, and In stock leaves what can be ordered", async ({ page }) => {
  await page.goto("#/hunter");
  const search = page.locator(".hunt-bar input[type=search]");
  await search.fill("NT01 boxes");
  await expect(page).toHaveURL(/q=NT01/);
  await expect(search).toBeFocused();
  await expect(page.locator(".order-what b").filter({ hasNotText: "NT-01" })).toHaveCount(0);
  await expect(page.locator(".lead .pill", { hasText: "Sold out" }).first()).toBeAttached();
  const all = await page.locator(".lead").count();
  const stocked = await number(page.locator(".hunt-bar .stock-toggle b").innerText());
  await page.locator(".hunt-bar .stock-toggle span").click();
  await expect(page).toHaveURL(/instock=1/);
  await expect(page.locator(".lead")).toHaveCount(stocked);
  expect(stocked).toBeGreaterThan(0);
  expect(stocked).toBeLessThan(all);
  await expect(page.locator(".lead .pill", { hasText: "Sold out" })).toHaveCount(0);
  await page.locator(".hunt-bar .stock-toggle span").click();
  await expect(page).not.toHaveURL(/instock/);
  await expect(page.locator(".lead")).toHaveCount(all);
});

test("Hebrew words and other spellings find the same boxes", async ({ page }) => {
  const count = async (q: string) => { await page.goto(`#/hunter?q=${encodeURIComponent(q)}`); await expect(page.locator(".hunt-bar input[type=search]")).toHaveValue(q); return page.locator(".lead").count(); };
  const all = await count("NT01 boxes");
  expect(all).toBeGreaterThan(0);
  for (const q of ["NT-01 box", "nt 01 בוקסים"]) expect(await count(q), q).toBe(all);
});

for (const path of ["prices", "products", "opportunities?view=check", "map", "accounts", "changes?since=30", "feed", "feed?tab=channels"]) {
  test(`In stock narrows ${path}`, async ({ page }) => {
    await agents(page);
    await page.goto(`#/${path}`);
    await page.locator("#main .stock-toggle span").click();
    await expect(page).toHaveURL(/instock=1/);
    await expect(page.locator("#main .stock-toggle input")).toBeChecked();
    await expect(page.locator("h1")).toBeVisible();
  });
}

test("on a phone In stock stands outside the folded filters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  for (const path of ["hunter", "products", "prices"]) {
    await page.goto(`#/${path}`);
    await expect(page.locator("#main .stock-toggle span").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("the search of the whole site has In stock too, and leads on to every listing", async ({ page }) => {
  await page.goto("");
  await expect(page.locator(".hero")).toBeVisible();
  await page.keyboard.press("/");
  await page.locator("#palette input").fill("NT01 boxes");
  await expect(page.locator("#palette-list")).toContainText("NT-01 booster box");
  await page.locator("[data-stocked]").click();
  await expect(page.locator("#palette-list a[data-entry^='offer:']").filter({ hasText: "Sold out" })).toHaveCount(0);
  await page.locator("#palette-list a[data-entry=all]").click();
  await expect(page).toHaveURL(/hunter\?q=NT01\+boxes&instock=1/);
  await expect(page.locator(".lead").first()).toBeVisible();
});
