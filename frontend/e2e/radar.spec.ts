import { cloud, expect, NOW, openFilters, pass, test } from "./site";

function reading(state: string, health = "ok") {
  const checked = "2026-12-24T08:55:00Z";
  const ref = { supplier: "nosolomerch", product: "nt-01-en", unit: "booster_box" };
  const source = pass.sources.find((s: { watch: string }) => s.watch === "shop-nosolomerch");
  const price = { price_minor: 13200, currency: "EUR" };
  return {
    sources: [{ ...source, health, last_checked_at: checked }],
    offers: [{ ...ref, ...price, state, checked_at: checked }],
    history: [{ ...ref, points: [
      { at: "2026-12-24T08:10:00Z", state: "sold_out", price_minor: 14000, currency: "EUR" },
      { at: checked, state, ...price },
    ] }],
  };
}

test("stock, reopening and lower prices refer to the exact product page", async ({ page }) => {
  await cloud(page, reading("in_stock"));
  await page.goto("#/radar");
  await expect(page.locator('a.nav[data-path="radar"]').first()).toBeAttached();
  for (const tab of ["stock", "restocks", "drops"]) {
    await page.goto(`#/radar?show=${tab}`);
    const row = page.locator(".radar-item").filter({ hasText: "NoSoloMerch" });
    await expect(row).toHaveCount(1);
    await expect(row.locator('a[href^="https://nosolomerch.com/"]').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("a preorder never counts as a restock and failed readings leave the list", async ({ page }) => {
  await page.clock.install({ time: new Date(NOW) });
  await cloud(page, reading("preorder"));
  await page.goto("#/radar"); // With nothing in stock it opens on what can be ordered.
  const shop = page.locator(".radar-item").filter({ hasText: "NoSoloMerch" });
  await expect(shop).toBeVisible();
  await page.goto("#/radar?show=restocks");
  await expect(page.locator(".radar-tabs [aria-current=page]")).toBeVisible();
  await expect(shop).toHaveCount(0);
  await page.goto("#/radar?show=preorders");
  await expect(shop).toBeVisible();
  await cloud(page, reading("preorder", "failing"));
  await page.clock.runFor(61_000);
  await expect(shop).toHaveCount(0);
  await page.goto("#/radar?show=issues");
  await expect(shop).toBeVisible();
});

test("Hebrew filters keep the shop when switching sections and clear safely", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nt.language", JSON.stringify("he")));
  await cloud(page, reading("in_stock"));
  await page.goto("#/radar?shop=nosolomerch&max=1");
  await expect(page.locator(".radar h1")).toHaveText("מלאי חי");
  await expect(page.locator(".radar-item")).toHaveCount(0);
  await page.locator('.radar-tabs a[href*="show=drops"]').click();
  await expect(page).toHaveURL(/shop=nosolomerch/);
  await page.locator(".radar .chosen-all").click();
  await expect(page.locator(".radar-item")).toHaveCount(1);
  await expect(page.locator('.radar a[href="https://t.me/tcg_ma_bot?start=radar"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("a filter that keeps the focus does not freeze the readings", async ({ page }) => {
  await page.clock.install({ time: new Date(NOW) });
  await cloud(page, reading("in_stock"));
  await page.goto("#/radar");
  await openFilters(page);
  await page.locator('.radar [name="shop"]').selectOption("nosolomerch");
  await expect(page.locator(".radar-item")).toHaveCount(1);
  await page.locator('.radar [name="shop"]').focus();
  await cloud(page, reading("in_stock", "failing"));
  await page.clock.runFor(61_000);
  await expect(page.locator(".radar-item")).toHaveCount(0);
  await expect(page.locator('.radar [name="shop"]')).toBeFocused();
  await expect(page.locator('.radar [name="shop"]')).toHaveValue("nosolomerch");
});
