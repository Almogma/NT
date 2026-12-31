import { expect, openFilters, openRows, test } from "./site";

test("the proof opens on the card, with links to the pages", async ({ page }) => {
  await page.goto("./#/suppliers?trust=credible&israel=1");
  await openRows(page);
  const box = page.locator("#main .supplier .proof-box").first();
  await expect(box.locator("a")).toHaveCount(0);
  await box.locator("summary").click();
  await expect(box).toContainText("Behind the credibility score");
  await expect(box).toContainText("Shipping to Israel");
  await expect(box.locator('a.source[href^="https://"]').first()).toBeVisible();
});

test("the stores open in groups from the most reliable down, and can be ordered otherwise", async ({ page }) => {
  await page.goto("./#/suppliers");
  await expect(page.locator(".group-title").first()).toContainText("Reliable stores");
  const scores = (await page.locator("#main .orders").first().locator("summary .ring b").allInnerTexts()).map(Number);
  expect(scores.length).toBeGreaterThan(1);
  expect(scores).toEqual(scores.toSorted((a, b) => b - a));
  await openFilters(page);
  await page.locator("#main [name=sort]").selectOption("status");
  await expect(page.locator(".group-title").first()).toContainText("Confirmed by Bandai");
});

test("a store that ships to the USA says yes, with the page that says so", async ({ page }) => {
  await page.goto("./#/suppliers?usa=1&israel=1&trust=credible");
  await openRows(page);
  const card = page.locator("#main .supplier").first();
  await expect(card.locator(".dest .pill-yes")).toHaveCount(3);
  await card.locator(".proof-box summary").click();
  const usa = card.locator(".proof-box h3", { hasText: "Shipping to the USA" }).locator("+ ul a.source");
  await expect(usa.first()).toHaveAttribute("href", /^https:/);
});

test("a store with no answer about the USA says so", async ({ page }) => {
  await page.goto("./#/suppliers?usa=unknown");
  await openRows(page);
  await expect(page.locator("#main .supplier .dest").nth(1)).toContainText(/Not verified yet|Verify again/);
});

test("the orders open on what can be ordered now, from the most reliable store down", async ({ page }) => {
  await page.goto("./#/hunter");
  const rows = page.locator("#main .order.lead");
  await expect(rows.first()).toBeVisible();
  // One button stands for all the filters until it is pressed, on a computer too.
  await expect(page.locator("#main [name=state]")).toBeHidden();
  const scores = (await page.locator("#main .order.lead .ring b").allInnerTexts()).map(Number).filter((n) => n > 0);
  expect(scores).toEqual(scores.toSorted((a, b) => b - a));
  const shown = await rows.count();
  await openFilters(page);
  await expect(page.locator("#main [name=state]")).toHaveValue("");
  await page.locator("#main [name=state]").selectOption("out");
  await expect(page).toHaveURL(/state=out/);
  expect(shown).toBeGreaterThan(0);
});
