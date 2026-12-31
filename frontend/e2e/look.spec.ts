import { expect, remember, test } from "./site";

test("the menu shows ten views, and the pages behind the open one", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has the bottom bar");
  await page.goto("#/command");
  const rail = page.locator(".rail");
  for (const name of ["Reliable stores", "Command center", "Live availability", "Market intelligence", "Supplier directory", "Shipping optimizer", "Release radar", "My procurement", "System"]) await expect(rail.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(rail.getByRole("link", { name: "Calendar" })).toBeHidden();
  await rail.getByRole("link", { name: "Release radar" }).click();
  await rail.getByRole("link", { name: "Calendar" }).click();
  await expect(page.locator("h1")).toHaveText("Calendar");
  await page.reload();
  await expect(rail.getByRole("link", { name: "Calendar" })).toBeVisible();
});

test("every page can be reached from a phone, and so can the currency", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a computer has the menu");
  await page.goto("#/hunter");
  await page.locator("[data-more]").click();
  await expect(page.locator("#more").getByRole("link", { name: "Calendar" })).toBeVisible();
  await page.locator("#more [data-currency]").selectOption("USD");
  await page.locator("#more [data-close]").click();
  await expect(page.locator(".order-price strong").first()).toContainText("$");
});

for (const [name, at] of [["products", 1], ["what can be ordered", 2]] as const) {
  test(`the home screen counts ${name} as their page does`, async ({ page }) => {
    await page.goto("#/command");
    const door = page.locator(".doors a").nth(at);
    const n = (await door.locator("small").innerText()).match(/\d+/)![0];
    await door.click();
    await expect(page.locator(".result-bar output")).toHaveText(new RegExp(`^${n}\\b`));
  });
}

test("products stand under their kind, and each number is true", async ({ page }) => {
  await page.goto("#/products");
  const all = Number(await page.locator(".kinds a").first().locator("b").innerText());
  await expect(page.locator("#main .product")).toHaveCount(all);
  const kind = page.locator(".kinds a").nth(1);
  const n = Number(await kind.locator("b").innerText());
  await kind.click();
  await expect(page.locator("#main .kind-group")).toHaveCount(1);
  await expect(page.locator("#main .product")).toHaveCount(n);
});

test("a store's score is also said in a word, in Hebrew too", async ({ page }) => {
  await remember(page, { language: "he" });
  await page.goto("#/suppliers?reliable=1&sort=trust");
  await expect(page.locator("#main .supplier .trust").first()).toHaveText(/^אמינה/);
  await expect(page.locator(".trust-legend li")).toHaveCount(6);
});

for (const query of ["", "?only=open", "?tab=countries", "?tab=editions"]) {
  test(`both amounts of a price fit beside its bar: ${query || "all"}`, async ({ page }) => {
    await page.goto(`#/prices${query}`);
    await expect(page.locator(".price-bars .bar-value").first()).toContainText("(");
    for (const fold of await page.locator("#main .orders-rest > summary").all()) await fold.click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - screen.width)).toBeLessThanOrEqual(0);
  });
}
