import { expect, openFilters, test } from "./site";

test("every store card answers who is reliable, the score, Israel and the USA", async ({ page }) => {
  await page.goto("./#/suppliers");
  await expect(page.locator(".group-title").first()).toContainText("Reliable stores");
  const card = page.locator("#main .supplier").first();
  await expect(card.locator(".verdict")).toContainText(/\d+ of 100/);
  await expect(card.locator(".reach")).toHaveCount(2);
  await expect(card.locator(".reach").first()).toContainText("Ships to Israel");
  await expect(card.locator(".reach").last()).toContainText("Ships to USA");
});

test("the proof opens on the card, with links to the pages", async ({ page }) => {
  await page.goto("./#/suppliers?trust=credible&israel=1");
  const box = page.locator("#main .supplier .proof-box").first();
  await expect(box.locator("a")).toHaveCount(0);
  await box.locator("summary").click();
  await expect(box).toContainText("Behind the credibility score");
  await expect(box).toContainText("Shipping to Israel");
  await expect(box.locator('a.source[href^="https://"]').first()).toBeVisible();
});

test("the quick choices add up, and come off again", async ({ page }) => {
  await page.goto("./#/suppliers");
  const all = await page.locator(".result-bar output").innerText();
  const pick = page.locator(".pick").nth(1);
  const count = await pick.locator("strong").innerText();
  await pick.click();
  await expect(page.locator(".result-bar output")).toHaveText(new RegExp(`^${count} `));
  await expect(page.locator("#main .supplier .reach-yes").first()).toBeVisible();
  await page.locator(".pick").first().click();
  await expect(page.locator(".pick[aria-current]")).toHaveCount(2);
  await page.locator(".pick").first().click();
  await page.locator(".pick").nth(1).click();
  await expect(page.locator(".result-bar output")).toHaveText(all);
});

test("a store with no answer about the USA says so, and can be filtered by it", async ({ page }) => {
  await page.goto("./#/suppliers");
  await openFilters(page);
  await page.locator("#main [name=usa]").selectOption("unknown");
  await expect(page.locator("#main .supplier .reach").nth(1)).toContainText("Not known");
  await page.locator("#main [name=sort]").selectOption("status");
  await expect(page.locator(".group-title").first()).toContainText("Confirmed by Bandai");
});

test("a store that ships to the USA says yes, with the page that says so", async ({ page }) => {
  await page.goto("./#/suppliers?usa=1&israel=1&trust=credible");
  await expect(page.locator(".pick[aria-current]")).toHaveCount(4);
  const card = page.locator("#main .supplier").first();
  await expect(card.locator(".reach-yes")).toHaveCount(2);
  await card.locator(".proof-box summary").click();
  const usa = card.locator(".proof-box h3", { hasText: "Shipping to the USA" }).locator("+ ul a.source");
  await expect(usa.first()).toHaveAttribute("href", /^https:/);
});
