import { expect, openFilters, test } from "./site";

test("a blocked store disappears from every page until it is let back in", async ({ page }) => {
  await page.goto("#/hunter?state=all");
  await expect(page.locator(".lead", { hasText: "NoSoloMerch" }).first()).toBeVisible();
  await page.goto("#/suppliers?id=nosolomerch");
  await page.locator("#main [data-block]").click();
  await expect(page.locator("#main .notice")).toContainText("You blocked this store");
  for (const hash of ["#/hunter?state=all", "#/prices", "#/suppliers", "#/map?country=ES", "#/products?id=nt-01-en"]) {
    await page.goto(hash);
    await expect(page.locator("#main h1")).toBeVisible();
    await expect(page.locator("#main")).not.toContainText("NoSoloMerch");
  }
  await page.goto("#/suppliers?only=blocked");
  await expect(page.locator("#main .supplier")).toHaveCount(1);
  await page.goto("#/settings");
  await page.locator("#main [data-block]").click();
  await expect(page.locator("#main")).toContainText("No store is blocked");
  await page.goto("#/hunter?state=all");
  await expect(page.locator(".lead", { hasText: "NoSoloMerch" }).first()).toBeVisible();
});

test("the map narrows by country, product, status, type and credibility, and keeps the choice", async ({ page }) => {
  await page.goto("#/map");
  const shown = async () => Number((await page.locator("#main output").innerText()).match(/\d+/)![0]);
  const all = await shown();
  await openFilters(page);
  await page.locator("#main [name=product]").selectOption("nt-01-en");
  await expect.poll(shown).toBeLessThan(all);
  const some = await shown();
  await openFilters(page);
  await page.locator("#main [name=kind]").selectOption("retailer");
  await expect.poll(shown).toBeLessThanOrEqual(some);
  await page.locator('.spots a[href*="country=ES"]').dispatchEvent("click");
  await expect(page).toHaveURL(/product=nt-01-en/);
  await expect(page).toHaveURL(/kind=retailer/);
  await expect(page.locator("#main [name=country]")).toHaveValue("ES");
  await expect(page.locator("#main .supplier").first()).toContainText("Spain");
});

test("writes a refund letter in German and keeps my own version as a template", async ({ page }) => {
  await page.goto("#/suppliers?id=nosolomerch");
  await page.locator("[data-inquire]").first().click();
  const text = page.locator("#sheet [name=text]");
  await expect(text).toHaveValue(/Me gustaría pedir/);
  await page.locator("#sheet [name=kind]").selectOption("refund");
  await page.locator("#sheet [name=language]").selectOption("de");
  await expect(text).toHaveValue(/Rückerstattung/);
  await expect(page.locator("#sheet [data-topics]")).toBeHidden();
  await text.fill("Meine eigene Fassung");
  await page.locator("#sheet [name=templateName]").fill("Refund");
  await page.locator("#sheet [data-keep]").click();
  await page.locator("#sheet [name=kind]").selectOption("followup");
  await expect(text).not.toHaveValue("Meine eigene Fassung");
  await page.locator("#sheet [data-use]").click();
  await expect(text).toHaveValue("Meine eigene Fassung");
  await page.locator("#sheet [data-drop]").click();
  await expect(page.locator("#sheet")).toContainText("Nothing saved yet");
});
