import { exampleCard } from "../telegram/examples";
import type { Card } from "../telegram/types";
import { expect, test } from "./site";

const card = (id: string, name: string, credibility: number | null, tier: string): Card => {
  const c = exampleCard();
  return { ...c, id, tier, url: "https://shop.example/case", product: { ...c.product, unit: "booster_case" }, supplier: { ...c.supplier!, id: null, name, credibility } };
};
const file = { version: 1, generated_at: new Date().toISOString(), rates: { USD: 3 }, suppliers: [], products: [], releases: [], cards: [card("a", "Market <b>", null, "needs_verification"), card("b", "Good Shop", 89, "interesting")] };

test.beforeEach(async ({ page }) => {
  await page.route("**/live-data/cards.json", (route) => route.fulfill({ json: file, headers: { "access-control-allow-origin": "*" } }));
});

test("the page inside Telegram shows shops with a score of 70 or more, and no other", async ({ page }) => {
  await page.goto("tg/?list=cases#tgWebAppPlatform=ios");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator(".card")).toHaveCount(1);
  await expect(page.locator(".card")).toContainText("Good Shop");
  await expect(page.locator("#app")).not.toContainText("Market");
  await page.locator('[data-list="hot"]').click();
  await expect(page.locator(".empty")).toBeVisible();
  await expect(page.locator(".card")).toContainText("Good Shop");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a link to one offer opens it, in English too", async ({ page }) => {
  await page.goto("tg/?list=cases&lang=en");
  await page.locator(".card").click();
  await expect(page.locator("dialog")).toContainText("Good Shop");
  await expect(page.locator("dialog .main")).toHaveAttribute("href", "https://shop.example/case");
});
