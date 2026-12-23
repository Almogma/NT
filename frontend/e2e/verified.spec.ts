import { expect, test } from "./site";

test("the strict page says what every store passed, and what the others still need", async ({ page }) => {
  await page.goto("#/verified");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verified stores");
  await expect(page.locator(".how")).toContainText("phishing");
  // Which stores pass follows the research, so only the promise is tested: each card shows its proof.
  await expect(page.locator(".supplier.card").filter({ hasNot: page.locator(".proof") })).toHaveCount(0);
  await expect(page.locator(".supplier.card").filter({ hasText: "Needs verification" })).toHaveCount(0);
  for (const row of await page.locator(".to-verify li").all()) await expect(row.locator(".muted")).not.toBeEmpty();
});
