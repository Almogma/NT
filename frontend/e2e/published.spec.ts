/** Runs on the real data, as it is about to be published. New research must never fail it, so it expects no particular store, price or state. */
import { expect, INNER, PAGES, remember, test } from "./site";

for (const language of ["en", "he"] as const) {
  test.describe(language, () => {
    test.beforeEach(({ page }) => remember(page, { language }));

    for (const path of [...PAGES, ...INNER]) {
      test(`${path} opens and fits the screen`, async ({ page }) => {
        await page.goto(`#/${path}`);
        await expect(page.locator("#main h1")).toHaveCount(1);
        await expect(page.locator("html")).toHaveAttribute("dir", language === "he" ? "rtl" : "ltr");
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        // A text key on the screen means a missing translation.
        expect(await page.locator("#main").innerText()).not.toMatch(/\b(undefined|NaN|null|\[object)\b/);
      });
    }
  });
}

test("every internal link leads to a known page", async ({ page }) => {
  for (const path of [...PAGES, ...INNER]) {
    await page.goto(`#/${path}`);
    await expect(page.locator("#main h1")).toHaveCount(1);
    const links = await page.locator('#main a[href^="#/"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
    for (const link of links) expect(PAGES).toContain(link.slice(2).split("?")[0]);
  }
});
