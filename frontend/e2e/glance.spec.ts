import { expect, test } from "./site";

test("the proof opens on the card, with links to the pages", async ({ page }) => {
  await page.goto("./#/suppliers?trust=credible&israel=1");
  const box = page.locator("#main .supplier .proof-box").first();
  await expect(box.locator("a")).toHaveCount(0);
  await box.locator("summary").click();
  await expect(box).toContainText("Behind the credibility score");
  await expect(box).toContainText("Shipping to Israel");
  await expect(box.locator('a.source[href^="https://"]').first()).toBeVisible();
});

test("reliability still orders the stores in groups, on request", async ({ page }) => {
  await page.goto("./#/suppliers");
  await page.locator("#main [name=sort]").selectOption("groups");
  await expect(page.locator(".group-title").first()).toContainText("Reliable stores");
  await page.locator("#main [name=sort]").selectOption("status");
  await expect(page.locator(".group-title").first()).toContainText("Confirmed by Bandai");
});

test("a store that ships to the USA says yes, with the page that says so", async ({ page }) => {
  await page.goto("./#/suppliers?usa=1&israel=1&trust=credible");
  const card = page.locator("#main .supplier").first();
  await expect(card.locator(".dest .pill-yes")).toHaveCount(3);
  await card.locator(".proof-box summary").click();
  const usa = card.locator(".proof-box h3", { hasText: "Shipping to the USA" }).locator("+ ul a.source");
  await expect(usa.first()).toHaveAttribute("href", /^https:/);
});

test("a store with no answer about the USA says so", async ({ page }) => {
  await page.goto("./#/suppliers?usa=unknown");
  await expect(page.locator("#main .supplier .dest").nth(1)).toContainText(/Not verified yet|Verify again/);
});
