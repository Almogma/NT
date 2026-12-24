import { expect, test } from "./site";

const RELEASE = "https://api.github.com/repos/Almogma/NT/releases/tags/ebay-listings";
const item = {
  id: "1", site: "EBAY_DE", title: "<b>Naruto</b> NT-01 display", url: "https://www.ebay.com/itm/1", price: "129.90", currency: "EUR", condition: "New",
  country: "DE", ships_to_israel: null, shipping: null, product: null, unit: null, language: null, warnings: [],
};

test("without a connection the eBay page says so and shows no listing", async ({ page }) => {
  await page.goto("#/ebay");
  await expect(page.locator(".empty")).toContainText("not connected yet");
  await expect(page.getByRole("link", { name: "How to connect it" })).toHaveAttribute("href", /EBAY\.md$/);
  await expect(page.locator(".ebay-listing")).toHaveCount(0);
});

test("eBay listings carry their age, no score, and leave the page after six hours", async ({ page }) => {
  const at = new Date("2026-12-24T07:00:00Z");
  await page.clock.install({ time: at });
  await page.route(RELEASE, (r) => r.fulfill({ json: { body: JSON.stringify({ version: 1, read_at: at.toISOString(), attempted_at: at.toISOString(), problem: null, items: [item] }) } }));
  await page.goto("#/ebay");
  const card = page.locator(".ebay-listing");
  await expect(card).toContainText("<b>Naruto</b> NT-01 display");
  await expect(card).toContainText("Shipping to Israel was not confirmed");
  await expect(page.locator("#main .ring, #main .cred, #main .supplier")).toHaveCount(0);
  await expect(page.locator("#main")).toContainText("Nobody checked these sellers");
  await page.clock.fastForward("06:02:00");
  await expect(card).toHaveCount(0);
  await expect(page.locator(".empty")).toContainText("more than six hours old");
});
