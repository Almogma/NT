import { agents, expect, openFilters, remember, test } from "./site";

for (const [path, card] of [["hunter", ".lead"], ["suppliers", ".supplier"], ["products", ".product"], ["opportunities?view=check", ".opportunity"]] as const) {
  test(`${path} switches between cards and a table, and remembers it`, async ({ page }) => {
    await agents(page);
    await page.goto(`#/${path}`);
    const cards = page.locator(`#main ${card}.card`);
    await expect(cards.first()).toBeVisible();
    await page.locator('#main [data-layout$=":table"]').click();
    await expect(cards).toHaveCount(0);
    await expect(page.locator("#main table tbody tr").first()).toBeVisible();
    await page.reload();
    await expect(page.locator('#main [data-layout$=":table"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.locator('#main [data-layout$=":cards"]').click();
    await expect(cards.first()).toBeVisible();
  });
}

test("filters in use are chips that come off one at a time or together", async ({ page }) => {
  await page.goto("#/suppliers?country=JP&israel=1");
  const chips = page.locator(".chosen-one");
  await expect(chips).toHaveCount(2);
  const both = await page.locator("#main .supplier").count();
  await page.getByRole("button", { name: /Remove the filter.*Israel/ }).click();
  await expect(chips).toHaveCount(1);
  expect(page.url()).toContain("country=JP");
  expect(page.url()).not.toContain("israel");
  expect(await page.locator("#main .supplier").count()).toBeGreaterThanOrEqual(both);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(chips).toHaveCount(0);
  await openFilters(page);
  await expect(page.locator("#main [name=country]")).toHaveValue("");
});

test("the menu folds to icons that keep their names", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has the bottom bar");
  await page.goto("#/products");
  await page.getByRole("button", { name: "Fold the menu" }).click();
  await page.reload();
  await expect(page.locator("#app")).toHaveClass(/slim/);
  await page.locator(".rail").getByRole("link", { name: "Calendar" }).click();
  await expect(page.locator("h1")).toHaveText("Calendar");
  await page.getByRole("button", { name: "Open the menu" }).click();
  await expect(page.locator("#app")).not.toHaveClass(/slim/);
});

test("what changed can be read by period", async ({ page }) => {
  await agents(page);
  await remember(page, { language: "en" });
  await page.goto("#/command");
  await page.getByRole("link", { name: "Last 30 days" }).click();
  await expect(page.locator('.segments [aria-current="true"]')).toHaveText("Last 30 days");
  await expect(page.locator(".since .change").first()).toBeVisible();
  await expect(page.locator(".since .change a").first()).toHaveAttribute("href", /.+/);
});
